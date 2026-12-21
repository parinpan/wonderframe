/** Tokens of a TypeScript file, so rules see code and not comments. */
import { SyntaxKind } from 'typescript/ast'
import { createScanner } from 'typescript/ast/scanner'

export interface Token {
  kind: 'word' | 'string' | 'number' | 'punct' | 'regex'
  text: string
}

const DIVIDES_AFTER = new Set([')', ']', '}', 'this'])

const STRINGS = new Set<SyntaxKind>([
  SyntaxKind.StringLiteral,
  SyntaxKind.NoSubstitutionTemplateLiteral,
  SyntaxKind.TemplateHead,
  SyntaxKind.TemplateMiddle,
  SyntaxKind.TemplateTail,
])

/** After a value a slash divides; anywhere else it opens a regular expression. */
function divides(last: Token | undefined): boolean {
  if (!last || last.text === 'return') return false
  return ['number', 'string', 'word'].includes(last.kind) || DIVIDES_AFTER.has(last.text)
}

type Scanner = ReturnType<typeof createScanner>

/** `braces` has one entry per open brace, true where the brace belongs to a template substitution. */
function settle(scanner: Scanner, kind: SyntaxKind, last: Token | undefined, braces: boolean[]): SyntaxKind {
  const slash = kind === SyntaxKind.SlashToken || kind === SyntaxKind.SlashEqualsToken
  if (slash && !divides(last)) return scanner.reScanSlashToken()
  if (kind === SyntaxKind.OpenBraceToken) braces.push(false)
  if (kind === SyntaxKind.TemplateHead) braces.push(true)
  if (kind !== SyntaxKind.CloseBraceToken || !braces.pop()) return kind
  const rescanned = scanner.reScanTemplateToken(false)
  if (rescanned === SyntaxKind.TemplateMiddle) braces.push(true)
  return rescanned
}

function tokenOf(scanner: Scanner, kind: SyntaxKind): Token {
  const text = scanner.getTokenText()
  if (kind === SyntaxKind.RegularExpressionLiteral) return { kind: 'regex', text }
  if (STRINGS.has(kind)) return { kind: 'string', text: scanner.getTokenValue() }
  if (kind === SyntaxKind.NumericLiteral) return { kind: 'number', text }
  return { kind: /^[A-Za-z_$#]/.test(text) ? 'word' : 'punct', text }
}

export function tokens(source: string): Token[] {
  const scanner = createScanner(true)
  scanner.setText(source)
  const found: Token[] = []
  const braces: boolean[] = []
  for (let kind = scanner.scan(); kind !== SyntaxKind.EndOfFile; kind = scanner.scan()) {
    found.push(tokenOf(scanner, settle(scanner, kind, found.at(-1), braces)))
  }
  return found
}

/** Every module a file asks for, and whether it does so only for types. */
export function imports(source: string): { from: string; typeOnly: boolean; dynamic: boolean }[] {
  const all = tokens(source)
  return all.flatMap((token, at) => {
    if (token.kind !== 'string') return []
    const before = all[at - 1]?.text
    const dynamic = before === '(' && ['import', 'require'].includes(all[at - 2]?.text ?? '')
    if (!dynamic && before !== 'from' && before !== 'import') return []
    let start = at
    while (start > 0 && !['import', 'export'].includes(all[start]?.text ?? '')) start--
    return [{ from: token.text, typeOnly: !dynamic && all[start + 1]?.text === 'type', dynamic }]
  })
}
