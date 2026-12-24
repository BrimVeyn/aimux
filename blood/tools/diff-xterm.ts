// Feeds the same bytes to xterm.js (what the TypeScript terminal manager runs) and to the Blood
// binary's `vt-snapshot`, and compares what the UI would receive. Usage:
//   bun blood/tools/diff-xterm.ts BINARY [fuzz-count] [capture-file...]
import { Terminal } from '@xterm/headless'
import { readFileSync } from 'node:fs'

import { snapshotTerminal } from '../../src/pty/terminal-snapshot'

interface Case {
  name: string
  input: string
  cols?: number
  rows?: number
  up?: number
  resize?: [number, number]
  /** `vt` differs here on purpose; see the README. Reported if it ever stops differing. */
  known?: true
  /** The pieces `input` is made of, so a failing fuzz case can be reduced. */
  ops?: string[]
}

const E = '\u001b'
const log = (line: string): boolean => process.stdout.write(`${line}\n`)
const lines = (n: number): string => Array.from({ length: n }, (_, i) => `line ${i}`).join('\r\n')

const CASES: Case[] = [
  { input: '', name: 'empty' },
  { input: 'hello', name: 'plain' },
  { input: `${E}[31mred${E}[0m ${E}[1;3;4mbig${E}[22;23;24m x`, name: 'sgr' },
  {
    input: `${E}[38;5;200ma${E}[48;5;17mb${E}[38;2;1;2;3mc${E}[48;2;250;251;252md`,
    name: 'colors',
  },
  { input: `${E}[38:2::9:8:7ma${E}[4:3mb${E}[90mc${E}[107md`, name: 'colon-colors' },
  { input: `${E}[7minv${E}[31mred${E}[44mblue${E}[27mno`, name: 'inverse' },
  { input: `${E}]8;;https://a.b/c${E}\\link${E}]8;;${E}\\ no`, name: 'osc8' },
  { cols: 10, input: 'echo hello world and more\r\nnext', name: 'wrap' },
  { cols: 10, input: '0123456789', name: 'pending-wrap' },
  { cols: 10, input: '0123456789\r\nx', name: 'full-line-newline' },
  { input: `${E}[44m${E}[2J${E}[Hx${E}[K`, name: 'bce' },
  { input: `漢字 ok é e\u0301`, name: 'wide-and-combining' },
  { cols: 9, input: 'abcdefgh漢字', name: 'wide-at-edge' },
  { input: lines(60), name: 'scrollback' },
  { input: lines(60), name: 'scrolled-up', up: 7 },
  { input: lines(60), name: 'scrolled-top', up: 999 },
  { input: lines(12), name: 'short-screen-tail', rows: 4 },
  { input: lines(12), name: 'short-screen-tail-scrolled', rows: 4, up: 2 },
  { input: `main${E}[?1049h${E}[Halt screen${E}[5;5Hx`, name: 'alt-screen' },
  { input: `main${E}[?1049halt${E}[?1049lback`, name: 'alt-screen-left' },
  { input: `${lines(30)}${E}[5;10r${E}[5;1H${E}M${E}M${E}[10;1H\n\nz`, name: 'margins' },
  { input: `abcdef${E}[3D${E}[2P${E}[2@${E}[1X`, name: 'insert-delete-chars' },
  { input: `${lines(10)}${E}[3;1H${E}[2L${E}[6;1H${E}[M`, name: 'insert-delete-lines' },
  { input: `${E}(0lqqk${E}(B`, name: 'dec-graphics' },
  { input: `a\tb\tc${E}[3g\r\td`, name: 'tabs' },
  { input: `${E}[?25lhidden`, name: 'cursor-hidden' },
  { input: `${E}[5 qbar`, name: 'cursor-bar' },
  { input: `${E}[4 q${E}[0 qdefault`, name: 'cursor-reset' },
  { input: `${E}[?1000h${E}[?1006h${E}[?1004h${E}[?2004h`, name: 'modes' },
  { input: `${E}[?1002h${E}[?1007h`, name: 'modes-drag-altscroll' },
  { input: `${E}[?1003h${E}[?1003l`, name: 'modes-off' },
  { input: `abc${E}7${E}[10;10Hx${E}8d`, name: 'save-restore' },
  { input: `${E}[c${E}[>c${E}[5n${E}[6n${E}[?6n`, name: 'reply-status' },
  { input: `${E}[?u${E}[>1u${E}_Gi=1,s=1,v=1,a=q,t=d,f=24;AAAA${E}\\`, name: 'reply-kitty' },
  {
    input: `${E}[?2026$p${E}[?2048$p${E}[?2027$p${E}[?2031$p${E}[?9001$p${E}[?1007$p`,
    name: 'reply-decrqm',
  },
  { input: `${E}[?25$p${E}[?2004$p${E}[4$p${E}[20$p${E}[?80$p`, name: 'reply-decrqm-known' },
  {
    input: `${E}[?2048h${E}[?996n${E}[14t${E}[18t${E}P+q524742${E}\\${E}[>q${E}[=c`,
    name: 'reply-silent',
  },
  { input: `${E}P$qm${E}\\${E}P$qr${E}\\`, name: 'reply-decrqss' },
  { input: `${E}]10;?${E}\\${E}]4;1;?\u0007`, name: 'reply-colors-unset' },
  {
    cols: 40,
    input: `${lines(5)}\r\n${'word '.repeat(30)}\r\n$ `,
    name: 'reflow-narrow',
    resize: [24, 24],
  },
  {
    cols: 24,
    input: `${lines(5)}\r\n${'word '.repeat(30)}\r\n$ `,
    name: 'reflow-wide',
    resize: [60, 24],
  },
  { input: `${lines(30)}${E}[3S`, known: true, name: 'iso-scroll-up' },
  { input: `${lines(30)}${E}[3T`, name: 'iso-scroll-down' },
  { input: `${lines(10)}${E}[2J`, name: 'iso-erase-screen' },
  { input: `${lines(60)}${E}[3J`, name: 'iso-erase-scrollback' },
  { input: `${E}[42m${lines(30)}`, name: 'iso-bce-scroll' },
  { input: `${E}[42mab\r\n\n\nc`, name: 'iso-bce-newline', rows: 8 },
  { cols: 20, input: `${'x'.repeat(50)}${E}[1;1H${E}[K`, known: true, name: 'iso-erase-wrapped' },
  {
    cols: 20,
    input: `${'x'.repeat(50)}${E}[2;1H${E}[J`,
    known: true,
    name: 'iso-erase-below-wrapped',
  },
  { cols: 20, input: `${'x'.repeat(50)}${E}[2;1Hnew`, name: 'iso-overwrite-wrapped' },
  { input: `${lines(30)}${E}[1;5r${E}[5;1H\n\n`, name: 'iso-top-region-scroll' },
  { input: `漢字${E}[2Gx`, name: 'iso-split-wide' },
  { input: `漢字${E}[1Gx`, name: 'iso-overwrite-wide' },
  { input: `ab漢${E}[4G${E}[K`, name: 'iso-erase-half-wide' },
  { input: `漢${E}[1Gé`, name: 'iso-narrow-over-wide' },
  { input: `${E}[7m   ${E}[K${E}[41m${E}[K`, name: 'iso-inverse-erase' },
  {
    cols: 40,
    input: `${lines(3)}\r\n${'word '.repeat(30)}`,
    known: true,
    name: 'iso-reflow-cursor-line',
    resize: [24, 24],
  },
  { input: lines(60), name: 'resize-shorter', resize: [80, 12] },
  { input: lines(60), name: 'resize-taller', resize: [80, 40] },
]

