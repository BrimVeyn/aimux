/* oxlint-disable typescript/no-explicit-any, typescript/no-non-null-assertion, typescript/strict-boolean-expressions, eslint/no-console, eslint/no-nested-ternary, react-perf/jsx-no-new-object-as-prop, unicorn/prefer-string-replace-all, perfectionist/sort-objects */
// Compares what the TypeScript and the Blood sides record and show of AI usage, over made-up
// transcripts in a throwaway home: the rollup, the pages of the stats screen, the counters, and the
// quotas, asked of a `curl` and a `security` of ours. Nothing reaches the network or a keychain.
//   bun blood/tools/compare-usage.tsx BINARY PROBE [SEEDS]
// BINARY is `blood build aimux.main`, PROBE is `blood build aimux.probe.main`.
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const [binaryArg, probeArg, seedsArg] = process.argv.slice(2)
if (binaryArg === undefined || probeArg === undefined) {
  throw new Error('usage: compare-usage.tsx BINARY PROBE [SEEDS]')
}
const binary = resolve(binaryArg)
const probe = resolve(probeArg)

// A process reads its zone, and `homedir()` its home, once: both have to be right from the start.
if (process.env.AIMUX_COMPARE_BASE === undefined) {
  const made = realpathSync(mkdtempSync(join(tmpdir(), 'aimux-usage-')))
  mkdirSync(join(made, 'home'))
  mkdirSync(join(made, 'bin'))
  let failed = 0
  for (const zone of ['Europe/Paris', 'America/New_York', 'Asia/Kolkata']) {
    const env = {
      AIMUX_COMPARE_BASE: made,
      AIMUX_PROFILE: 'compare',
      HOME: join(made, 'home'),
      PATH: `${made}/bin:${process.env.PATH}`,
      TZ: zone,
      XDG_RUNTIME_DIR: made,
    }
    const r = Bun.spawnSync([process.execPath, import.meta.path, binary, probe, seedsArg ?? '4'], {
      cwd: resolve(import.meta.dir, '../..'),
      env,
      stderr: 'inherit',
      stdout: 'inherit',
    })
    if (r.exitCode !== 0) failed = 1
  }
  rmSync(made, { force: true, recursive: true })
  process.exit(failed)
}

const base = process.env.AIMUX_COMPARE_BASE
const home = process.env.HOME!
const { testRender } = await import('@opentui/react/test-utils')
const { runUsageRollup } = await import('../../src/services/usage-history/rollup')
const store = await import('../../src/services/usage-history/store')
const counters = await import('../../src/services/aimux-counters/store')
const { UsagePage } = await import('../../src/ui/components/stats/usage-page')
const { ProjectsPage } = await import('../../src/ui/components/stats/projects-page')
const { AimuxPage } = await import('../../src/ui/components/stats/aimux-page')
const { dayDetails, packFacts } = await import('../../src/ui/components/stats/day-facts')
const { fetchClaudeUsage } = await import('../../src/services/ai-usage/adapters/claude')
const { fetchCodexUsage } = await import('../../src/services/ai-usage/adapters/codex')
const { aiUsageStore } = await import('../../src/state/ai-usage-store')
const { WORKTREE_COLORS, readWorktreeColorCounts } =
  await import('../../src/platform/worktree-colors')

type Json = any
let failures = 0
let checks = 0

const sorted = (v: Json): Json =>
  Array.isArray(v)
    ? v.map(sorted)
    : v !== null && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([k, x]) => [k, sorted(x)])
        )
      : v

function firstDifference(a: Json, b: Json, path = ''): string {
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    return a === b ? '' : `${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`
  }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const found = firstDifference(a[key], b[key], `${path}/${key}`)
    if (found !== '') return found
  }
  return ''
}

function same(name: string, theirs: Json, ours: Json): void {
  checks++
  const difference = firstDifference(sorted(theirs), sorted(ours))
  if (difference === '') return
  failures++
  console.log(`DIFFERS ${process.env.TZ} ${name}\n  ${difference}`)
}

