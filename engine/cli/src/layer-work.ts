import {
  type Asset,
  type Catalogue,
  type CutShot,
  type Drawing,
  type DrawnLayer,
  type Inspection,
  isDressed,
  type KeptPictures,
  type LayerPlan,
  lookUp,
  type Meaning,
  type MeasuredPlaces,
  type Quality,
  type Renderer,
  type RenderSession,
  type ResourceUse,
  type Sight,
  type Source,
  type Standing,
  type Survey,
  type SurveyOptions,
  sightOf,
  unlevel,
} from '@wonderframe/core'
import type { Started } from './started'

/** A renderer the film chose, at work. */
export interface Artist extends Pick<Renderer, 'id' | 'draws' | 'player' | 'reads'> {
  /** What the film calls it. */
  readonly name: string
  readonly work: Pick<Started<RenderSession>, 'session' | 'objection'>
}

/** One layer that somebody has to draw, and who does. */
export interface Commission {
  readonly layer: LayerPlan
  readonly artist: Artist
  readonly drawing: Drawing
}

/** Gives each layer to whoever draws its kind, and puts together what they say. */
export class LayerWork {
  /** Layers drawn from end to end by a renderer that cannot say what it keeps. */
  private readonly finished = new WeakMap<LayerPlan, Source>()

  constructor(
    private readonly artists: readonly Artist[],
    /** Every player there is, the compositor's own and those that came with a kind of layer. */
    private readonly players: readonly string[],
  ) {}

  /** Layers that nobody can draw, or whose pictures nobody can show. */
  mismatches(shot: CutShot, catalogue: Catalogue): string[] {
    const { id, layers } = shot
    const unplaced = this.unmeasurable(shot).map(
      (target) => `${id}: something follows "${target}", and nothing this film chose can measure where that is`,
    )
    const unshown = layers.flatMap((layer) => {
      const { name, kind, content } = layer
      const able = this.ableTo(layer)
      if (!content.source && able.length === 0) {
        return [`${id}: nothing this film chose draws "${name}", which is a layer of the kind "${kind}"`]
      }
      if (!content.source && able.length > 1) {
        const names = able.map((artist) => artist.name).join(' and ')
        return [`${id}: ${names} can both draw "${name}", so the layer must say which "renderer"`]
      }
      const player = content.source?.player ?? able[0]?.player ?? ''
      return this.players.includes(player) ? [] : [`${id}: the compositor cannot show "${name}": no player "${player}"`]
    })
    return [...unshown, ...unplaced, ...this.unreadable(shot, catalogue)]
  }

  /** What the layers ask for that the film's look does not have. */
  lacks(shot: CutShot, catalogue: Catalogue): string[] {
    return shot.layers
      .filter(({ content }) => !content.source)
      .flatMap((layer) => {
        const [artist, ...others] = this.ableTo(layer)
        if (!artist || others.length > 0 || artist.work.objection) return []
        return artist.work.session.lacks?.(drawingOf(layer, artist, catalogue)) ?? []
      })
  }

  /** Resources that their renderer cannot read in any form. */
  private unreadable({ id, layers }: CutShot, catalogue: Catalogue): string[] {
    return layers.flatMap((layer) => {
      const [artist] = this.ableTo(layer)
      if (!artist || layer.content.source) return []
      return shapesIn(layer, catalogue)
        .filter(({ definition }) => !artist.reads.some((form) => lookUp(definition.forms, form)))
        .map((resource) => {
          const forms = Object.keys(resource.definition.forms).join(', ')
          return `${id}: ${artist.name} cannot build "${resource.id}": it reads ${artist.reads.join(', ') || 'no form at all'}, and this is ${forms}`
        })
    })
  }

  /** Holds what was asked for by meaning to that meaning: each is built by itself and measured. */
  async claims(
    shots: readonly CutShot[],
    catalogue: Catalogue,
    meanings: Readonly<Record<string, Meaning>>,
    how: MeasureOptions,
  ): Promise<Claims> {
    const problems: string[] = []
    const unmeasured: string[] = []
    for (const claim of this.claimed(shots, catalogue, meanings)) {
      const { artist, use } = claim
      const { session } = artist.work
      if (!session.inspect) problems.push(`${artist.id} cannot measure whether "${use.id}" fits "${use.fits}"`)
      else {
        const found = await inspectionOf(claim, session, how)
        if (found) problems.push(...misfit(claim, found))
        else unmeasured.push(`whether "${use.id}" fits "${use.fits}"`)
      }
    }
    return { problems, unmeasured }
  }

