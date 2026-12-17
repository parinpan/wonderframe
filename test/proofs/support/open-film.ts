import { openFilm } from './invented-workspace'

/* Opens one film in a process of its own: <workspace> <film> */

const [root = '', id = ''] = process.argv.slice(2)
process.stdout.write(await openFilm(root, id))