/**
 * Random but reproducible streams of the operations full-screen programs use. Left out, because
 * `vt` follows xterm and Ghostty where xterm.js does not: `CSI S` keeping history, `CSI T` filling
 * with the current background, DECRC after a scroll, edits and tabs while a wrap is pending (each one is
 * preceded by a column move here), and the style of the half of a wide character left behind.
 */
function fuzz(seed: number): Case {
  let s = seed * 2_654_435_761
  const next = (n: number): number => {
    s = (Math.imul(s ^ (s >>> 15), 2_246_822_519) + 0x9e3779b9) >>> 0
    return (s >>> 8) % n
  }
  const cols = 20 + next(60)
  const rows = 8 + next(20)
  const ops: string[] = []
  for (let i = 0; i < 150; i += 1) {
    const n = next(9)
    const op = [
      () => 'text run '.slice(0, 1 + next(9)),
      () => '\r\n',
      () => `${E}[${1 + next(rows)};${1 + next(cols)}H`,
      () => `${E}[${1 + next(cols)}G${E}[${next(3)}${'JK'[next(2)]}`,
      () => `${E}[${[0, 1, 3, 4, 7, 22, 23, 24, 27, 39, 49][next(11)]}m`,
      () => `${E}[${30 + next(8)};${40 + next(8)}m`,
      () => `${E}[${1 + next(cols)}G${E}[${1 + n}${'ABCDEFGPLM@XdG'[next(14)]}`,
      () => ['ß', 'é', '─', '│'][next(4)] ?? '',
      () => 'x'.repeat(next(cols * 2)),
      () => `${E}[${1 + next(4)};${rows - next(3)}r`,
      () => [`${E}M`, `${E}D`, '\r\b', `${E}[${1 + next(cols)}G\t`][next(4)] ?? '',
    ][next(11)]
    ops.push(op?.() ?? '')
  }
  return {
    cols,
    input: ops.join(''),
    name: `fuzz-${seed}`,
    ops,
    rows,
    up: next(4) === 0 ? next(10) : 0,
  }
}