function run(argv: string[], env: Record<string, string> = {}): string {
  const r = Bun.spawnSync(argv, { env: { ...process.env, ...env } as Record<string, string> })
  if (r.exitCode !== 0) throw new Error(`${argv.join(' ')}: ${r.exitCode} ${r.stderr.toString()}`)
  return r.stdout.toString()
}

function write(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

let state = 1
const random = (n: number): number => {
  state = (state * 1103515245 + 12345) % 2147483648
  return Math.floor((state / 2147483648) * n)
}
const pick = <T,>(xs: readonly T[]): T => xs[random(xs.length)]!

const NOW = Date.parse('2026-11-04T09:41:07.250Z')
const DAY = 86_400_000
const history = join(home, '.config/aimux/usage-history.json')
const countersFile = join(home, '.config/aimux/usage-counters.json')

// ---- Made-up transcripts

const MODELS = [
  'claude-opus-5',
  'claude-haiku-4-5-20251001',
  'claude-sonnet-4-6',
  'claude-unknown-1',
  '<synthetic>',
  '',
]

function transcripts(days: number): void {
  for (const dir of ['.claude', '.codex']) rmSync(join(home, dir), { force: true, recursive: true })
  let n = 0
  for (let file = 0; file < 12; file++) {
    let ms = NOW - random(days) * DAY - random(DAY)
    const lines: string[] = []
    for (let i = 0; i < 40; i++) {
      ms += random(10) === 0 ? random(5 * 3_600_000) : random(400_000)
      n++
      const usage: Json = { input_tokens: random(3000), output_tokens: random(2000) }
      if (random(3) > 0) usage.cache_read_input_tokens = random(90_000)
      if (random(3) > 0) usage.cache_creation_input_tokens = random(9000)
      const line: Json = {
        gitBranch: pick(['main', 'feat/é-long-branch-name', 'fix/b', '', undefined]),
        message: { id: random(9) === 0 ? undefined : `m${n}`, model: pick(MODELS), usage },
        requestId: `r${n}`,
        timestamp: new Date(ms).toISOString(),
      }
      if (random(20) === 0) delete line.timestamp
      if (random(20) === 0) line.message.usage = undefined
      const text = JSON.stringify(line)
      lines.push(text)
      if (random(8) === 0) lines.push(text)
      if (random(12) === 0)
        lines.push(
          '{"type":"user","message":"no \\"output_tokens\\" here"}',
          'not json "output_tokens"'
        )
      if (random(30) === 0) lines.push(JSON.stringify({ big: 'x'.repeat(1_500_000) }))
    }
    write(
      join(
        home,
        '.claude/projects',
        `p${file % 3}`,
        file % 2 === 0 ? '' : 'deep/er',
        `${file}.jsonl`
      ),
      lines.join('\n') + (file % 3 === 0 ? '\n' : `\n${lines[0]!.slice(0, 80)}`)
    )
  }
  const prompts: string[] = []
  for (let i = 0; i < 700; i++) {
    const ms = NOW - random(days) * DAY - random(DAY)
    prompts.push(
      JSON.stringify({
        display: pick([
          'oui',
          'corrige le bogue é',
          'a much longer prompt '.repeat(random(20)),
          '🎉 fête',
          undefined,
        ]),
        project: pick([
          '/Users/x/projects/aimux',
          '/Users/x/Documents/a/very/deep/one',
          '/tmp',
          '',
          undefined,
        ]),
        sessionId: pick([`s${random(60)}`, `s${random(60)}`, `s${random(9)}`, '', undefined]),
        timestamp: random(5) === 0 ? String(ms) : ms,
      })
    )
  }
  prompts.push('{"timestamp":"never"}', '{"timestamp":0}', '{"timestamp":17')
  write(join(home, '.claude/history.jsonl'), prompts.join('\n'))
  for (let file = 0; file < 4; file++) {
    let ms = NOW - random(days) * DAY
    const lines = [
      JSON.stringify({ payload: { model: 'gpt-5-codex' }, timestamp: new Date(ms).toISOString() }),
    ]
    for (let i = 0; i < 25; i++) {
      ms += random(900_000)
      const input = random(20_000)
      lines.push(
        JSON.stringify({
          payload: {
            info: {
              last_token_usage: {
                cached_input_tokens: random(input + 1),
                input_tokens: input,
                output_tokens: random(900),
                total_tokens: input + random(900),
              },
              total_token_usage: { total_tokens: 9e9 },
            },
          },
          timestamp: new Date(ms).toISOString(),
        })
      )
      if (random(9) === 0)
        lines.push(JSON.stringify({ payload: { model: 'gpt-5-mini', info: null }, timestamp: 'x' }))
    }
    write(join(home, '.codex/sessions/2026/11', `${file}.jsonl`), lines.join('\n'))
  }
}

async function compareRollup(name: string, start: string | null): Promise<void> {
  const outcome = async (roll: () => Promise<number> | number): Promise<Json> => {
    rmSync(history, { force: true })
    if (start !== null) write(history, start)
    const code = await roll()
    return { code, file: JSON.parse(readFileSync(history, 'utf8')) }
  }
  const theirs = await outcome(runUsageRollup)
  const ours = await outcome(
    () =>
      Bun.spawnSync([binary, 'usage-rollup'], { env: process.env as Record<string, string> })
        .exitCode
  )
  same(name, theirs, ours)
}

// ---- The pages, drawn from the Blood side's data as the TypeScript screen draws them

const cut = (s: string, max: number): string =>
  max <= 0 ? '' : s.length <= max ? s : max === 1 ? '…' : `${s.slice(0, max - 1)}…`
const fill = (value: number, max: number, segments: number): string => {
  const n =
    max <= 0
      ? 0
      : Math.min(segments, Math.max(value > 0 ? 1 : 0, Math.round((value / max) * segments)))
  return '▄'.repeat(n) + '▁'.repeat(segments - n)
}
const between = (left: string, right: string, width: number): string =>
  left + ' '.repeat(Math.max(0, width - left.length - right.length)) + right

function calendarLines(c: Json, details: Json, lines: string[], width: number): string[] {
  const inner = c.width - 4
  let months = '»    '
  for (const m of c.months) months = months.padEnd(5 + m.offset) + m.name
  const rows = [months, `     ${'─'.repeat(c.weeks * 2)}`]
  for (const [i, cells] of c.rows.entries()) {
    rows.push(
      ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]!.padEnd(5) +
        cells.map((x: Json) => (x.day === '' ? '  ' : '\u{F14FB} ')).join('')
    )
  }
  const box = [
    `╭${'─'.repeat(c.width - 2)}╮`,
    ...rows.map((r) => `│ ${r.padEnd(inner)} │`),
    `╰${'─'.repeat(c.width - 2)}╯`,
  ]
  if (!c.beside) return [...box, c.summary, details.title, ...lines.map((l) => cut(l, width))]
  const facts: Json[] =
    details.facts.length === 0 ? [{ label: '', value: 'nothing recorded' }] : details.facts
  const per = Math.max(7, Math.ceil(facts.length / 2))
  const column = (f: Json): string =>
    (f === undefined ? '' : f.label.padEnd(14) + cut(f.value, 22)).padEnd(38)
  const panel = [`╭─${details.title}${'─'.repeat(77 - details.title.length)}╮`]
  for (let i = 0; i < 7; i++) panel.push(`│ ${column(facts[i])}${column(facts[per + i])} │`)
  panel.push(`╰${'─'.repeat(78)}╯`)
  return [...box.map((l, i) => `${l}  ${panel[i] ?? ''}`), c.summary]
}

