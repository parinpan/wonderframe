import { Config } from '@remotion/cli/config'

// Technical settings only. Anything a viewer would call style belongs to a profile's Skin.
Config.setChromiumOpenGlRenderer('angle')
Config.setVideoImageFormat('png')
Config.setCrf(16)
Config.setOverwriteOutput(true)