const CURSOR = ['default', 'block', 'block', 'underline', 'underline', 'bar', 'bar'] as const

async function viaXterm(c: Case): Promise<object | null> {
  const t = new Terminal({
    allowProposedApi: true,
    cols: c.cols ?? 80,
    rows: c.rows ?? 24,
    scrollback: 1000,
  })
  let replies = ''
  let ps = 0
  let cursorVisible = true
  let alternateScrollMode = false
  t.onData((d) => (replies += d))
  t.parser.registerCsiHandler({ final: 'q', intermediates: ' ' }, (p) => {
    ps = typeof p[0] === 'number' ? p[0] : 0
    return false
  })
  for (const m of c.input.matchAll(new RegExp(`${E}\\[\\?([0-9;]+)([hl])`, 'g'))) {
    const params = m[1]?.split(';') ?? []
    if (params.includes('25')) cursorVisible = m[2] === 'h'
    if (params.includes('1007')) alternateScrollMode = m[2] === 'h'
  }
  // xterm.js throws from a timer on some streams and then never calls back.
  const done = await Promise.race([
    new Promise<boolean>((resolve) => t.write(c.input, () => resolve(true))),
    Bun.sleep(1500).then(() => false),
  ])
  if (!done) return null
  if (c.resize) {
    t.resize(...c.resize)
    t.scrollToBottom()
  }
  t.scrollLines(-(c.up ?? 0))
  const viewport = snapshotTerminal(t, {
    cursorBlink: ps === 0 ? undefined : ps % 2 === 1,
    cursorStyle: CURSOR[ps] ?? 'default',
    cursorVisible,
  })
  const modes = {
    alternateScrollMode,
    bracketedPasteMode: t.modes.bracketedPasteMode,
    isAlternateBuffer: t.buffer.active === t.buffer.alternate,
    mouseTrackingMode: t.modes.mouseTrackingMode,
    sendFocusMode: t.modes.sendFocusMode,
  }
  t.dispose()
  return JSON.parse(JSON.stringify({ modes, replies, viewport }))
}

