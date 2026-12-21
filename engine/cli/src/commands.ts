export type CommandClass = 'offline' | 'read' | 'manage' | 'paid'

export interface CommandDecl {
  readonly verb: string
  /** offline: never reaches a provider; read: observes; manage: acts on owned pods; paid: may also create. */
  readonly class: CommandClass
  readonly milestone: string
  readonly claude: 'allowed' | 'ask' | 'denied'
  readonly usage: string
  /** The options it takes, which of them take no value, and how many names. Anything else is refused. */
  readonly options: readonly string[]
  readonly flags: readonly string[]
  readonly args: number
}

export const COMMANDS: readonly CommandDecl[] = [
  {
    verb: 'setup',
    class: 'offline',
    milestone: 'M0',
    claude: 'denied',
    usage: 'setup [--export <file> [--with-keys] | --import <file>]',
    options: ['export', 'with-keys', 'import'],
    flags: ['with-keys'],
    args: 0,
  },
  {
    verb: 'new',
    class: 'offline',
    milestone: 'M0',
    claude: 'allowed',
    usage: 'new <project> --profile <name> --workflow <workflow:name>',
    options: ['profile', 'workflow'],
    flags: [],
    args: 1,
  },
  {
    verb: 'check',
    class: 'offline',
    milestone: 'M0',
    claude: 'allowed',
    usage: 'check [project]',
    options: [],
    flags: [],
    args: 100,
  },
  {
    verb: 'explain',
    class: 'offline',
    milestone: 'M0',
    claude: 'allowed',
    usage: 'explain <project> [--shot <id>]',
    options: ['shot'],
    flags: [],
    args: 1,
  },
  {
    verb: 'doctor',
    class: 'read',
    milestone: 'M0',
    claude: 'allowed',
    usage: 'doctor',
    options: [],
    flags: [],
    args: 0,
  },
  {
    verb: 'approve',
    class: 'read',
    milestone: 'M0',
    claude: 'denied',
    usage: 'approve <project|engine> <kind> [options]',
    options: [
      'scope',
      'cap',
      'max-lease',
      'creates-per-day',
      'idle-window',
      'data',
      'destination',
      'name',
      'source',
      'size',
      'what',
      'id',
      'residual',
    ],
    flags: [],
    args: 2,
  },
]
