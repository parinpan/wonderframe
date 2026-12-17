import { remotion } from '@wonderframe/compositor-remotion'
import { defineProject } from '@wonderframe/core'
import { verticalSocial } from '@wonderframe/formats-social'
import nightWorkshop from '@wonderframe/profile-night-workshop'
import { blender } from '@wonderframe/renderer-blender'
import { factReview } from '@wonderframe/review-facts'
import { padlockAssets } from './assets'

export default defineProject({
  id: 'padlock',
  profile: nightWorkshop,
  format: verticalSocial,
  language: 'en',
  renderer: blender(),
  compositor: remotion(),
  // No voice has been chosen yet, so the film is silent and its timing is estimated.
  narrator: null,
  assets: [padlockAssets],
  reviews: [factReview()],
})
