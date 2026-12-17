import { Config } from '@remotion/cli/config'

// Technical settings only. Anything a viewer would call style belongs to a profile's Skin.
Config.setChromiumOpenGlRenderer('angle')
Config.setVideoImageFormat('png')
Config.setCrf(16)
Config.setOverwriteOutput(true)
// The studio names a font after its folder, and cannot serve one that is installed above this package. Renders do this.
Config.overrideWebpackConfig((config) => ({
  ...config,
  output: { ...config.output, assetModuleFilename: '[hash][ext]' },
}))