function sectionLines(s: Json, report: Json): string[] {
  const width = s.width
  const out: string[] = []
  const legend = s.title === 'Activity'
  if (s.title !== '')
    out.push(
      between(
        `${s.glyph} ${s.title}`,
        legend ? 'Less \u{F14FB} \u{F14FB} \u{F14FB} \u{F14FB} \u{F14FB} More' : s.note,
        width
      )
    )
  if (s.title !== '' && !legend) out.push('─'.repeat(width))
  for (const raw of s.content) {
    const [kind, c]: [string, Json] =
      typeof raw === 'string' ? [raw, null] : (Object.entries(raw)[0] as [string, Json])
    if (kind === 'Muted') out.push(c.text)
    if (kind === 'Bars') {
      const label = Math.max(6, Math.min(20, Math.round(width / 3)))
      const room = Math.max(4, width - label - 10)
      for (const b of c.bars) {
        out.push(
          cut(b.label, label - 1).padEnd(label) +
            fill(b.value, b.max, Math.min(32, room)) +
            b.text.padStart(10 + room - Math.min(32, room))
        )
      }
    }
    if (kind === 'Chart') {
      const { chart, ruler, caption } = c.view
      const axis = chart.axis[0].length
      const wide = chart.bars[0].length
      for (const [i, bar] of chart.bars.entries()) out.push(`${chart.axis[i]}│ ${bar}`)
      out.push(`${' '.repeat(axis)}└${'─'.repeat(wide + 1)}`, ' '.repeat(axis + 2) + ruler)
      if (caption !== '')
        out.push(
          ' '.repeat(axis + 2 + Math.max(0, Math.floor((wide - caption.length) / 2))) + caption
        )
    }
    if (kind === 'Facts') {
      const per = Math.ceil(c.facts.length / c.columns)
      const own = Math.floor(width / c.columns)
      const label = Math.max(8, Math.min(20, Math.floor(own / 2)))
      for (let i = 0; i < per; i++) {
        let line = ''
        for (let k = 0; k < c.columns; k++) {
          const f = c.facts[k * per + i]
          line += (
            f === undefined ? '' : cut(f.label, label - 1).padEnd(label) + cut(f.value, own - label)
          ).padEnd(own)
        }
        out.push(line)
      }
    }
    if (kind === 'Records') {
      const label = Math.max(10, Math.min(24, Math.round(width / 3)))
      for (const r of c.records)
        out.push(between(cut(r.label, label - 1).padEnd(label) + r.value, r.when, width))
    }
    if (kind === 'Quotas') {
      if (report.quotas.length === 0) out.push('no data yet — collecting…')
      for (const t of report.quotas) {
        out.push(between(t.title, t.note, width))
        if (t.error !== '') {
          out.push(cut(t.error, width))
          continue
        }
        if (t.rows.length === 0) out.push('no window data')
        for (const r of t.rows) {
          const room = width - 31
          out.push(
            cut(r.label, 8).padEnd(9) +
              fill(r.percent, 100, 16) +
              r.text.padStart(5) +
              (r.meta !== '' && room > 8 ? ` · ${cut(r.meta, room - 3)}` : '')
          )
          if (r.pace !== '') out.push(' '.repeat(9) + cut(r.pace, width - 9))
        }
      }
    }
    if (kind === 'Calendar')
      out.push(
        ...calendarLines(
          report.calendar,
          report.days[0],
          report.lines[0],
          report.pages[0].split.usable
        )
      )
    if (kind === 'Palette') {
      const { columns, favourite } = report.palette
      for (let i = 0; i < 240 / columns; i++) out.push('▄ '.repeat(columns))
      const n = readWorktreeColorCounts()[favourite] ?? 0
      out.push(
        '',
        `▄▄ ${favourite} · ${n === 0 ? 'never used' : `${n} workspace${n === 1 ? '' : 's'}`}`
      )
    }
  }
  if (s.title !== '') out.push('')
  return out
}