  /** However many shots something is in, it is built and measured once. */
  private claimed(
    shots: readonly CutShot[],
    catalogue: Catalogue,
    meanings: Readonly<Record<string, Meaning>>,
  ): Claim[] {
    const claims = new Map<string, Claim>()
    for (const { layer, artist, drawing } of shots.flatMap((shot) => this.commissions(shot, catalogue))) {
      for (const use of layer.content.uses ?? []) {
        const meaning = use.fits === undefined ? undefined : lookUp(meanings, use.fits)
        const asset = drawing.assets[use.id]
        if (meaning && asset) claims.set(JSON.stringify([artist.id, use]), { artist, asset, use, meaning })
      }
    }
    return [...claims.values()]
  }

  private unmeasurable({ layers, wanted }: CutShot): string[] {
    return layers.flatMap((layer) => {
      const isMeasured =
        !layer.content.source && this.ableTo(layer).some(({ work }) => work.objection || work.session.places)
      return isMeasured ? [] : (wanted[layer.name]?.targets ?? [])
    })
  }

  /** What has to be drawn. A picture that is a file already is nobody's work. */
  commissions({ layers }: CutShot, catalogue: Catalogue): Commission[] {
    return layers.filter(({ content }) => !content.source).map((layer) => this.commission(layer, catalogue))
  }

  /** What a viewer could see of a shot, measured without rendering, and each layer's survey. */
  async survey(shot: CutShot, catalogue: Catalogue, options: SurveyOptions): Promise<Surveyed> {
    const surveys = await this.byLayer(shot, catalogue, ({ artist, drawing }) =>
      artist.work.session.survey(drawing, options),
    )
    return { sight: sightOf(shot, surveys), surveys: Object.values(surveys) }
  }

  /** The same, from what was measured before. Undefined when any of it was not. */
  async knownSight(shot: CutShot, catalogue: Catalogue): Promise<Sight | undefined> {
    if (Object.keys(shot.wanted).length > 0) return undefined
    const known = await this.byLayer(shot, catalogue, async ({ artist, drawing }) =>
      artist.work.session.kept?.survey(drawing),
    )
    const surveys: Record<string, Survey> = {}
    for (const [name, survey] of Object.entries(known)) {
      if (!survey) return undefined
      surveys[name] = survey
    }
    return sightOf(shot, surveys)
  }

  /** Where everything is that somebody follows. Undefined when any of it is not known. */
  async places(shot: CutShot, catalogue: Catalogue, how: MeasureOptions): Promise<MeasuredPlaces | undefined> {
    const { isKeptEnough } = how
    const found: MeasuredPlaces[] = []
    for (const [name, { targets }] of Object.entries(shot.wanted)) {
      const commission = this.commissions(shot, catalogue).find(({ layer }) => layer.name === name)
      const measured = commission && (await placesFrom(commission, targets, how))
      if (!measured && isKeptEnough) return undefined
      if (!measured) throw new Error(`${shot.id} follows ${targets.join(', ')}, and nothing here can measure places`)
      found.push(measured)
    }
    const [first] = found
    return first && { firstKey: first.firstKey, tracks: Object.assign({}, ...found.map(({ tracks }) => tracks)) }
  }

  async draw(
    shot: CutShot,
    catalogue: Catalogue,
    quality: Quality,
    frames: readonly number[],
    stop?: AbortSignal,
  ): Promise<DrawnLayer[]> {
    const drawn: DrawnLayer[] = []
    for (const layer of shot.layers) {
      const source = layer.content.source ?? (await this.drawLayer(layer, catalogue, quality, frames, stop))
      const isWhole = new Set(frames).size === shot.durationInFrames
      if (isWhole) this.finished.set(layer, source)
      drawn.push({ ...shownAs(layer), source })
    }
    return drawn
  }

  /** The same layers, with nothing yet where a renderer has still to draw. */
  undrawn({ layers }: CutShot): DrawnLayer[] {
    return layers.map((layer) => ({ ...shownAs(layer), source: layer.content.source ?? this.nothingOf(layer) }))
  }

  private drawLayer(layer: LayerPlan, catalogue: Catalogue, ...request: DrawRequest): Promise<Source> {
    const { artist, drawing } = this.commission(layer, catalogue)
    return artist.work.session.draw(drawing, ...request)
  }

