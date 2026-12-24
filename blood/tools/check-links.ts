// Follows links in a real aimux, with programs in front of `open` and the editor that only write down
// what they were given: nothing is opened on this machine.
//   bun blood/tools/check-links.ts BINARY
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

import { bars } from './ui-scenarios'
import { say, Side } from './ui-side'
import { catalog } from './ui-steps'

const binary = resolve(process.argv[2] ?? 'aimux')
const base = mkdtempSync('/private/tmp/axl-')
let failed = 0

function right(what: string, got: unknown, wanted: unknown): void {
  const ok = JSON.stringify(got) === JSON.stringify(wanted)
  if (!ok) failed++
  say(`${ok ? 'right' : 'WRONG'} ${what}: ${JSON.stringify(got)}`)
  if (!ok) say(`      wanted ${JSON.stringify(wanted)}`)
}

const runs: Run[] = []

class Run {
  readonly side: Side
  private seen = 0

  constructor(name: string, toml: string) {
    const dir = join(base, name)
    const bin = join(dir, 'inst', 'bin', 'aimux')
    mkdirSync(join(bin, '..'), { recursive: true })
    copyFileSync(binary, bin)
    chmodSync(bin, 0o755)
    this.side = new Side('bl', [bin], dir, 110, 32)
    runs.push(this)
    this.side.write('aimux.json', { bars, prunedOrphanAimuxBranches: true, version: 1 })
    this.side.write('aimux-projects.json', catalog)
    if (toml !== '') this.side.write('aimux.toml', toml)
    for (const [f, body] of [
      ['code', `echo "code $*" >> ${this.side.root}/opened`],
      // Takes the mouse, as Claude Code does in fullscreen, and shows what it hears of it.
      ['claude', `printf '\\033[?1000h\\033[?1006h'; cat ${this.side.root}/said; exec cat -v`],
    ] as const)
      writeFileSync(join(this.side.root, 'bin', f), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  }

  /** What was opened since the last look, the throwaway directory as `@`. */
  opened(): string[] {
    const path = join(this.side.root, 'opened')
    const all = existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n') : []
    const fresh = all.slice(this.seen)
    this.seen = all.length
    return fresh.map((l) => l.replaceAll(this.side.root, '@'))
  }

  /** The cell `text` starts in, `on` columns further. */
  cell(text: string, on = 1): [number, number] {
    const lines = this.side.text()
    // The bar on the left has files of its own.
    const y = lines.findLastIndex((l) => l.includes(text, 28))
    if (y < 0) throw new Error(`not on screen: ${text}\n${lines.join('\n')}`)
    return [(lines[y] ?? '').indexOf(text, 28) + on + 1, y + 1]
  }

  /** Moves there, presses and lets go, as a hand does. */
  async click(text: string, code = 0, on = 1): Promise<string[]> {
    const [x, y] = this.cell(text, on)
    this.side.keys(`\x1b[<${35 + code};${x};${y}M`)
    await this.side.settle(150)
    this.side.keys(`\x1b[<${code};${x};${y}M\x1b[<${code};${x};${y}m`)
    await Bun.sleep(650)
    await this.side.settle(150)
    return this.opened()
  }

  async type(keys: string, wait = ''): Promise<void> {
    this.side.keys(keys)
    if (wait !== '' && !(await this.side.until(() => this.side.has(wait)))) {
      failed++
      say(`WRONG never showed ${wait}\n${this.side.text().join('\n')}`)
    }
    await this.side.settle(200)
  }

  underlined(text: string): boolean {
    const [x, y] = this.cell(text)
    return this.side.underlined(x - 1, y - 1)
  }
}

try {
  const r = new Run('a', '')
  const s = r.side
  const w = join(s.root, 'w')
  s.put('report.pdf', '%PDF-1.4\n')
  s.put('docs/été 1.pdf', '%PDF-1.4\n')
  s.put('docs/deep/x.ts', 'const a = 1\n')
  s.put('run.command', '#!/bin/sh\n')
  s.put('site.webloc', '<plist/>\n')
  s.put('tool.pdf', '%PDF-1.4\n')
  chmodSync(join(w, 'tool.pdf'), 0o755)
  mkdirSync(join(w, 'Evil.app', 'Contents'), { recursive: true })
  symlinkSync(join(w, 'Evil.app'), join(w, 'nice.pdf'))
  Bun.spawnSync(['mkfifo', join(w, 'pipe.pdf')])
  const show = async (text: string): Promise<void> => {
    writeFileSync(join(s.root, 'said'), `${text}\n`)
    await r.type(`clear; cat ${s.root}/said; echo shown\r`, 'shown')
  }

  s.start()
  await s.until(() => s.has('Quit'))
  await s.settle()
  await r.type('\x0e')
  await r.type('term')
  await r.type('\r', '$')

  await show('(https://a.b/c?d=1), report.pdf `docs/été 1.pdf` docs/deep/x.ts:1:7 docs/ no.pdf')
  right('web', await r.click('https://a.b'), ['https://a.b/c?d=1'])
  right('pdf', await r.click('report.pdf'), ['@/w/report.pdf'])
  right('hover', [r.underlined('report.pdf'), r.underlined('no.pdf')], [true, false])
  right('quoted', await r.click('docs/été', 0, 9), ['@/w/docs/été 1.pdf'])
  right('source', await r.click('docs/deep/x.ts'), ['-t @/w/docs/deep/x.ts'])
  right('folder', await r.click('docs/ no'), ['-a Finder @/w/docs'])
  right('missing', await r.click('no.pdf'), [])
  await show('run.command\nsite.webloc\ntool.pdf\nEvil.app/\nnice.pdf\npipe.pdf')
  right('script', await r.click('run.command'), ['-R @/w/run.command'])
  right('webloc', await r.click('site.webloc'), ['-R @/w/site.webloc'])
  right('executable pdf', await r.click('tool.pdf'), ['-R @/w/tool.pdf'])
  right('app', await r.click('Evil.app/'), ['-R @/w/Evil.app'])
  right('link to an app', await r.click('nice.pdf'), ['-R @/w/Evil.app'])
  right('fifo', await r.click('pipe.pdf'), [])

  if (process.platform === 'darwin') {
    s.put('mine.pdf', '%PDF-1.4\n')
    s.put('alias.pdf', '%PDF-1.4\n')
    const mark = (...a: string[]): unknown => Bun.spawnSync(['/usr/bin/xattr', ...a])
    mark('-w', 'com.apple.LaunchServices.OpenWith', 'x'.repeat(200), join(w, 'mine.pdf'))
    mark(
      '-wx',
      'com.apple.FinderInfo',
      `${'00'.repeat(8)}80${'00'.repeat(23)}`,
      join(w, 'alias.pdf')
    )
    await show('mine.pdf\nalias.pdf')
    right('a file with an app of its own', await r.click('mine.pdf'), ['-R @/w/mine.pdf'])
    right('an alias', await r.click('alias.pdf'), ['-R @/w/alias.pdf'])
  }

  const osc = (url: string, text: string): string => `\x1b]8;;${url}\x1b\\${text}\x1b]8;;\x1b\\`
  await show(
    `${osc(`file://${w}/docs/%C3%A9t%C3%A9%201.pdf`, 'marked')} ${osc('file://evil.example/etc/hosts', 'faraway')} ${osc('x-evil:go', 'scheme')} ${osc(`file://${w}/run.command`, 'hidden')}`
  )
  right('file address', await r.click('marked'), ['@/w/docs/été 1.pdf'])
  right('other host', await r.click('faraway'), [])
  right('says so', s.has('evil.example'), true)
  right('other scheme', await r.click('scheme'), [])
  right('script behind an address', await r.click('hidden'), ['-R @/w/run.command'])

  const long = `https://a.b/${'x'.repeat(150)}/end`
  await show(long)
  right('folded', await r.click('/end'), [long])

  await r.type('cd docs/deep\r')
  await show('x.ts and docs/deep/x.ts')
  right('live directory', await r.click('x.ts and'), ['-t @/w/docs/deep/x.ts'])
  right('from the root', await r.click('docs/deep/x.ts'), ['-t @/w/docs/deep/x.ts'])
  await r.type('cd ../..\r')

  await show('https://a.b/drag report.pdf')
  const [x, y] = r.cell('https://a.b/drag', 0)
  s.keys(`\x1b[<0;${x};${y}M\x1b[<32;${x + 6};${y}M\x1b[<32;${x + 10};${y}M\x1b[<0;${x + 10};${y}m`)
  await Bun.sleep(700)
  right('a drag opens nothing', r.opened(), [])
  right('and selects', readFileSync(join(s.root, 'copied'), 'utf8'), 'https://a.b')

  // The menu: Open, Reveal, Copy.
  const menu = async (label: string): Promise<string[]> => {
    const [mx, my] = r.cell('report.pdf')
    s.keys(`\x1b[<35;${mx};${my}M`)
    await s.settle(150)
    s.keys(`\x1b[<2;${mx};${my}M\x1b[<2;${mx};${my}m`)
    await s.settle(150)
    return r.click(label)
  }
  right('menu, open', await menu('Open'), ['@/w/report.pdf'])
  right('menu, reveal', await menu('Reveal in Finder'), ['-R @/w/report.pdf'])
  await menu('Copy path')
  right('menu, copy', readFileSync(join(s.root, 'copied'), 'utf8'), `${w}/report.pdf`)

  // Labels, from the terminal: leader, f.
  await r.type('\x17f')
  await r.type('s')
  await Bun.sleep(400)
  right('label', r.opened(), ['@/w/report.pdf'])

  // A program that is no assistant keeps the clicks on paths.
  await r.type(`claude\r`, 'report.pdf')
  await r.type('', 'drag')
  right('path in a program', await r.click('report.pdf'), [])
  right('it heard the click', s.has('[<0;'), true)
  right('with control', await r.click('report.pdf', 16), ['@/w/report.pdf'])
  right('web in a program', await r.click('https://a.b/drag'), ['https://a.b/drag'])

  // The same program as an assistant.
  writeFileSync(join(s.root, 'said'), 'Wrote report.pdf and `docs/été 1.pdf` for you\n')
  await r.type('\x1a')
  await r.type('\x0e')
  await r.type('claude')
  await r.type('\r', 'Wrote')
  await s.settle(500)
  right('assistant', await r.click('report.pdf'), ['@/w/report.pdf'])
  right('it did not hear of it', s.has('[<0;'), false)
  right('assistant, with alt', await r.click('report.pdf', 8), [])
  right('it did now', s.has('[<8;'), true)
  const [dx, dy] = r.cell('report.pdf')
  s.keys(`\x1b[<0;${dx};${dy}M\x1b[<0;${dx};${dy}m\x1b[<0;${dx};${dy}M\x1b[<0;${dx};${dy}m`)
  await Bun.sleep(700)
  right('a double click is the program’s', [r.opened(), s.has('[<0;')], [[], true])
  const before = s.output
  await Bun.sleep(1500)
  right('nothing is drawn when idle', s.output - before, 0)

  const e = new Run('b', '[external_editor]\ncommand = "code"\n')
  e.side.put('docs/deep/x.ts', 'const a = 1\n')
  e.side.put('page.html', '<p>\n')
  e.side.start()
  await e.side.until(() => e.side.has('Quit'))
  await e.side.settle()
  await e.type('\x0e')
  await e.type('term')
  await e.type('\r', '$')
  await e.type('clear; echo at docs/deep/x.ts:12:7 page.html\r', 'at docs')
  right('editor', await e.click('docs/deep/x.ts'), ['code -g @/w/docs/deep/x.ts:12'])
  right('still a document', await e.click('page.html'), ['@/w/page.html'])
} catch (error) {
  failed++
  say(String(error))
} finally {
  for (const x of runs) await x.side.stop()
  rmSync(base, { force: true, recursive: true })
}
say(failed === 0 ? 'all right' : `${failed} wrong`)
process.exit(failed === 0 ? 0 : 1)
