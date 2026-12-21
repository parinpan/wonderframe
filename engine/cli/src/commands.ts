export type CommandClass = 'offline' | 'read' | 'manage' | 'paid'

export interface CommandDecl {
  readonly verb: string
  /** offline: never reaches a provider; read: observes; manage: acts on owned pods; paid: may also create. */
  readonly class: CommandClass
  readonly milestone: string
  readonly claude: 'allowed' | 'ask' | 'denied'
  readonly usage: string
}

export const COMMANDS: readonly CommandDecl[] = [
  {
    verb: 'setup',
    class: 'offline',
    milestone: 'M0',
    claude: 'denied',
    usage: 'setup [--export <file> [--with-keys] | --import <file>]',
  },
  {
    verb: 'new',
    class: 'offline',
    milestone: 'M0',
    claude: 'allowed',
    usage: 'new <project> --profile <name> --workflow <workflow:name>',
  },
  { verb: 'check', class: 'offline', milestone: 'M0', claude: 'allowed', usage: 'check [project]' },
  { verb: 'explain', class: 'offline', milestone: 'M0', claude: 'allowed', usage: 'explain <project> [--shot <id>]' },
  { verb: 'doctor', class: 'read', milestone: 'M0', claude: 'allowed', usage: 'doctor' },
  {
    verb: 'approve',
    class: 'read',
    milestone: 'M0',
    claude: 'denied',
    usage: 'approve <project|engine> <kind> [options]',
  },
]
