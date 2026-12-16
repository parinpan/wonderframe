import { z } from 'zod'

const SourceSchema = z.object({
  title: z.string().min(1),
  url: z.url().optional(),
  licence: z.string().min(1),
  file: z.string().optional(),
})

/** Authored by hand beside each GLB. `wf assets` proves the GLB agrees with it. */
export const AssetManifestSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  kind: z.enum(['body', 'character', 'prop']),
  description: z.string().min(1),
  /** `stylised` assets make no claim about real-world size or form. */
  fidelity: z.enum(['measured', 'stylised']),
  /** How many real metres one GLB unit stands for. */
  metresPerUnit: z.number().positive(),
  /** Real dimensions, in kilometres. Required for measured bodies. */
  radiiKm: z.strictObject({ equatorial: z.number(), polar: z.number(), mean: z.number() }).optional(),
  nodes: z.record(z.string(), z.string()),
  anchors: z.record(z.string(), z.string()),
  /** Semantic slots. `@wonderframe/style` decides how each one looks. */
  materials: z.array(z.string()).min(1),
  clips: z.record(z.string(), z.strictObject({ seconds: z.number().positive(), loop: z.boolean() })),
  /** Every deliberate departure from reality. */
  exaggerations: z.array(z.string()),
  sources: z.array(SourceSchema).min(1),
})

export type AssetManifest = z.infer<typeof AssetManifestSchema>
