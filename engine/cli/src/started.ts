/** A part at work. One that objects to the film's profile says so when asked, so that it can be told with all else. */
export class Started<Session> {
  readonly objection: string | undefined
  private readonly made: Session | undefined

  constructor(start: () => Session) {
    try {
      this.made = start()
    } catch (error) {
      this.objection = error instanceof Error ? error.message : String(error)
    }
  }

  get session(): Session {
    if (this.made === undefined) throw new Error(this.objection)
    return this.made
  }
}
