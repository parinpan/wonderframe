import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { Catalogue, Cut, Override, Project, ProjectChoices, UsedPackage } from '@wonderframe/core'

/** What agents and people are told, beside whatever it is about. */
const RULES = ['CLAUDE.md', 'RULES.md']
const LONGEST_PURPOSE = 100
/** A package's own skills. Claude Code finds those in `.claude` by itself, and nobody finds the others but us. */
const SKILLS = ['skills', '.claude/skills']

export interface Explained {
  readonly root: string
  readonly filmFolder: string
  /** What `wf` calls it. */
  readonly called: string
  readonly choices: ProjectChoices
  readonly project: Project
  /** What the profile says by itself. */
  readonly profile: unknown
  /** What came of its shots, or why nothing did. Its rules are worth reading all the more then. */
  readonly made: Made | { readonly objection: string }
}

interface Made {
  readonly cut: Cut
  /** Everything the film names, and what that is made of. */
  readonly catalogue: Catalogue
  /** What differs from the lock; nothing when nobody can tell. */
  readonly sinceLocked: readonly string[] | undefined
  readonly isLocked: boolean
}

interface Section {
  readonly title: string
  readonly lines: readonly string[]
}

/** Everything that decides how a film comes out, each with where it comes from. `terms` keep only what has them all. */
export async function explained(film: Explained, terms: readonly string[]): Promise<string> {
  const { root, filmFolder, project, made } = film
  const packages = [{ folder: filmFolder, name: project.id }, ...project.packages]
  const sections: Section[] = [
    ...('objection' in made
      ? [{ title: 'It cannot be made yet', lines: made.objection.split('\n') }]
      : [{ title: 'Lock', lines: lockState(film.called, made) }]),
    { title: 'Choices, from project.json', lines: choicesIn(film.choices) },
    {
      title: 'Made with',
      lines: project.packages.map(({ name, version, because }) => `${name} ${version}: ${because}`),
    },
    { title: 'Rules to read', lines: await filesIn(root, [{ folder: root }, ...packages], rulesIn) },
    { title: 'Skills to use', lines: await filesIn(root, packages, skillsIn) },
    ...('objection' in made
      ? []
      : [
          { title: 'Things in it', lines: thingsIn(project.profile.id, made) },
          { title: 'Shared defaults it leans on', lines: defaultsIn(made.cut) },
        ]),
    {
      title: `Format ${project.format.id}`,
      lines: flattened(project.format).map(([path, value]) => `${path} = ${value}`),
    },
    { title: 'Look', lines: lookOf(film) },
  ]
  const wanted = (title: string, line: string) =>
    terms.every((term) => `${title} ${line}`.toLowerCase().includes(term.toLowerCase()))
  return sections
    .map(({ title, lines }) => ({ title, lines: lines.filter((line) => wanted(title, line)) }))
    .filter(({ lines }) => lines.length > 0)
    .map(({ title, lines }) => `${title}\n${lines.map((line) => `  ${line}`).join('\n')}`)
    .join('\n\n')
}

function lockState(id: string, { isLocked, sinceLocked }: Made): string[] {
  if (!isLocked) return [`never locked; a final needs wf lock ${id}`]
  if (!sinceLocked) return [`not everything is measured, so nobody can tell whether it holds; run wf survey ${id}`]
  return sinceLocked.length > 0 ? sinceLocked.map((what) => `no longer holds: ${what}`) : ['holds']
}

function choicesIn(choices: ProjectChoices): string[] {
  const { overrides = [], ...rest } = choices
  return [
    ...flattened(rest).map(([path, value]) => `${path} = ${value}`),
    ...overrides.map(({ profile, path, why }) => `overrides ${path} of ${profile}: ${why}`),
  ]
}

