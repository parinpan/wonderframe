import { Config } from '@remotion/cli/config'

Config.setEntryPoint('src/index.ts')
// Episode audio is served straight from each episode's folder.
Config.setPublicDir('../episodes')
Config.setChromiumOpenGlRenderer('angle')
Config.setVideoImageFormat('png')
Config.setCrf(16)
Config.setOverwriteOutput(true)
Config.overrideWebpackConfig((config) => ({
  ...config,
  module: {
    ...config.module,
    rules: [...(config.module?.rules ?? []), { test: /\.glb$/, type: 'asset/resource' }],
  },
}))
