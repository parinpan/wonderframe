export type Env = Readonly<Record<string, string | undefined>>

export interface Dirs {
  readonly config: string
  readonly state: string
  readonly cache: string
}

export interface Platform {
  dirs(env: Env): Dirs
  open(path: string): void
}