async function viaBlood(binary: string, c: Case): Promise<unknown> {
  const args = [c.cols ?? 80, c.rows ?? 24, c.up ?? 0, ...(c.resize ?? [])].map(String)
  const run = Bun.spawn([binary, 'vt-snapshot', ...args], {
    env: { ...process.env, AIMUX_TERM_COLORS: '' },
    stderr: 'pipe',
    stdin: Buffer.from(c.input),
    timeout: 10_000,
  })
  const [out, err] = await Promise.all([
    new Response(run.stdout).text(),
    new Response(run.stderr).text(),
  ])
  return (await run.exited) === 0 ? JSON.parse(out) : { crashed: err }
}

/** The first few places two values differ, by path. */
function differences(a: unknown, b: unknown, path = '', out: string[] = []): string[] {
  if (out.length >= 4 || Bun.deepEquals(a, b)) return out
  if (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null) {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      differences(Reflect.get(a, key), Reflect.get(b, key), `${path}.${key}`, out)
    }
    return out
  }
  out.push(`${path}: xterm ${JSON.stringify(a)} | blood ${JSON.stringify(b)}`)
  return out
}

const [binary, fuzzCount = '200', ...captures] = process.argv.slice(2)
if (binary === undefined) throw new Error('usage: diff-xterm.ts BINARY [fuzz-count] [capture...]')
const cases = [
  ...CASES,
  ...captures.map((f) => ({ cols: 100, input: readFileSync(f, 'utf8'), name: f, rows: 30 })),
  ...Array.from({ length: Number(fuzzCount) }, (_, i) => fuzz(i + 1)),
]
/** Erasing part of a wrapped line leaves the two emulators disagreeing on whether it still wraps. */
function dropWraps(value: unknown): void {
  if (typeof value !== 'object' || value === null) return
  Reflect.deleteProperty(value, 'wrapped')
  for (const child of Object.values(value)) dropWraps(child)
}

process.on('uncaughtException', () => {
  // The xterm.js crash above; the case it belongs to times out and is counted as skipped.
})
async function run(c: Case): Promise<{ got: unknown; want: object | null }> {
  const [want, got] = await Promise.all([viaXterm(c), viaBlood(binary ?? '', c)])
  if (c.ops) for (const side of [want, got]) dropWraps(side)
  return { got, want }
}

/** Drops every op whose absence keeps the case failing. */
async function shrink(c: Case): Promise<Case> {
  let ops = c.ops ?? []
  for (let size = 32; size >= 1; size = Math.floor(size / 2)) {
    for (let i = 0; i < ops.length;) {
      const fewer = [...ops.slice(0, i), ...ops.slice(i + size)]
      const { got, want } = await run({ ...c, input: fewer.join(''), ops: fewer })
      if (want !== null && !Bun.deepEquals(want, got)) ops = fewer
      else i += size
    }
  }
  return { ...c, input: ops.join(''), ops }
}

let failed = 0
let skipped = 0
async function check(c: Case): Promise<void> {
  const { got, want } = await run(c)
  if (want === null) {
    skipped += 1
    return
  }
  if (Bun.deepEquals(want, got) !== (c.known === true)) return
  failed += 1
  if (failed > 30) return
  let shown: Awaited<ReturnType<typeof run>> = { got, want }
  if (c.ops) {
    const small = await shrink(c)
    shown = await run(small)
    log(JSON.stringify(small.input))
  }
  log(`✗ ${c.name} (${c.cols ?? 80}x${c.rows ?? 24})`)
  for (const d of differences(shown.want, shown.got)) log(`    ${d}`)
}
for (let i = 0; i < cases.length; i += 6) await Promise.all(cases.slice(i, i + 6).map(check))
log(
  `${cases.length - failed - skipped}/${cases.length} as expected, ${skipped} skipped (xterm.js crashed)`
)
process.exit(failed === 0 ? 0 : 1)
