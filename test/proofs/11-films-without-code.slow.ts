import { access, readdir, rm } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { InventedWorkspace } from './support/invented-workspace'

/*
 * Proof 11, its first half: a film of words and one drawing is made from JSON and that drawing alone, with no code and
 * no renderer. The other half needs a profile's own character, and waits for the profile to have one.
 */

const FILM = 'siphon'
const FOLDER = join(import.meta.dirname, 'films', FILM)

let workspace: InventedWorkspace
beforeEach(async () => {
  workspace = await InventedWorkspace.of([])
  await workspace.plantFilm(FOLDER)
})
afterEach(() => workspace.remove())

async function open() {
  const studio = await workspace.studio(FILM)
  await studio.refreshCatalogue()
  return studio
}

test('a film of words and a drawing holds no code, and can be made', async () => {
  const files = (await readdir(FOLDER, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile())
  expect(files.map(({ name }) => extname(name)).sort()).toEqual(['.json', '.json', '.json', '.svg'])
  const studio = await open()
  expect((await studio.check()).unmeasured).toEqual([])
  await access(await studio.film('draft'))
})

test('a film whose drawing is gone says so before anything is drawn', async () => {
  await rm(join(workspace.where.projects, FILM, 'pictures/siphon.svg'))
  await expect((await open()).check()).rejects.toThrow(`projects/${FILM} has no file "pictures/siphon.svg"`)
})