function pageLines(page: Json, report: Json): string[] {
  if (page.notice !== '') return [page.notice]
  const { left, right, two_up: twoUp, usable } = page.split
  const slot = Math.floor(usable / page.tiles.length)
  const out = [
    page.tiles.map((t: Json) => `${t.glyph} ${t.label} ${t.value}`.padEnd(slot)).join(''),
    '─'.repeat(usable),
  ]
  const block = (sections: Json[]): string[] => sections.flatMap((s) => sectionLines(s, report))
  out.push(...block(page.top))
  const [l, r] = [block(page.left), block(page.right)]
  if (twoUp) {
    for (let i = 0; i < Math.max(l.length, r.length); i++) {
      out.push(`${(l[i] ?? '').slice(0, left).padEnd(left)} │ ${(r[i] ?? '').slice(0, right)}`)
    }
  } else out.push(...l, ...r)
  out.push(...block(page.bottom))
  if (page.footer !== '') out.push(page.footer)
  return out
}

// Blanks are left out: some of the glyphs count for two columns in one renderer and one here. So is
// the line of the calendar's legend, which the TypeScript layout crushes over a short calendar.
const tidy = (lines: string[]): string[] =>
  lines.map((l) => l.replace(/\s+/g, '')).filter((l) => l !== '' && !l.endsWith('\u{F14FB}More'))

