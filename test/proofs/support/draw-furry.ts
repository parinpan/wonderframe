import { FurryStudio } from './furry-shot'

/* Draws frames in a process of its own, so that it can be killed: <studio folder> <cache folder> <0,1,2> */

const [folder = '', cache = '', frames = ''] = process.argv.slice(2)
await FurryStudio.at(folder).draw(cache, frames.split(',').map(Number))