function thingsIn(profile: string, { cut, catalogue }: Made): string[] {
  const uses = cut.shots.flatMap(({ id, layers }) =>
    layers.flatMap(({ content }) => (content.uses ?? []).map((use) => ({ shot: id, use }))),
  )
  const drawn = uses.map(({ shot, use }) => {
    const { id, options, surfaces, fits } = use
    const asked = fits === undefined ? '' : `, which ${profile} answers "${fits}" with`
    return { text: `${id}${asked}${told('options', options)}${told('surfaces', surfaces)}`, shot }
  })
  const texts = [...new Set(drawn.map(({ text }) => text))].sort()
  const dressed = catalogue.all.flatMap(({ id, definition }) =>
    'from' in definition ? [`${id} is ${definition.from}, dressed`] : [],
  )
  return [
    ...texts.map((text) => {
      const shots = new Set(drawn.filter((each) => each.text === text).map(({ shot }) => shot))
      return `${text}, in ${[...shots].join(', ')}`
    }),
    ...dressed.sort(),
  ]
}

function told(what: string, values: Readonly<Record<string, string>>): string {
  const all = Object.entries(values).map(([name, value]) => (name === value ? name : `${name} ${value}`))
  return all.length === 0 ? '' : `; ${what}: ${all.join(', ')}`
}

function defaultsIn({ assumed }: Cut): string[] {
  return assumed.map(({ what, value, because, approved }) => {
    const standing = approved === null ? 'NOT APPROVED, so a final refuses it' : `approved ${approved}`
    return `${what} = ${value}: ${because} (${standing})`
  })
}

/** Every value of the look, from the profile unless the film says otherwise. */
function lookOf({ project, profile, choices }: Explained): string[] {
  const { id } = project.profile
  const before = new Map(flattened(profile))
  const own = (choices.overrides ?? []).filter((override) => override.profile === id)
  return flattened(project.profile).map(([path, value]) => {
    const override = own.findLast((each) => covers(each, path))
    return `${path} = ${value}  ← ${override ? `this film, instead of ${before.get(path) ?? 'nothing'}: ${override.why}` : id}`
  })
}

function covers({ path: overridden }: Override, path: string): boolean {
  return path === overridden || path.startsWith(`${overridden}.`)
}

/** Every value in there by the names on the way to it, such as `pacing.leadSeconds`. A list is one value. */
function flattened(data: unknown, path = ''): [path: string, value: string][] {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return [[path, JSON.stringify(data)]]
  return Object.entries(data).flatMap(([name, value]) => flattened(value, path === '' ? name : `${path}.${name}`))
}

async function filesIn(
  root: string,
  places: readonly Pick<UsedPackage, 'folder'>[],
  find: (folder: string) => Promise<string[]>,
): Promise<string[]> {
  const found = (await Promise.all(places.map(({ folder }) => find(folder)))).flat()
  return Promise.all(found.map(async (file) => `${relative(root, file)}${purposeIn(await readFile(file, 'utf8'))}`))
}

/** What a skill says it is for, cut short, so that nobody has to open them all. */
function purposeIn(text: string): string {
  const [, purpose] = /^---\n[\s\S]*?^description: *(.+)$[\s\S]*?^---$/m.exec(text) ?? []
  if (purpose === undefined) return ''
  return `: ${purpose.length > LONGEST_PURPOSE ? `${purpose.slice(0, LONGEST_PURPOSE)}…` : purpose}`
}

async function rulesIn(folder: string): Promise<string[]> {
  const names: readonly string[] = await readdir(folder).catch(() => [])
  return RULES.filter((name) => names.includes(name)).map((name) => join(folder, name))
}

async function skillsIn(folder: string): Promise<string[]> {
  const found = SKILLS.map(async (place) => {
    const names = await readdir(join(folder, place)).catch(() => [])
    const files = names.sort().map((name) => join(folder, place, name, 'SKILL.md'))
    const readable = await Promise.all(
      files.map((file) =>
        readFile(file).then(
          () => [file],
          () => [],
        ),
      ),
    )
    return readable.flat()
  })
  return (await Promise.all(found)).flat()
}