async function comparePages(name: string, width: number): Promise<void> {
  const RealDate = Date
  const file = store.readUsageHistory()
  const todayDate = new Date(NOW)
  const data = {
    claude: file.tools.claude ?? {},
    codex: file.tools.codex ?? {},
    counters: counters.readCounters().days,
    today: store.localDay(todayDate),
    todayDate,
    unreadable: file.version < 1,
    worktreeColors: readWorktreeColorCounts(),
  }
  const shown = [data.today, ...Object.keys(data.claude).slice(0, 25), '2020-02-29']
  const report = JSON.parse(run([probe, 'usage', String(NOW), String(width), ...shown]))
  globalThis.Date = class extends RealDate {
    constructor(...args: any[]) {
      if (args.length === 0) super(NOW)
      else super(...(args as [number]))
    }
  } as DateConstructor
  try {
    for (const [i, Page] of [UsagePage, ProjectsPage, AimuxPage].entries()) {
      const view = await testRender(<Page data={data} width={width} />, { height: 160, width })
      ;(globalThis as Json).IS_REACT_ACT_ENVIRONMENT = false
      await view.renderOnce()
      const theirs = tidy(view.captureCharFrame().split('\n'))
      view.renderer.destroy()
      const ours = tidy(pageLines(report.pages[i], report))
      // A line too long for its box is clipped there; what is left of it has to be the same. The tiles
      // of a narrow screen are crushed instead, and are compared on the wider ones.
      const seen = ours.map((l, k) =>
        theirs[k] !== undefined &&
        ((theirs[k].length > 40 && l.startsWith(theirs[k])) || (width < 80 && k === 0))
          ? theirs[k]
          : l
      )
      same(`${name}, page ${i}, ${width} wide`, theirs, seen)
    }
    for (const [i, key] of shown.entries()) {
      const d = dayDetails(key, data.claude[key])
      same(
        `${name}, day ${key}`,
        {
          facts: d.rows,
          lines: d.rows.length === 0 ? ['nothing recorded'] : packFacts(d.rows, width - 2),
          title: d.title,
        },
        {
          facts: report.days[i].facts.map((f: Json) => [f.label, f.value]),
          lines: report.lines[i],
          title: report.days[i].title,
        }
      )
    }
  } finally {
    globalThis.Date = RealDate
  }
}

// ---- Quotas

const script = (name: string, body: string): void => {
  write(join(base, 'bin', name), `#!/bin/sh\n${body}\n`)
  chmodSync(join(base, 'bin', name), 0o755)
}

async function compareFetch(
  name: string,
  tool: 'claude' | 'codex',
  status: number,
  body: string,
  sees: string[]
): Promise<void> {
  write(join(base, 'reply'), body)
  write(join(base, 'status'), String(status))
  globalThis.fetch = (async (url: string, init: Json) => {
    write(
      join(base, 'theirs'),
      `${url}\n${Object.entries(init.headers)
        .map(([k, v]) => `${k}: ${String(v)}`)
        .sort()
        .join('\n')}`
    )
    return new Response(body, { status })
  }) as unknown as typeof fetch
  const theirs: Json =
    tool === 'claude' ? await fetchClaudeUsage({} as Json) : await fetchCodexUsage({} as Json)
  const ours = JSON.parse(run([binary, 'usage-task', tool]))
  for (const s of [theirs, ours]) {
    delete s.lastUpdated
    for (const w of s.windows) if (w.pace) w.pace.delta = Math.round(w.pace.delta)
  }
  same(name, theirs, ours)
  if (sees.length === 0) return
  const asked = readFileSync(join(base, 'asked'), 'utf8')
  const options = [...asked.matchAll(/^(url|header) = "(.*)"$/gm)].map((m) =>
    m[2]!.replace(/\\(.)/g, '$1')
  )
  same(
    `${name}, the request`,
    readFileSync(join(base, 'theirs'), 'utf8').split('\n').sort(),
    options.sort()
  )
  if (readFileSync(join(base, 'argv'), 'utf8').includes('oken')) {
    failures++
    console.log('DIFFERS a token is on the command line of curl')
  }
}

