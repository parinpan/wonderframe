import { NarrationTrackSchema } from '@wonderframe/core'
import { episode } from './episode'
import { proof } from './proof'
import narration from './narration.json'

const track = NarrationTrackSchema.parse(narration)

export const moonSameSide = { episode, track }
export const moonSameSideProof = { film: proof, track }
