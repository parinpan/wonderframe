import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Review } from '@wonderframe/core'
import { FactReview } from './fact-review'
import { FactSheetSchema } from './fact-sheet'

export { FactReview } from './fact-review'
export { type Fact, type FactSheet, FactSheetSchema } from './fact-sheet'

const FACT_SHEET = 'facts.json'

/** Holds a project to the fact sheet in its own folder. */
export function factReview(): Review {
  return {
    id: 'facts',
    async examine({ cut, catalogue, projectPath }) {
      const sheet = FactSheetSchema.parse(JSON.parse(await readFile(join(projectPath, FACT_SHEET), 'utf8')))
      return new FactReview(catalogue, sheet).examine(cut)
    },
  }
}
