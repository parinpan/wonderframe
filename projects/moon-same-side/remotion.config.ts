import { Config } from '@remotion/cli/config'

Config.setEntryPoint('studio/src/index.ts')
// Audio and plates are asked for by project: `moon-same-side/...`.
Config.setPublicDir('..')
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
