/* oxlint-disable typescript/no-explicit-any, typescript/no-non-null-assertion, typescript/strict-boolean-expressions, eslint/no-console, perfectionist/sort-objects */
/**
 * Compares `blood/settings` with the TypeScript settings: the rows of the screen, the search, the
 * jumps between sections, and random presses, typed values and resets with what they leave in
 * `aimux.json`.
 *
 *   bun blood/tools/compare-settings.ts PROBE [SEEDS]
 *
 * PROBE is `blood build aimux.probe.main -o PROBE`, run in blood/. Runs in a throwaway HOME.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const probe = resolve(process.argv[2] ?? '')
const seeds = Number(process.argv[3] ?? 20)

if (process.env.AIMUX_COMPARE_HOME === undefined) {
  const home = mkdtempSync(join(tmpdir(), 'aimux-settings-'))
  const run = Bun.spawnSync(['bun', import.meta.path, probe, String(seeds)], {
    env: { AIMUX_COMPARE_HOME: home, HOME: home, PATH: process.env.PATH ?? '', SHELL: '/bin/zsh' },
    stderr: 'inherit',
    stdout: 'inherit',
  })
  rmSync(home, { force: true, recursive: true })
  process.exit(run.exitCode)
}

const home = process.env.AIMUX_COMPARE_HOME
const { getConfigPath } = await import('../../src/config')
const configPath = getConfigPath()
// The TypeScript side looks at this directory once, when its rows are imported.
mkdirSync(join(dirname(configPath), 'sounds'), { recursive: true })
for (const f of ['zap.mp3', 'zap.wav', 'Alarm.OGG', 'notes.txt', '.wav', 'bell.mp3']) {
  writeFileSync(join(dirname(configPath), 'sounds', f), '')
}
const { filterSettingRows } = await import('../../src/settings/search')
const { ALL_SETTING_ROWS, BUILTIN_SETTING_SECTIONS, sectionRows } =
  await import('../../src/settings/sections')
const { hydrateSettings, readRow, settingsStore, resetRow } =
  await import('../../src/settings/settings-store')
const { changeSelectedSetting, commitSettingText } =
  await import('../../src/app-runtime/settings-actions')
const { appReducer, createInitialState } = await import('../../src/state/store')
const { getSetupScriptPath } = await import('../../src/state/project-data')

let checks = 0
let wrong = 0
function same(what: string, mine: unknown, theirs: unknown): boolean {
  checks++
  if (Bun.deepEquals(mine, theirs)) return true
  wrong++
  if (wrong > 12) return false
  const a = JSON.stringify(mine) ?? 'undefined'
  const b = JSON.stringify(theirs) ?? 'undefined'
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const from = Math.max(0, i - 120)
  console.error(
    `DIFFERENT ${what}\n  blood ${a.slice(from, i + 200)}\n  ts    ${b.slice(from, i + 200)}`
  )
  return false
}

function random(seed: number): () => number {
  let s = seed * 2654435761
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** `aimux.toml` and what the TypeScript side is given for the same thing. */
const CONFIGS: [string, any][] = [
  ['', {}],
  [
    'snippet_trigger_char = ";"\n[auto_commit]\nenabled = true\ntimeout_ms = 5000\n[status_bar]\nseparator = "slant"\n[git_pane]\nprefetch_radius = 7\n',
    {
      snippetTriggerChar: ';',
      autoCommit: { enabled: true, timeoutMs: 10_000 },
      statusBar: { separator: 'slant' },
      gitPane: { prefetchRadius: 7 },
    },
  ],
]
const STORED = [
  {},
  {
    'autoCommit.timeoutMs': 999_999,
    'autoRename.enabled': false,
    'git.prefetchRadius': 3,
    'notifications.sound': 'ding',
    'statusBar.separator': 'wavy',
    'externalEditor.command': 'vim',
    'unknown': 4,
  },
]

const scripts: Record<string, string> = {
  one: '#!/usr/bin/env bash\nset -euo pipefail\n\n# a note\nbun install\n',
  many: 'a\nb\n',
}
for (const [id, text] of Object.entries(scripts)) {
  mkdirSync(dirname(getSetupScriptPath(id)), { recursive: true })
  writeFileSync(getSetupScriptPath(id), text)
}

const NOWHERE = -1

const KINDS: Record<string, string> = {
  action: 'Action',
  info: 'Info',
  number: 'Number',
  select: 'Select',
  text: 'Text',
  toggle: 'Toggle',
}