  /** The same layers with whatever was drawn of them before. Draws nothing. */
  async keptPictures(shot: CutShot, catalogue: Catalogue): Promise<DrawnLayer[]> {
    const drawn: DrawnLayer[] = []
    for (const layer of shot.layers) {
      const { source } = layer.content
      if (source) drawn.push({ ...shownAs(layer), source })
      else {
        const { artist, drawing } = this.commission(layer, catalogue)
        const { kept } = artist.work.session
        const pictures = kept
          ? await kept.pictures(drawing, shot.durationInFrames)
          : this.finishedPictures(layer, shot.durationInFrames)
        drawn.push({ ...shownAs(layer), ...pictures })
      }
    }
    return drawn
  }

  private finishedPictures(layer: LayerPlan, frames: number): KeptPictures {
    const source = this.finished.get(layer)
    return {
      source: source ?? this.nothingOf(layer),
      standing: Array<Standing>(frames).fill(source ? 'right' : 'none'),
    }
  }

  private nothingOf(layer: LayerPlan): Source {
    return { player: this.artistOf(layer).player, files: {}, isKept: true, data: null }
  }

  private async byLayer<Result>(
    shot: CutShot,
    catalogue: Catalogue,
    work: (commission: Commission) => Promise<Result>,
  ): Promise<Record<string, Result>> {
    const results: Record<string, Result> = {}
    for (const commission of this.commissions(shot, catalogue)) results[commission.layer.name] = await work(commission)
    return results
  }

  private commission(layer: LayerPlan, catalogue: Catalogue): Commission {
    const artist = this.artistOf(layer)
    return { layer, artist, drawing: drawingOf(layer, artist, catalogue) }
  }

  private artistOf(layer: LayerPlan): Artist {
    const [artist] = this.ableTo(layer)
    if (artist) return artist
    throw new Error(`nothing this film chose draws a layer of the kind "${layer.kind}"`)
  }

  private ableTo({ kind, renderer }: LayerPlan): readonly Artist[] {
    return this.artists.filter(({ name, draws }) => draws.includes(kind) && (renderer === null || renderer === name))
  }
}

function shownAs({ name, area, mask, opacity }: LayerPlan): Omit<DrawnLayer, 'source'> {
  return { name, area, mask, opacity }
}

export interface MeasureOptions {
  /** Whether what was measured before will do, so that nothing is started. */
  readonly isKeptEnough: boolean
  readonly stop?: AbortSignal
}

type DrawRequest = [Quality, readonly number[], AbortSignal | undefined]

export interface Surveyed {
  readonly sight: Sight
  readonly surveys: readonly Survey[]
}

/** Something that a film asked for by meaning, and whoever draws it. */
interface Claim {
  readonly artist: Artist
  readonly asset: Asset
  readonly use: ResourceUse
  readonly meaning: Meaning
}

export interface Claims {
  readonly problems: readonly string[]
  /** What nobody has measured since it changed. */
  readonly unmeasured: readonly string[]
}

function inspectionOf(
  { asset, use, meaning: { level } }: Claim,
  session: RenderSession,
  { isKeptEnough, stop }: MeasureOptions,
): Promise<Inspection | undefined> | undefined {
  return isKeptEnough ? session.kept?.inspect?.(asset, use, level) : session.inspect?.(asset, use, level, stop)
}

function misfit({ use, meaning: { level } }: Claim, found: Inspection): string[] {
  const wrong = unlevel(level, found)
  return wrong ? [`"${use.id}" says that it fits "${use.fits}", and it does not: ${wrong}`] : []
}

/** A layer for one renderer, with every resource in it in the form which that renderer reads best. */
function drawingOf(layer: LayerPlan, { reads }: Artist, catalogue: Catalogue): Drawing {
  const assets = shapesIn(layer, catalogue).map((resource): [string, Asset] => {
    const form = reads.find((each) => lookUp(resource.definition.forms, each)) ?? ''
    return [resource.id, { resource, form }]
  })
  return { kind: layer.kind, plan: layer.content.plan, assets: Object.fromEntries(assets) }
}

function shapesIn({ content }: LayerPlan, catalogue: Catalogue): Asset['resource'][] {
  const ids = new Set((content.uses ?? []).map(({ id }) => id))
  return [...ids].flatMap((id) => {
    const resource = catalogue.find(id)
    return resource && !isDressed(resource) ? [resource as Asset['resource']] : []
  })
}

function placesFrom(
  { drawing, artist: { work } }: Commission,
  targets: readonly string[],
  { isKeptEnough, stop }: MeasureOptions,
): Promise<MeasuredPlaces | undefined> | undefined {
  const { session } = work
  return isKeptEnough ? session.kept?.places(drawing, targets) : session.places?.(drawing, targets, stop)
}