script(
  'curl',
  `printf '%s ' "$@" > '${base}/argv'; cat > '${base}/asked'; cat '${base}/reply'; printf '\\n'; cat '${base}/status'`
)
const at = (seconds: number): string => new Date(Date.now() + seconds * 1000).toISOString()
const inSeconds = (seconds: number): number => Math.round(Date.now() / 1000) + seconds

script('security', 'exit 1')
await compareFetch('claude, signed out', 'claude', 200, '{}', [])
script(
  'security',
  `echo '{"claudeAiOauth":{"accessToken":"sk-token\\\\"q","rateLimitTier":"default_claude_max_20x"}}'`
)
const claudeReply = JSON.stringify({
  five_hour: { utilization: 61.4, resets_at: at(2 * 3600 + 330) },
  seven_day: { utilization: 20, resets_at: at(3 * 86400 + 5 * 3600 + 30) },
  seven_day_opus: { utilization: 130, resets_at: null },
  seven_day_sonnet: null,
  limits: [
    {
      kind: 'weekly_scoped',
      percent: 12,
      resets_at: at(3600 * 30 + 30),
      scope: { model: { display_name: 'Fable' } },
    },
    { kind: 'weekly_scoped', percent: 12, scope: { model: { display_name: 'Opus' } } },
    { kind: 'weekly_scoped', percent: 12, scope: null },
    { kind: 'session', percent: 3 },
  ],
})
await compareFetch('claude', 'claude', 200, claudeReply, ['url'])
await compareFetch(
  'claude, weekly nearly over',
  'claude',
  200,
  JSON.stringify({ seven_day: { utilization: 95, resets_at: at(4 * 86400 + 30) } }),
  []
)
await compareFetch('claude, refused', 'claude', 401, 'no', [])
await compareFetch('claude, broken', 'claude', 529, 'no', [])
write(
  join(home, '.codex/auth.json'),
  JSON.stringify({ tokens: { access_token: 'codex-token', account_id: 'acc-1' } })
)
const codexReply = JSON.stringify({
  plan_type: 'plus',
  rate_limit: {
    primary_window: {
      used_percent: 33,
      reset_at: inSeconds(4 * 86400 + 30),
      limit_window_seconds: 604800,
    },
    secondary_window: {
      used_percent: 0,
      reset_at: inSeconds(3 * 3600 + 30),
      limit_window_seconds: 18000,
    },
  },
})
for (const [name, config] of [
  ['default', ''],
  ['own server', 'chatgpt_base_url = "http://127.0.0.1:9/x//" # mine'],
  ['bare', "chatgpt_base_url = 'https://chatgpt.com/'"],
] as const) {
  write(join(home, '.codex/config.toml'), config)
  await compareFetch(`codex, ${name}`, 'codex', 200, codexReply, ['url'])
}
await compareFetch('codex, no windows', 'codex', 200, '{"plan_type":"education"}', [])
await compareFetch('codex, refused', 'codex', 403, '', [])
await compareFetch('codex, broken', 'codex', 500, '', [])

// ---- Counters, history and pages

const v1 = JSON.stringify({
  version: 1,
  tools: {
    claude: {
      '2025-11-20': {
        branches: {},
        models: { 'claude-opus-4-6': 90_000 },
        prompts: 41,
        tokens: { cacheRead: 1, cacheWrite: 2, input: 3, output: 4, total: 90_010 },
      },
      '2026-11-01': {
        branches: { old: 5 },
        models: {},
        prompts: 99_999,
        tokens: { cacheRead: 1, cacheWrite: 1, input: 1, output: 1, total: 9e12 },
        kept: true,
      },
    },
  },
})