for (let seed = 1; seed <= seeds; seed++) {
  const rand = random(seed)
  const pick = <T>(all: readonly T[]): T => all[Math.floor(rand() * all.length)]!
  const [toml, user] = CONFIGS[seed % 2]!
  const stored = STORED[Math.floor(seed / 2) % 2]!
  writeFileSync(join(dirname(configPath), 'aimux.toml'), toml)
  writeFileSync(configPath, JSON.stringify({ customCommands: {}, settings: stored, version: 2 }))

  let state: any = createInitialState()
  const project = (id: string, name: string, defaultBaseRef?: string) => ({
    ...(defaultBaseRef === undefined ? {} : { defaultBaseRef }),
    createdAt: '',
    id,
    lastOpenedAt: '',
    name,
    updatedAt: '',
  })
  state = {
    ...state,
    customCommands: seed % 3 === 0 ? { claude: 'claude --fast' } : {},
    projects: [
      project('one', 'First', 'develop'),
      project('many', 'Second'),
      project('none', 'Third'),
    ],
    projectBar: { ...state.projectBar, visible: rand() < 0.5 },
    bars: {
      left: { ...state.bars.left, visible: rand() < 0.5, width: 20 + Math.floor(rand() * 30) },
      right: { ...state.bars.right, visible: rand() < 0.5, width: 20 + Math.floor(rand() * 30) },
    },
    gitPane: {
      ...state.gitPane,
      fileListMode: rand() < 0.5 ? 'tree' : 'flat',
      treeCompaction: rand() < 0.5,
    },
  }
  settingsStore.setState({
    defaults: {},
    fromConfigFile: new Set(),
    touched: new Set(),
    values: {},
  })
  hydrateSettings(ALL_SETTING_ROWS, user)
  const theirRow = (row: any): any => ({
    id: row.id,
    label: row.label,
    kind: KINDS[row.kind],
    value: String(readRow(row, { state, values: settingsStore.getState().values })),
    touched: row.storage === 'settings' && settingsStore.getState().touched.has(row.id),
    from_config: settingsStore.getState().fromConfigFile.has(row.id),
    restart: row.restart === true,
    placeholder: row.placeholder ?? '',
    options: row.kind === 'select' ? row.options.map((o: any) => o.value) : [],
    ...(row.kind === 'number' ? { max: row.max, min: row.min, step: row.step } : {}),
    description: row.description ?? '',
  })
  const appRows = BUILTIN_SETTING_SECTIONS.flatMap((s) => sectionRows(s, state.projects))
  const value = (id: string): any => {
    const row = appRows.find((r) => r.id === id)!
    return readRow(row, { state, values: settingsStore.getState().values })
  }
  const settable = ALL_SETTING_ROWS.filter((r: any) => r.storage === 'settings')
  const steps = Array.from({ length: 60 }, () => {
    const row: any = pick(settable)
    const r = rand()
    if (r < 0.2) return { id: row.id, how: 'reset', delta: 0, text: '' }
    if (r < 0.45 && (row.kind === 'text' || row.kind === 'number')) {
      return {
        id: row.id,
        how: 'type',
        delta: 0,
        text: pick(['12', ' 4000 ', '-3', '1e4', 'abc', '', '  spaced out ', '999999999', '2.5']),
      }
    }
    return { id: row.id, how: 'press', delta: pick([-1, 0, 1]), text: '' }
  })
  const queries = ['', 'auto', 'GIT', 'commit model', 'statusBar.', 'zzz', ' bar ']
  const ask = {
    is_dark: value('appearance.mode') === 'dark',
    is_transparent: value('appearance.transparent'),
    theme: String(value('appearance.theme')).replace(' ›', ''),
    tab_bar: state.projectBar.visible,
    left_bar: state.bars.left.visible,
    left_width: state.bars.left.width,
    right_bar: state.bars.right.visible,
    right_width: state.bars.right.width,
    tree: state.gitPane.fileListMode === 'tree',
    join_folders: state.gitPane.treeCompaction,
    snippets: state.snippets.length,
    commands: Object.entries(state.customCommands),
    projects: state.projects.map((p: any) => [p.id, p.name, p.defaultBaseRef ?? '']),
    queries,
    steps,
  }
  const at = join(home, 'ask.json')
  writeFileSync(at, JSON.stringify(ask))
  const mineHome = join(home, 'blood')
  rmSync(mineHome, { force: true, recursive: true })
  cpSync(join(home, '.config'), join(mineHome, '.config'), { recursive: true })
  const run = Bun.spawnSync([probe, 'settings', at], {
    env: { HOME: mineHome, PATH: '/usr/bin:/bin', SHELL: '/bin/zsh' },
  })
  const mine = JSON.parse(run.stdout.toString())
  // Meant to differ: the section of plugins is gone, and what was a plugin there has rows here.
  const added = new Set([
    'captures.conversation',
    'captures.folder',
    'captures.offer',
    'git.logCount',
    'git.logLines',
    'git.logMerges',
    'panes.pictures',
    'statusBar.aiUsage.enabled',
  ])
  const extra: number[] = mine.found[0].flatMap((h: string, i: number) =>
    added.has(h.slice(h.indexOf(':') + 1)) ? [i] : []
  )
  const moved = (n: number): number => n - extra.filter((e) => e < n).length
  mine.found = mine.found.map((hits: string[]) =>
    hits
      .filter((h) => !added.has(h.slice(h.indexOf(':') + 1)))
      .map((h) => `${moved(Number.parseInt(h, 10))}${h.slice(h.indexOf(':'))}`)
  )
  for (const way of ['down', 'up']) {
    // A jump into the section of captures has no counterpart.
    mine[way] = mine[way]
      .filter((_: number, i: number) => !extra.includes(i))
      .map((n: number) => (extra.includes(n) ? NOWHERE : moved(n)))
  }
  mine.sections = mine.sections.filter((s: any) => s.id !== 'captures')
  for (const s of mine.sections) s.rows = s.rows.filter((r: any) => !added.has(r.id))
  mine.after = mine.after.map((rows: string[][]) => rows.filter((r) => !added.has(r[0] ?? '')))

  // ---- The rows. What names the config file or a path is told in this program's own words.
  const own = new Set([
    'about.version',
    'about.configDir',
    'about.configFile',
    'about.fromConfigFile',
  ])
  const blank = (r: any): any => {
    const {
      id,
      label,
      kind,
      value: v,
      touched,
      from_config,
      restart,
      placeholder,
      options,
      description,
    } = r
    const range = kind === 'Number' ? { max: r.max, min: r.min, step: r.step } : {}
    const out = {
      id,
      label,
      kind,
      value: v,
      touched,
      from_config,
      restart,
      placeholder,
      options,
      ...range,
      description,
    }
    if (own.has(id)) return { id, kind }
    if (id === 'experimental.spriteFolder') out.value = ''
    if (id === 'notifications.sound') out.description = ''
    return out
  }
  same(
    `seed ${seed} rows`,
    mine.sections.map((s: any) => ({ ...s, rows: s.rows.map(blank) })),
    BUILTIN_SETTING_SECTIONS.filter((s) => s.id !== 'plugins').map((s) => ({
      id: s.id,
      label: s.label,
      glyph: s.glyph,
      description: s.description ?? '',
      rows: sectionRows(s, state.projects).map((r) => blank(theirRow(r))),
    }))
  )
  for (const [i, q] of queries.entries()) {
    same(
      `seed ${seed} search "${q}"`,
      mine.found[i],
      filterSettingRows(state.projects, q).map((h) => `${h.rowIndex}:${h.row.id}`)
    )
  }
  const open = { ...state, focusMode: 'settings' }
  for (const [delta, jumps] of [
    [1, mine.down],
    [-1, mine.up],
  ] as const) {
    same(
      `seed ${seed} jumps ${delta}`,
      jumps,
      jumps.map((to: number, rowIndex: number) =>
        to === NOWHERE
          ? to
          : (
              appReducer(
                { ...open, settings: { rowIndex } },
                { delta, type: 'settings-jump-section' }
              ) as any
            ).settings.rowIndex
      )
    )
  }

  // ---- Changing them
  for (const [i, s] of steps.entries()) {
    const hits = filterSettingRows(state.projects, null)
    const rowIndex = hits.findIndex((h) => h.row.id === s.id)
    const runtime = { getState: () => ({ ...open, settings: { rowIndex } }) as any }
    if (s.how === 'reset') resetRow(hits[rowIndex]!.row)
    else if (s.how === 'type') commitSettingText(runtime, s.id, s.text)
    else changeSelectedSetting(runtime, s.delta === 0 ? undefined : (s.delta as 1 | -1))
    const values = settingsStore.getState()
    const ok = same(
      `seed ${seed} step ${i} ${JSON.stringify(s)} -> ${JSON.stringify(mine.acts[i])}`,
      mine.after[i],
      hits
        .filter((h: any) => h.row.storage === 'settings')
        .map((h) => [
          h.row.id,
          String(values.values[h.row.id]),
          String(values.touched.has(h.row.id)),
        ])
    )
    if (!ok) break
  }
  const settings = (path: string): any => JSON.parse(readFileSync(path, 'utf8')).settings
  same(
    `seed ${seed} aimux.json`,
    settings(configPath.replace(home, mineHome)),
    settings(configPath)
  )
}
console.log(`${checks} comparisons, ${wrong} different`)
process.exit(wrong === 0 ? 0 : 1)
