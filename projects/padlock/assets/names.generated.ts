// Written by `wf resources <project> --refresh`. Do not edit.
export type AssetNames = {
  'instrument.padlock': {
    anchors: 'whole' | 'case' | 'body' | 'works' | 'pins' | 'key-pins' | 'driver-pins' | 'shear-line' | 'key' | 'latch' | 'shackle'
    drivers: { 'open-case': 'shut' | 'open'; 'key': 'out' | 'waiting' | 'in'; 'turn': 'home' | 'blocked' | 'open'; 'shackle': 'shut' | 'open'; 'swing': 'home' | 'aside' }
    options: { 'key': 'right' | 'wrong' }
  }
  'set.workshop': {
    anchors: 'bench' | 'shelf'
    drivers: {}
    options: { 'shelf': 'high' | 'low' }
  }
}
