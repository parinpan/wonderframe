/** Night ink and petrol, lit by chalk, with brass reserved for "look here". */
export const palette = {
  ink: '#0b1622',
  petrol: '#17384a',
  dusk: '#2c5c66',
  chalk: '#f3ecdd',
  fog: '#a9b8b8',
  brass: '#f0a93b',
  clay: '#d9694a',
  sea: '#2b7c8c',
  moss: '#9db07a',
  ice: '#edf3f1',
  moonstone: '#e6dfd0',
} as const

export type PaletteColour = keyof typeof palette