const snapshotAt = (tool: string, minutes: number, extra: Json): Json => ({
  burnRatePerHour: null,
  costUSD: null,
  lastUpdated: new Date(NOW - minutes * 60_000).toISOString(),
  percent: 1,
  planTier: null,
  resetAt: null,
  timeRemaining: null,
  tokens: { cache: 0, input: 0, output: 0, total: 0 },
  tool,
  windows: [],
  ...extra,
})
const windowOf = (
  label: string,
  percent: number | null,
  hours: number,
  seconds: number,
  pace: Json = null
): Json => ({
  kind: label.toLowerCase(),
  label,
  pace,
  percent,
  resetAt: new Date(NOW + hours * 3_600_000).toISOString(),
  timeRemaining: `${hours}h`,
  windowSeconds: seconds,
})

for (let seed = 1; seed <= Number(seedsArg); seed++) {
  state = seed * 7919
  const span = pick([5, 40, 200, 390])
  transcripts(span)
  await compareRollup(`rollup, seed ${seed}`, null)
  await compareRollup(`rollup over version 1, seed ${seed}`, v1)
  await compareRollup(`rollup over a broken file, seed ${seed}`, null)

  rmSync(countersFile, { force: true })
  const days = seed === 1 ? 0 : 60
  for (let i = 0; i < days; i++) {
    const deltas: Json = {}
    for (const key of [
      'keys',
      'uptimeMs',
      'runsStarted',
      'tabsOpened',
      'splitsVertical',
      'splitsHorizontal',
      'scrollLines',
      'workspacesCreated',
      'snippetsFired',
      'daemonRestarts',
    ]) {
      if (random(4) > 0)
        deltas[key] = random(key === 'uptimeMs' ? 9 * 3_600_000 : key === 'keys' ? 30_000 : 40)
    }
    counters.saveCounters(store.localDay(new Date(NOW - random(50) * DAY)), deltas, {
      longestRunMs: random(8 * 3_600_000),
    })
  }
  write(
    join(home, '.config/aimux/worktree-colors.json'),
    JSON.stringify(
      Object.fromEntries(
        WORKTREE_COLORS.filter(() => random(9) === 0).map((c) => [c, 1 + random(4)])
      )
    )
  )

  const snapshots = pick([
    [],
    [
      snapshotAt('claude', 4, {
        planTier: 'Max',
        windows: [
          windowOf('Session', 70, 3, 18000),
          windowOf('Weekly', 91, 90, 604800, {
            delta: 1,
            label: 'Behind (+9%)',
            rightText: null,
            stage: 'behind',
          }),
          windowOf('Fable', null, 1, 604800),
        ],
      }),
      snapshotAt('codex', 200, { error: 'codex api 500' }),
    ],
    [
      snapshotAt('claude', 2000, {
        error: 'gone',
        stale: true,
        windows: [windowOf('A-long-label', 100, 200, 604800)],
      }),
      snapshotAt('codex', 0, {}),
    ],
  ])
  aiUsageStore.getState().clear()
  const cache: Json = {}
  for (const s of snapshots) {
    aiUsageStore.getState().setSnapshot(s)
    cache[s.tool] = { fetchedAt: NOW, snapshot: s }
  }
  write(join(home, '.cache/aimux/ai-usage.json'), JSON.stringify(cache))
  for (const width of [60, 94, 131, 210]) await comparePages(`seed ${seed}`, width)
}
rmSync(history, { force: true })
await comparePages('no history', 120)

// What must not be written over is not, on either side.
for (const text of ['{ broken', '{"version":3,"tools":{}}', '{"tools":{}}']) {
  write(history, text)
  const theirs = await runUsageRollup()
  const ours = Bun.spawnSync([binary, 'usage-rollup'], {
    env: process.env as Record<string, string>,
  }).exitCode
  same(
    `refuses to write over ${text}`,
    { code: theirs, text },
    { code: ours, text: readFileSync(history, 'utf8') }
  )
}

console.log(`${process.env.TZ}: ${checks} comparisons, ${failures} differences`)
process.exit(failures > 0 ? 1 : 0)
