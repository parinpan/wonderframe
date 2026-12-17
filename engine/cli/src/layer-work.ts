import {
  type Catalogue,
  type CutShot,
  type DrawnLayer,
  type KeptPictures,
  type LayerPlan,
  type MeasuredPlaces,
  type Quality,
  type Renderer,
  type RenderSession,
  type Sight,
  type Source,
  type Standing,
  type Survey,
  type SurveyOptions,
  sightOf,
} from '@wonderframe/core'
import type { Started } from './started'

/** A renderer the film chose, at work. */
export interface Artist extends Pick<Renderer, 'id' | 'draws' | 'player'> {
  /** What the film calls it. */
  readonly name: string
  readonly work: Pick<Started<RenderSession>, 'session' | 'objection'>
}

/** One layer that somebody has to draw, and who does. */
export interface Commission {
  readonly layer: LayerPlan
  readonly artist: Artist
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
  mismatches(shot: CutShot): string[] {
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
    return [...unshown, ...unplaced]
  }

  /** What the layers ask for that the film's look does not have. */
  lacks(shot: CutShot): string[] {
    return shot.layers
      .filter(({ content }) => !content.source)
      .flatMap((layer) => {
        const [artist, ...others] = this.ableTo(layer)
        if (!artist || others.length > 0 || artist.work.objection) return []
        return artist.work.session.lacks?.(drawingOf(layer)) ?? []
      })
  }

  private unmeasurable({ layers, wanted }: CutShot): string[] {
    return layers.flatMap((layer) => {
      const isMeasured =
        !layer.content.source && this.ableTo(layer).some(({ work }) => work.objection || work.session.places)
      return isMeasured ? [] : (wanted[layer.name]?.targets ?? [])
    })
  }

  /** What has to be drawn. A picture that is a file already is nobody's work. */
  commissions({ layers }: CutShot): Commission[] {
    return layers.filter(({ content }) => !content.source).map((layer) => ({ layer, artist: this.artistOf(layer) }))
  }

  /** What a viewer could see of a shot, measured without rendering, and each layer's survey. */
  async survey(shot: CutShot, catalogue: Catalogue, options: SurveyOptions): Promise<Surveyed> {
    const surveys = await this.byLayer(shot, ({ layer, artist }) =>
      artist.work.session.survey(drawingOf(layer), catalogue, options),
    )
    return { sight: sightOf(shot, surveys), surveys: Object.values(surveys) }
  }

  /** The same, from what was measured before. Undefined when any of it was not. */
  async knownSight(shot: CutShot, catalogue: Catalogue): Promise<Sight | undefined> {
    if (Object.keys(shot.wanted).length > 0) return undefined
    const known = await this.byLayer(shot, async ({ layer, artist }) =>
      artist.work.session.kept?.survey(drawingOf(layer), catalogue),
    )
    const surveys: Record<string, Survey> = {}
    for (const [name, survey] of Object.entries(known)) {
      if (!survey) return undefined
      surveys[name] = survey
    }
    return sightOf(shot, surveys)
  }

  /** Where everything is that somebody follows. Undefined when any of it is not known. */
  async places(shot: CutShot, catalogue: Catalogue, how: PlacesOptions): Promise<MeasuredPlaces | undefined> {
    const { isKeptEnough } = how
    const found: MeasuredPlaces[] = []
    for (const [name, { targets }] of Object.entries(shot.wanted)) {
      const commission = this.commissions(shot).find(({ layer }) => layer.name === name)
      const measured = commission && (await placesFrom(commission, catalogue, targets, how))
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

  private drawLayer(layer: LayerPlan, ...request: DrawRequest): Promise<Source> {
    return this.artistOf(layer).work.session.draw(drawingOf(layer), ...request)
  }

  /** The same layers with whatever was drawn of them before. Draws nothing. */
  async keptPictures(shot: CutShot, catalogue: Catalogue): Promise<DrawnLayer[]> {
    const drawn: DrawnLayer[] = []
    for (const layer of shot.layers) {
      const { source } = layer.content
      if (source) drawn.push({ ...shownAs(layer), source })
      else {
        const { kept } = this.artistOf(layer).work.session
        const pictures = kept
          ? await kept.pictures(drawingOf(layer), catalogue, shot.durationInFrames)
          : this.finishedPictures(layer, shot.durationInFrames)
        drawn.push({ ...shownAs(layer), ...pictures })
      }
    }
    return drawn
  }

  private finishedPictures(layer: LayerPlan, frames: number): KeptPictures {
    const source = this.finished.get(layer)
    const nothing: Source = { player: this.artistOf(layer).player, files: {}, isKept: true, data: null }
    return { source: source ?? nothing, standing: Array<Standing>(frames).fill(source ? 'right' : 'none') }
  }

  private async byLayer<Result>(
    shot: CutShot,
    work: (commission: Commission) => Promise<Result>,
  ): Promise<Record<string, Result>> {
    const results: Record<string, Result> = {}
    for (const commission of this.commissions(shot)) results[commission.layer.name] = await work(commission)
    return results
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

export interface PlacesOptions {
  /** Whether what was measured before will do, so that nothing is started. */
  readonly isKeptEnough: boolean
  readonly stop?: AbortSignal
}

type DrawRequest = [Catalogue, Quality, readonly number[], AbortSignal | undefined]

export interface Surveyed {
  readonly sight: Sight
  readonly surveys: readonly Survey[]
}

export function drawingOf({ kind, content }: LayerPlan) {
  return { kind, plan: content.plan }
}

function placesFrom(
  { layer, artist: { work } }: Commission,
  catalogue: Catalogue,
  targets: readonly string[],
  { isKeptEnough, stop }: PlacesOptions,
): Promise<MeasuredPlaces | undefined> | undefined {
  const { session } = work
  const drawing = drawingOf(layer)
  return isKeptEnough
    ? session.kept?.places(drawing, catalogue, targets)
    : session.places?.(drawing, catalogue, targets, stop)
}
