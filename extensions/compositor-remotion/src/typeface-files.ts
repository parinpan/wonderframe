import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

/** Asks macOS which files a family is in, as a browser would. Prints one path on each line. */
const ASK_MACOS = `
ObjC.import('AppKit')
function run([family]) {
  const wanted = $.NSFontDescriptor.fontDescriptorWithFontAttributes($({ NSFontFamilyAttribute: family }))
  const found = wanted.matchingFontDescriptorsWithMandatoryKeys($.NSSet.setWithObject('NSFontFamilyAttribute'))
  const paths = []
  for (let each = 0; each < found.count; each += 1)
    paths.push(ObjC.unwrap(found.objectAtIndex(each).objectForKey('NSCTFontFileURLAttribute').path))
  return paths.join('\\n')
}`

/** The files of a family that is installed on this computer. A picture depends on them, though no film names them. */
export async function installedTypeface(family: string): Promise<string[]> {
  const [program, args] =
    process.platform === 'darwin'
      ? ['/usr/bin/osascript', ['-l', 'JavaScript', '-e', ASK_MACOS, family]]
      : ['fc-list', [family, '--format', '%{file}\n']]
  const { stdout } = await run(program, args)
  const files = [...new Set(stdout.split('\n').filter((line) => line !== ''))].sort()
  if (files.length > 0) return files
  throw new Error(`the typeface "${family}" comes with no skin, and is not on this computer`)
}
