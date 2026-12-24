/* oxlint-disable typescript/no-explicit-any, eslint/no-await-in-loop, perfectionist/sort-objects, eslint/max-lines */
// Runs the same command lines through the TypeScript CLI and the Blood one, each in the same
// throwaway home built anew, and compares stdout, stderr and exit status.
//   bun blood/tools/compare-cli.ts BINARY [ts|blood] [WORD]
// With SHOW=1 in the environment every answer is printed. The second argument picks the daemon both talk to, `ts` unless told; WORD keeps the parts named so.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

const binary = process.argv[2] === undefined ? undefined : resolve(process.argv[2])
if (binary === undefined) throw new Error('usage: compare-cli.ts BINARY [ts|blood] [WORD]')
const daemonSide = process.argv[3] ?? 'ts'
const word = process.argv[4] ?? ''
const checkout = join(import.meta.dir, '..', '..')
const ts = [process.execPath, join(checkout, 'src', 'index.tsx')]

// The same place for both, so that paths compare as they are. Short: a socket lives in it.
const root = join(realpathSync('/tmp'), `axl-${process.pid}`)
const home = join(root, 'h')
const run = join(root, 'r')
const bin = join(root, 'bin')
const work = join(root, 'w')
const log = (line: string): boolean => process.stdout.write(`${line}\n`)

type Json = Record<string, any>
interface Said {
  argv: string
  code: number
  err: string
  json: Json
  out: string
}
interface More {
  cwd?: string
  env?: Json
  stdin?: string
}

const lines = (...all: string[]): string => `${all.join('\n')}\n`

// An assistant that draws, takes a line and does what its first word says. In plain sh.
const agent = lines(
  '#!/bin/sh',
  String.raw`printf '\033[2J\033[Hready\r\n'`,
  'while read -r a; do',
  '  case "$a" in',
  String.raw`    *work*) printf '\033[2J\033[H✱ Thinking… (esc to interrupt)\r\n'; sleep 0.7; printf '\033[2J\033[H● Done.\r\n❯ \r\n';;`,
  String.raw`    *ask*) printf '\033[2J\033[H✱ Thinking… (esc to interrupt)\r\n'; sleep 0.5; printf '\033[2J\033[HDo you want to edit foo.ts?\r\n❯ 1. Yes\r\n  2. No\r\n';;`,
  '    *leave*) exit 3;;',
  String.raw`    *) printf 'got %s\r\n' "$a";;`,
  '  esac',
  'done'
)

function build(): void {
  rmSync(root, { force: true, recursive: true })
  for (const dir of [root, home, run, bin, work]) mkdirSync(dir)
  mkdirSync(join(root, 'share', 'aimux'), { recursive: true })
  symlinkSync(join(checkout, 'skills'), join(root, 'share', 'aimux', 'skills'))
  for (const name of ['claude', 'codex']) writeFileSync(join(bin, name), agent, { mode: 0o755 })
  writeFileSync(join(home, '.gitconfig'), '[user]\n\tname = a\n\temail = a@example.com\n')
}

const env = {
  AIMUX_NO_COMPLETION_INSTALL: '1',
  AIMUX_PROFILE: 'cmp',
  AIMUX_TM_IDLE_EXIT_MS: '1500',
  GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
  GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
  GIT_CONFIG_NOSYSTEM: '1',
  HOME: home,
  PATH: `${bin}:${join(process.execPath, '..')}:/usr/bin:/bin:/usr/sbin`,
  SHELL: '/bin/sh',
  TERM: 'xterm-256color',
  XDG_RUNTIME_DIR: run,
}

const configDir = join(home, '.config', 'aimux', 'cmp')
function put(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, text)
}
const catalogue = (projects: Json[]): void =>
  put(join(configDir, 'aimux-projects.json'), JSON.stringify({ projects, version: 2 }))

/** What help no longer lists: the commands for plugins written in JavaScript. */
const dropped = /^ +aimux plugin (new|search|services|restart-service|reload|doctor) .*\n/gm

/** What is only said of plugins written in JavaScript, and the ones aimux has built in now. */
const gone = new Set([
  'daemon',
  'error',
  'errors',
  'halves',
  'missing',
  'running',
  'state',
  'unsupported',
])
function onlyPrograms(value: any, key = ''): any {
  if (Array.isArray(value)) {
    return value
      .filter((v) => v?.source !== 'builtin' && v?.host !== 'daemon')
      .map((v) => onlyPrograms(v))
  }
  if (typeof value !== 'object' || value === null || key === 'paths') return value
  const kept = Object.entries(value).filter(([k]) => !gone.has(k) || 'kind' in value)
  // Our catalogs keep what they do not know and their own order.
  return Object.fromEntries(
    kept.toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, onlyPrograms(v, k)])
  )
}
/** One side of the comparison: its command, and all it said. */
class Side {
  readonly said: Said[] = []
  private readonly ids: string[] = []
  private readonly colors: string[] = []
  constructor(
    readonly name: string,
    private readonly command: string[]
  ) {}

  /** What differs from one run to the next gets a name by order of appearance. */
  private tidy(text: string): string {
    return (
      text
        .replaceAll(dropped, '')
        .replaceAll(/^(OK|WARN) +(bun|settings) - .*\n/gm, '')
        .replaceAll(/^aimux \d+\.\d+\.\d+$/gm, 'aimux VERSION')
        .replaceAll(/"version": "[^"]+"/g, '"version": ""')
        .replaceAll(/^(aimux\.[a-z-]+)(\t.*)?\n/gm, '')
        .replaceAll(/^complete -c aimux -l dir .*\n/gm, '')
        .replaceAll(/(JSON Parse error: .*|not valid JSON)$/gm, 'NOT JSON')
        .replaceAll(' and watch it', '')
        // Ours does not hand the candidates to `compgen -W`, which would expand them.
        .replaceAll(/^ {2}COMPREPLY=\(\$\(compgen .*\n/gm, '')
        .replaceAll(/^ {2}# Not `compgen -W`[^]*?\n {2}return 0\n/gm, '')
        .replaceAll(/\.staging-\d+/g, '.staging')
        .replaceAll(
          /declare (entries\.ui|commands\[\], panes).*? or [a-z]+\[\]/g,
          'declare something'
        )
        .replaceAll(/^aimux: {3}(halves|runs): .*\n/gm, '')
        .replaceAll('aimux.config.ts', 'aimux.toml')
        .replaceAll(/\b(tab|workspace|project|session)-\d{10,}-[\da-z]+/g, (id) => {
          if (!this.ids.includes(id)) this.ids.push(id)
          return `ID${this.ids.indexOf(id)}`
        })
        .replaceAll(/(?<=worktrees\/[^/"]+\/)[a-z]+(?:-\d+)?/g, (color) => {
          if (!this.colors.includes(color)) this.colors.push(color)
          return `COLOR${this.colors.indexOf(color)}`
        })
        .replaceAll(/"(ms|durationMs|ts)":\d+/g, '"$1":0')
        .replaceAll(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'WHEN')
        .replaceAll(/\b(claude|codex|terminal)-[\da-z]{6}\b/g, '$1-RANDOM')
        .replaceAll(/"(cliVersion|appVersion|processVersion)":"[^"]*"/g, '"$1":""')
        .replaceAll(join(checkout, 'skills'), join(root, 'share', 'aimux', 'skills'))
        .replaceAll(/\(pid \d+\)/g, '(pid N)')
    )
  }

  async cli(argv: string[], more: More = {}): Promise<Said> {
    const child = Bun.spawn([...this.command, ...argv], {
      cwd: more.cwd ?? work,
      env: { ...env, ...more.env },
      stderr: 'pipe',
      stdin: more.stdin === undefined ? 'ignore' : Buffer.from(more.stdin),
      stdout: 'pipe',
    })
    let late = false
    const timer = setTimeout(() => {
      late = true
      child.kill()
    }, 25_000)
    const [told, err] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ])
    const code = await child.exited
    clearTimeout(timer)
    let out = told
    let json: Json = {}
    try {
      json = JSON.parse(out) as Json
    } catch {
      json = {}
    }
    if (argv[0] === 'plugin' && Object.keys(json).length > 0)
      out = `${JSON.stringify(onlyPrograms(json))}\n`
    const said = {
      argv: this.tidy(argv.join(' ')),
      code: late ? -1 : code,
      err: this.tidy(err),
      json,
      out: this.tidy(out),
    }
    this.said.push(said)
    return said
  }

  /** Something other than a command's words to compare: a file, a listing. */
  note(what: string, text: string): void {
    this.said.push({ argv: what, code: 0, err: '', json: {}, out: this.tidy(text) })
  }
}

function sh(cwd: string, script: string): void {
  const r = Bun.spawnSync(['sh', '-ec', script], { cwd, env })
  if (r.exitCode !== 0) throw new Error(`${script}\n${r.stderr.toString()}`)
}

function repo(name: string): string {
  const dir = join(work, name)
  mkdirSync(dir, { recursive: true })
  sh(
    dir,
    'git init -q -b main; echo one >a.txt; echo S=1 >.env; echo .env >.gitignore; git add a.txt .gitignore; git commit -qm one; git branch side'
  )
  return dir
}

const project = (id: string, path: string, more: Json = {}): Json => ({
  activeWorkspaceId: `${id}-main`,
  createdAt: '2026-01-01T00:00:00.000Z',
  id,
  lastOpenedAt: '2026-01-02T00:00:00.000Z',
  name: id,
  projectPath: path,
  updatedAt: '2026-01-01T00:00:00.000Z',
  workspaces: [
    {
      branch: 'main',
      createdAt: '2026-01-01T00:00:00.000Z',
      createdByAimux: false,
      id: `${id}-main`,
      name: 'main',
      path,
      repoRoot: path,
      source: 'primary',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ],
  ...more,
})

const parts: Record<string, (s: Side) => Promise<void>> = {
  async errors(s) {
    for (const argv of [
      ['tab', 'nope'],
      ['tab', 'list', '--bogus'],
      ['tab', 'list', '--bogus=1'],
      ['tab', 'list', '--json=1'],
      ['tab', 'list', '--project'],
      ['tab', 'send'],
      ['tab', 'snapshot', 't', '--tail', 'x'],
      ['tab', 'snapshot', 't', '--tail=0x10', '--format=xml'],
      ['tab', 'snapshot', 't', '--tail=', '--format', 'xml'],
      ['tab', 'create'],
      ['tab', 'create', '--assistant', 'claude', '--workspace', 'a', '--worktree', 'b'],
      ['tab', 'create', '--assistant', 'claude', '--worktree', 'a', '--workspace', 'b'],
      ['tab', 'create', '--assistant', 'claude', '--command', 'x', '--model', 'm'],
      ['tab', 'create', '--assistant', 'claude', '--new-workspace', '--workspace', 'm'],
      ['tab', 'create', '--assistant', 'claude', '--new-worktree=w', '--cwd', 'm'],
      ['tab', 'create', '--assistant', 'claude', '--base', 'm'],
      ['tab', 'create', '--assistant', 'nobody'],
      ['tab', 'create', '--assistant', 'kimi', '--effort', 'high'],
      ['tab', 'create', '--assistant', 'terminal', '--model', 'x'],
      ['tab', 'wait', 't'],
      ['tab', 'wait', 't', '--status', 'busy'],
      ['tab', 'send', 't', 'x', '--await-submit'],
      ['tab', 'send', 't', '--prompt-file', 'f', '--stdin'],
      ['tab', 'send', 't', '--prompt-file', 'f', '--keys'],
      ['tab', 'send', 't', 'x', '--prompt-file', 'f'],
      ['tab', 'send', 't', '--prompt-file', '/nowhere/f'],
      ['tab', 'send', 't', '--keys'],
      ['tab', 'send', 't', '<C-Up', '--keys'],
      ['tab', 'send', 't', '<Hyper-x>', '--keys'],
      ['tab', 'run', 't'],
      ['tab', 'run', 't', 'x', '--stdin'],
      ['project', 'create'],
      ['project', 'create', 'x', '--wait'],
      ['project', 'close'],
      ['project', 'show'],
      ['project', 'show', '--project', 'x'],
      ['project', 'switch', 'x'],
      ['workspace', 'create'],
      ['workspace', 'remove'],
      ['worker', 'run', 'x'],
      ['worker', 'run', 'x', '--name', '.x'],
      ['worker', 'run', 'x', '--name', 'x'],
      [
        'worker',
        'run',
        'x',
        '--name',
        'x',
        '--assistant',
        'claude',
        '--workspace',
        'a',
        '--no-workspace',
      ],
      ['worker', 'run', '--name', 'x', '--assistant', 'claude'],
      ['worker', 'await'],
      ['skill', 'path'],
      ['skill', 'path', 'x'],
      ['keymap', 'resolve'],
      ['action', 'run'],
    ]) {
      await s.cli(argv)
    }
  },

  async help(s) {
    for (const group of [
      'tab',
      'project',
      'workspace',
      'worker',
      'skill',
      'profile',
      'ui',
      'keymap',
    ]) {
      await s.cli([group])
      await s.cli([group, '--help'])
    }
    for (const argv of [
      ['tab', 'list', '-h'],
      ['tab', 'create', '--help'],
      ['tab', 'send', 'a', '--nope', '--help'],
      ['project', 'create', '--help'],
      ['worker', 'run', '--help'],
      ['events', 'follow', '--help'],
      ['keymap', 'resolve', '--help'],
    ]) {
      await s.cli(argv)
    }
  },

  async offline(s) {
    await s.cli(['project', 'list'])
    await s.cli(['profile', 'list'])
    await s.cli(['skill', 'list'])
    await s.cli(['skill', 'path', 'aimux-orchestrator'])
    const a = repo('alpha')
    catalogue([
      project('p1', a, { name: 'Alpha' }),
      project('p2', join(work, 'beta'), { lastOpenedAt: '2026-02-02T00:00:00.000Z', name: 'Beta' }),
      project('p3', join(work, 'c'), { name: 'beta' }),
      {
        createdAt: 'x',
        id: 'p4',
        lastOpenedAt: 'x',
        name: 'Old é',
        projectPath: a,
        updatedAt: 'x',
      },
      { createdAt: 'x', id: 'p5', lastOpenedAt: 'x', name: 'Bare', updatedAt: 'x' },
    ])
    for (const p of [
      'p1',
      'Alpha',
      'alpha',
      'ALPHA',
      'beta',
      'Beta',
      'BETA',
      'p4',
      'p5',
      'zzz',
      '',
    ]) {
      await s.cli(['project', 'show', '--project', p])
    }
    await s.cli(['project', 'show'])
    await s.cli(['project', 'show', '--workspace=p1'])
    await s.cli(['project', 'show'], { env: { AIMUX_PROJECT: 'p1' } })
    await s.cli(['project', 'show'], { env: { AIMUX_WORKSPACE: 'p5' } })
    await s.cli(['project', 'list', '--json'])
    await s.cli(['project', 'list', '--profile', 'other'])
    await s.cli(['project', 'list'], { env: { AIMUX_PROFILE: '' } })
    mkdirSync(join(home, '.config', 'aimux', 'zed'))
    mkdirSync(join(home, '.config', 'aimux', 'default'), { recursive: true })
    await s.cli(['profile', 'list'])
    await s.cli(['profile', 'list', '--running'])
    // Live ones, by a pid that is there
    for (const p of ['one', 'two']) put(join(run, `aimux-${p}`, 'daemon.pid'), String(process.pid))
    put(join(run, 'aimux-dead', 'daemon.pid'), '99999999')
    await s.cli(['profile', 'list'])
    await s.cli(['project', 'list'], { env: { AIMUX_PROFILE: '' } })
    await s.cli(['profile', 'list'], { env: { AIMUX_PROFILE: '' } })
    rmSync(join(run, 'aimux-two'), { recursive: true })
    await s.cli(['profile', 'list'], { env: { AIMUX_PROFILE: '' } })
    put(join(configDir, 'aimux-projects.json'), '{"projects": [')
    await s.cli(['project', 'list'])
    s.note(
      'files',
      readdirSync(configDir)
        .toSorted()
        .join(' ')
        .replaceAll(/\d{6,}/g, 'N')
    )
  },

  async live(s) {
    const a = repo('alpha')
    const b = repo('beta')
    catalogue([project('p1', a, { name: 'Alpha' }), project('p2', b, { name: 'Beta' })])
    await withDaemon(s, async () => {
      const at = ['--project', 'p1']
      await s.cli(['tab', 'list', ...at])
      await s.cli(['worker', 'doctor', ...at])
      await s.cli(['ui', 'state'])
      await s.cli(['keymap', 'resolve', '<leader>a'])
      await s.cli(['action', 'list'])
      await s.cli(['action', 'run', 'x'])
      const made = await s.cli(['tab', 'create', '--assistant', 'claude', ...at])
      const tab = String(made.json.tabId)
      await Bun.sleep(600)
      await s.cli(['tab', 'list', ...at])
      await s.cli(['tab', 'list', '--verbose', ...at])
      await s.cli(['tab', 'send', tab, 'hi there', '--enter', ...at])
      await s.cli(['tab', 'send', tab, 'two\nlines é', ...at])
      await s.cli(['tab', 'send', tab, '<CR>', '--keys', ...at])
      await s.cli(['tab', 'send', tab, '--stdin', '--enter', ...at], { stdin: 'from stdin' })
      await Bun.sleep(300)
      await s.cli(['tab', 'snapshot', tab, ...at])
      await s.cli(['tab', 'snapshot', tab, '--tail', '2', ...at])
      await s.cli(['tab', 'snapshot', tab, '--format', 'text', '--no-trim', ...at])
      await s.cli(['tab', 'snapshot', 'nope', ...at])
      await s.cli(['tab', 'wait', tab, '--status', 'working', '--timeout', '300', ...at])
      await s.cli(['tab', 'tail', tab, '--timeout', '300', ...at])
      await s.cli(['tab', 'run', tab, 'work please', ...at])
      await s.cli(['tab', 'await', tab, '--timeout', '400', ...at])
      await s.cli(['tab', 'send', tab, 'work', '--enter', '--await-submit', ...at])
      await s.cli(['tab', 'await', tab, ...at])
      await s.cli(['tab', 'run', tab, 'ask me', ...at])
      await s.cli(['tab', 'await', tab, ...at])
      await s.cli(['tab', 'run', 'nope', 'x', ...at])
      await s.cli(['tab', 'send', 'nope', 'x', ...at])
      await s.cli(['tab', 'focus', tab, ...at])
      await s.cli(['tab', 'close', tab, ...at])
      await s.cli(['tab', 'close', 'nope', ...at])
      await s.cli(['tab', 'list', ...at])
      const other = await s.cli([
        'tab',
        'create',
        '--assistant',
        'terminal',
        '--title',
        'T',
        '--cwd',
        'beta',
        '--command',
        "sh -c 'echo out; exit 4'",
        ...at,
      ])
      await Bun.sleep(500)
      await s.cli(['tab', 'snapshot', String(other.json.tabId), ...at])
      await s.cli([
        'tab',
        'create',
        '--assistant',
        'codex',
        '--model',
        'm',
        '--effort',
        'high',
        ...at,
      ])
      await s.cli(['events', 'follow', '--timeout', '300', ...at])
      const follow = s.cli(['events', 'follow', '--filter', 'tab:*', '--count', '1', ...at])
      await Bun.sleep(900)
      Bun.spawnSync([...ts, 'tab', 'create', '--assistant', 'claude', '--title', 'seen', ...at], {
        cwd: work,
        env,
      })
      await follow
    })
  },

  async projects(s) {
    const a = repo('alpha')
    catalogue([project('p1', a, { name: 'Alpha' })])
    await withDaemon(s, async () => {
      await s.cli(['project', 'create', 'New'])
      await s.cli(['project', 'create', 'Placed', '--project', 'beta'])
      await s.cli([
        'project',
        'create',
        'Waited',
        '--project',
        join(work, 'beta'),
        '--switch',
        '--wait',
        '--timeout',
        '800',
      ])
      await s.cli(['project', 'list'])
      await s.cli(['project', 'switch', 'Alpha'])
      await s.cli(['project', 'switch', 'New', '--wait', '--timeout', '800'])
      await s.cli(['project', 'show'])
      await s.cli(['project', 'close', 'New'])
      await s.cli(['project', 'close', 'Nobody'])
      await s.cli(['project', 'list'])
    })
  },

  async plugins(s) {
    const dir = join(work, 'plug')
    catalogue([project('p1', work)])
    const manifest = {
      apiVersion: 1,
      build: [['sh', '-c', 'echo built >built']],
      commands: [
        {
          command: ['sh', '-c', 'echo "$AIMUX_PLUGIN_ID $@"; echo oops >&2; exit 0', 'x'],
          id: 'hi',
          title: 'Hi',
        },
        { command: ['sh', '-c', 'echo no >&2; exit 5'], contexts: ['tab'], id: 'bad' },
      ],
      config: {
        count: { default: 3, label: 'Count', type: 'number' },
        loud: { description: 'Louder', type: 'boolean' },
        token: { required: true, secret: true, type: 'string' },
      },
      contributes: {
        keymaps: [
          { action: 'hi', key: '<leader>h', mode: 'navigation' },
          { action: 'hi', description: 'again', id: 'two', key: 'x', mode: 'navigation' },
        ],
      },
      id: 'acme.plug',
      name: 'Plug',
      version: '1.2.0',
    }
    const write = (more: Json = {}): void =>
      put(join(dir, 'aimux-plugin.json'), JSON.stringify({ ...manifest, ...more }))
    const c = async (...argv: string[]): Promise<Said> => s.cli(['plugin', ...argv])
    await withDaemon(s, async () => {
      await c('list')
      await c('link', 'nowhere')
      mkdirSync(dir)
      await c('link', 'plug')
      for (const bad of [
        { id: 'Acme.x' },
        { id: 'acme' },
        { id: 3, version: '' },
        { apiVersion: 2 },
        { apiVersion: 'x' },
        { apiVersion: 1.5, minAimuxVersion: 4 },
        { commands: {} },
        {
          commands: [
            3,
            { id: 'x' },
            { command: ['a'], id: '' },
            { command: [], id: 'c' },
            { command: ['a', 1], id: 'd' },
          ],
        },
        { build: 'x' },
        { build: [['a'], [], 'b'] },
        { config: [] },
        { config: { a: 1, b: { type: 'x' }, c: { default: '1', type: 'number' } } },
        { contributes: 1 },
        { contributes: { keymaps: 1 } },
        {
          contributes: {
            keymaps: [
              1,
              { mode: 'a' },
              { action: 'a', id: 3, key: 'k', mode: 'm' },
              { action: 'a', key: 'k', mode: 'm' },
            ],
          },
        },
        { panes: [{ command: ['x'], cwd: 3, id: 'p' }] },
        { services: [{ command: ['x'], id: 's', restart: 'x' }] },
        { entries: { ui: '/x' } },
        { entries: { daemon: '../x', other: 1, ui: '' } },
        { entries: 'x' },
        { build: [['sh', '-c', 'echo sad >&2; exit 3']] },
      ]) {
        write(bad)
        await c('link', 'plug')
      }
      write()
      await c('link', 'plug', '--no-build')
      s.note('unbuilt', String(existsSync(join(dir, 'built'))))
      await c('link', dir)
      s.note('built', String(existsSync(join(dir, 'built'))))
      await c('list')
      await c('show', 'acme.plug')
      await c('show', 'acme.none')
      await c('config', 'acme.plug')
      await c('set', 'acme.plug', 'count', '4')
      await c('set', 'acme.plug', 'count', 'four')
      await c('set', 'acme.plug', 'count', '')
      await c('set', 'acme.plug', 'loud', 'yes')
      await c('set', 'acme.plug', 'loud', 'true')
      await c('set', 'acme.plug', 'loud')
      await c('set', 'acme.plug', 'nope', '1')
      await s.cli(['plugin', 'set', 'acme.plug', 'token', '--value-stdin'], { stdin: 'hush\n' })
      await c('config', 'acme.plug')
      await c('list')
      await c('unset', 'acme.plug', 'count')
      await c('unset', 'acme.plug', 'token')
      await c('keymaps', 'acme.plug')
      await c('bind', 'acme.plug', 'hi', '<leader>j')
      await c('bind', 'acme.plug', 'hi')
      await c('bind', 'acme.plug', 'zz', 'x')
      await c('unbind', 'acme.plug', 'two')
      await c('keymaps', 'acme.plug')
      s.note(
        'registry',
        JSON.stringify(
          onlyPrograms(JSON.parse(readFileSync(join(configDir, 'aimux-plugins.json'), 'utf8')))
        )
      )
      await c('bind', 'acme.plug', 'hi', '--reset')
      await c('commands')
      await c('exec', 'acme.plug', 'hi', 'one', '--', '--two words')
      await c('exec', 'acme.plug', 'bad')
      await c('exec', 'acme.plug', 'nope')
      await c('exec', 'acme.none', 'x')
      await c('disable', 'acme.plug')
      await c('list')
      await c('commands')
      await c('enable', 'acme.plug')
      await c('enable', 'acme.none')
      const line = (level: string, n: number): string =>
        JSON.stringify({ at: 'x', host: 'ui', level, message: `m${n}` })
      put(
        join(configDir, 'plugins-state', 'acme.plug', 'plugin.log'),
        lines(line('info', 1), 'broken', line('error', 2), line('info', 3))
      )
      await c('log', 'acme.plug')
      await c('log', 'acme.plug', '--lines', '2')
      await c('log', 'acme.plug', '--level', 'info')
      await c('uninstall', 'acme.plug')
      await c('update', 'acme.plug')
      await c('update')
      const pinned = {
        config: { count: 9, wild: 1 },
        enabled: true,
        id: 'acme.plug',
        keymaps: { hi: null, two: 'y' },
      }
      put(
        join(configDir, 'aimux.config.ts'),
        `export default ${JSON.stringify({ plugins: [pinned, { id: 'acme.ghost' }] })}`
      )
      put(
        join(configDir, 'aimux.toml'),
        lines(
          '[[plugins]]',
          'id = "acme.plug"',
          'enabled = true',
          'config = { count = 9, wild = 1 }',
          'keymaps = { hi = false, two = "y" }',
          '[[plugins]]',
          'id = "acme.ghost"'
        )
      )
      await c('show', 'acme.plug')
      await c('set', 'acme.plug', 'count', '5')
      await c('bind', 'acme.plug', 'two', 'z')
      await c('disable', 'acme.plug')
      await c('unlink', 'acme.none')
      await c('unlink', 'acme.plug')
      s.note(
        'registry',
        JSON.stringify(
          onlyPrograms(JSON.parse(readFileSync(join(configDir, 'aimux-plugins.json'), 'utf8')))
        )
      )

      // From "GitHub": git is told to look here instead.
      const upstream = join(work, 'gh', 'acme', 'tools.git')
      const release = (version: string, more: Json = {}): void => {
        put(
          join(upstream, 'sub', 'aimux-plugin.json'),
          JSON.stringify({ ...manifest, version, ...more })
        )
        sh(upstream, 'git add -A; git commit -qm x')
      }
      mkdirSync(upstream, { recursive: true })
      sh(upstream, 'git init -q')
      sh(
        home,
        `git config --global url."file://${join(work, 'gh')}/".insteadOf https://github.com/`
      )
      release('1.2.0')
      await c('install', 'tools')
      await c('install', 'acme/none')
      await c('install', 'acme/tools')
      await c('install', 'acme/tools/sub', '--dry-run')
      await c('install', 'acme/tools/sub')
      await c('install', 'acme/tools/sub', '--yes')
      await c('update')
      release('1.10.0')
      await c('update', 'acme.plug')
      await c('update', 'acme.plug', '--yes')
      release('1.11.0', { id: 'acme.other' })
      await c('update', '--yes')
      release('1.12.0', { version: '' })
      await c('update', '--force', '--yes')
      await c('list')
      s.note('placed', readdirSync(join(configDir, 'plugins')).join(' '))
      await c('unlink', 'acme.plug')
      await c('uninstall', 'acme.plug', '--purge')
      s.note('removed', readdirSync(join(configDir, 'plugins')).join(' '))
    })
  },

  async completion(s) {
    const a = repo('alpha')
    catalogue([
      project('p1', a, { name: 'Alpha' }),
      project('p2', a, { name: 'Twin' }),
      project('p3', a, { name: 'Twin' }),
    ])
    put(
      join(work, 'plug', 'aimux-plugin.json'),
      JSON.stringify({
        apiVersion: 1,
        commands: [{ command: ['x'], id: 'x' }],
        config: { count: { label: 'Count', type: 'number' }, loud: { type: 'boolean' } },
        contributes: { keymaps: [{ action: 'x', key: 'x', mode: 'navigation' }] },
        id: 'acme.plug',
        version: '1',
      })
    )
    put(
      join(configDir, 'aimux-plugins.json'),
      JSON.stringify({
        overrides: { 'acme.ghost': { enabled: false } },
        plugins: [{ enabled: true, id: 'acme.plug', path: join(work, 'plug'), source: 'link' }],
        version: 1,
      })
    )
    for (const line of [
      '',
      'aimux',
      'aimux ',
      'aimux t',
      'aimux re',
      'aimux -',
      'aimux --v',
      'aimux zz',
      'aimux tab ',
      'aimux tab s',
      'aimux nope ',
      'aimux completion ',
      'aimux completion b',
      'aimux completion install ',
      'aimux tab nope ',
      'aimux tab send ',
      'aimux tab send t ',
      'aimux tab send --',
      'aimux tab send --enter --',
      'aimux tab send --prompt-file ',
      'aimux tab send --prompt-file=',
      'aimux tab send --enter=',
      'aimux tab send --nope=',
      'aimux tab send -- --',
      'aimux tab snapshot t --format ',
      'aimux tab snapshot t --format=j',
      'aimux tab create --assistant ',
      'aimux tab create --assistant c',
      'aimux tab create --assistant=c',
      'aimux tab create --project ',
      'aimux tab create --project A',
      'aimux tab wait t --status ',
      'aimux project switch ',
      'aimux project show --project T',
      'aimux project create x --project ',
      'aimux worker run --',
      'aimux worker prompt ',
      'aimux plugin show acme',
      'aimux plugin set acme.plug ',
      'aimux plugin set acme.plug l',
      'aimux plugin bind acme.plug ',
      'aimux plugin set acme.nope ',
      'aimux skill path ',
      'aimux plugin link ',
      'aimux tab tail t --timeout ',
    ]) {
      const words = line.split(' ')
      await s.cli(['__complete', '--cword', String(words.length - 1), '--', ...words])
      await s.cli([
        '__complete',
        '--no-descriptions',
        '--cword',
        String(words.length - 1),
        '--',
        ...words,
      ])
    }
    await s.cli(['__complete'])
    await s.cli(['__complete', '--cword', 'x', '--', 'aimux'])
    for (const argv of [
      [],
      ['--help'],
      ['bash'],
      ['zsh'],
      ['fish'],
      ['bash', '--command', 'bun x'],
      ['fish', '--command=y'],
      ['nope'],
      ['install'],
      ['install', '--shell', 'tcsh'],
      ['install', '--shell', 'bash'],
      ['install', '--shell=fish', '--command', 'q'],
    ]) {
      await s.cli(['completion', ...argv])
    }
    const site = join(home, 'zfuncs')
    mkdirSync(site)
    await s.cli(['completion', 'install'], { env: { SHELL: '/bin/zsh' } })
    await s.cli(['completion', 'install'], {
      env: { FPATH: `/usr/share/zsh:${site}`, SHELL: '/bin/zsh' },
    })
    for (const f of [
      'zfuncs/_aimux',
      '.local/share/zsh/site-functions/_aimux',
      '.local/share/bash-completion/completions/aimux',
      '.config/fish/completions/aimux.fish',
      '.config/aimux/completion-install.json',
    ])
      s.note(f, readFileSync(join(home, f), 'utf8'))
  },

  async doctor(s) {
    await s.cli(['version'])
    await s.cli(['doctor'])
    await s.cli(['--doctor'], { env: { SHELL: '/bin/zsh' } })
    await s.cli(['completion', 'install', '--shell', 'zsh'])
    await s.cli(['doctor'], { env: { SHELL: '/bin/zsh' } })
    put(
      join(configDir, 'aimux.json'),
      JSON.stringify({
        customCommands: { claude: 'nowhere --x "a b"', codex: 'codex --y', grok: '' },
        version: 2,
      })
    )
    await s.cli(['doctor'])
    put(join(configDir, 'aimux.json'), '{"customCommands": 3')
    await s.cli(['doctor'])
  },

  async restart(s) {
    await s.cli(['restart-daemon'])
    await s.cli(['project', 'create', 'New'])
    await s.cli(['restart-daemon'])
    await s.cli(['project', 'list'])
    await s.cli(['restart-terminal-manager'])
    await stopAll()
  },

  async workers(s) {
    const a = repo('alpha')
    const b = repo('beta')
    catalogue([
      project('p1', a, { lastOpenedAt: '2026-03-02T00:00:00.000Z', name: 'Alpha' }),
      project('p2', b, { name: 'Beta' }),
    ])
    await withDaemon(s, async () => {
      const at = ['--project', 'p1']
      await s.cli(['worker', 'list'])
      await s.cli(['worker', 'run', 'work now', '--name', 'w1', '--assistant', 'claude', ...at])
      await s.cli(['worker', 'run', 'work', '--name', 'w1', '--assistant', 'claude', ...at])
      await s.cli(['worker', 'list', ...at])
      await s.cli(['worker', 'list', 'w1', ...at])
      await s.cli(['worker', 'list', '--all-projects'])
      await s.cli(['worker', 'prompt', 'w1', 'ask', ...at])
      await s.cli(['worker', 'await', 'w1', ...at])
      await s.cli(['worker', 'prompt', 'w1', 'work', '--detach', '--replace', ...at])
      await s.cli(['worker', 'await', 'w1', ...at])
      await s.cli(['worker', 'prompt', 'w1', 'quiet', '--detach', '--uptake-timeout', '200', ...at])
      await s.cli(['worker', 'submit', 'w1', '--uptake-timeout', '200', ...at])
      await s.cli(['worker', 'prompt', 'w1', 'quiet', '--timeout', '300', ...at])
      await s.cli(['worker', 'prompt', 'nobody', 'x', ...at])
      await s.cli(['worker', 'list', 'w1', '--project', 'p2'])
      await s.cli([
        'worker',
        'run',
        'work',
        '--name',
        'w2',
        '--assistant',
        'codex',
        '--no-workspace',
        '--project',
        'Beta',
      ])
      await s.cli(['worker', 'list', 'w2'])
      await s.cli(['worker', 'stop', 'w2', '--cleanup-workspace'])
      await s.cli(['worker', 'stop', 'w2'])
      const shown = await s.cli(['workspace', 'list', ...at])
      const path = String(shown.json.workspaces?.[1]?.path)
      s.note(
        'seeded',
        existsSync(join(path, '.env')) ? readFileSync(join(path, '.env'), 'utf8') : 'none'
      )
      writeFileSync(join(path, 'dirt'), 'x')
      await s.cli(['worker', 'stop', 'w1', '--cleanup-workspace', ...at])
      await s.cli(['worker', 'stop', 'w1', '--cleanup-workspace', '--force', ...at])
      s.note('gone', String(existsSync(path)))
      await s.cli(['worker', 'prompt', 'w1', 'x', ...at])
      await s.cli([
        'worker',
        'run',
        'leave',
        '--name',
        'w3',
        '--assistant',
        'claude',
        '--base',
        'side',
        '--branch',
        'b3',
        ...at,
      ])
      await s.cli([
        'worker',
        'run',
        'x',
        '--name',
        'w4',
        '--assistant',
        'claude',
        '--base',
        'nope',
        ...at,
      ])
      await s.cli([
        'worker',
        'run',
        'x',
        '--name',
        'w5',
        '--assistant',
        'claude',
        '--workspace',
        'nope',
        ...at,
      ])
      await s.cli(['workspace', 'list', ...at])
    })
  },

  async workspaces(s) {
    const a = repo('alpha')
    catalogue([
      project('p1', a, { name: 'Alpha' }),
      { createdAt: 'x', id: 'p5', lastOpenedAt: 'x', name: 'Bare', updatedAt: 'x' },
    ])
    await s.cli(['workspace', 'list', '--project', 'p1'], { env: { AIMUX_PROFILE: 'cmp' } })
    await stopAll()
    await withDaemon(s, async () => {
      const at = ['--project', 'p1']
      const one = await s.cli(['workspace', 'create', '--name', 'one', ...at])
      await s.cli(['workspace', 'create', '--name', 'one', ...at])
      await s.cli(['workspace', 'create', '--name', 'x', '--branch', 'side', ...at])
      await s.cli([
        'workspace',
        'create',
        '--name',
        'two',
        '--branch',
        'b2',
        '--base',
        'side',
        ...at,
      ])
      await s.cli(['workspace', 'create', '--name', 'z', '--base', 'nope', ...at])
      await s.cli(['workspace', 'create', '--name', 'z', '--project', 'p5'])
      await s.cli([
        'tab',
        'create',
        '--assistant',
        'claude',
        '--workspace',
        String(one.json.id),
        ...at,
      ])
      await s.cli(['tab', 'create', '--assistant', 'claude', '--workspace', 'nope', ...at])
      const fresh = await s.cli([
        'tab',
        'create',
        '--assistant',
        'claude',
        '--new-workspace',
        ...at,
      ])
      await s.cli([
        'tab',
        'create',
        '--assistant',
        'codex',
        '--new-workspace=named',
        '--base',
        'side',
        ...at,
      ])
      await s.cli(['workspace', 'list', ...at])
      await s.cli(['workspace', 'remove', String(one.json.id), ...at])
      await s.cli(['workspace', 'remove', String(one.json.id), '--force', ...at])
      await s.cli(['workspace', 'remove', String(fresh.json.path), '--force', ...at])
      await s.cli(['workspace', 'remove', 'p1-main', ...at])
      await s.cli(['workspace', 'remove', 'nope', ...at])
      await s.cli(['workspace', 'list', ...at])
      s.note(
        'branches',
        Bun.spawnSync(['git', 'branch', '--list'], { cwd: a, env }).stdout.toString()
      )
    })
  },
}

/** What listens on the runtime sockets, stopped by its pid. */
async function stopAll(): Promise<void> {
  for (const name of ['daemon.sock', 'terminal-manager.sock']) {
    for (const dir of existsSync(run) ? readdirSync(run) : []) {
      const path = join(run, dir, name)
      if (!existsSync(path) || !statSync(path).isSocket()) continue
      const pids = Bun.spawnSync(['/usr/sbin/lsof', '-t', path]).stdout.toString().split('\n')
      for (const pid of pids.filter((p) => p !== '' && Number(p) !== process.pid)) {
        try {
          process.kill(Number(pid), 'SIGTERM')
        } catch {
          continue
        }
      }
    }
    await Bun.sleep(400)
  }
}

async function withDaemon(s: Side, body: () => Promise<void>): Promise<void> {
  const command = daemonSide === 'ts' ? ts : [join(root, 'bin', 'aimux')]
  const child = Bun.spawn([...command, 'daemon'], {
    cwd: work,
    env,
    stderr: 'ignore',
    stdout: 'ignore',
  })
  const end = Date.now() + 10_000
  while (!existsSync(join(run, 'aimux-cmp', 'daemon.pid'))) {
    if (Date.now() > end) throw new Error(`${s.name}: no daemon`)
    await Bun.sleep(20)
  }
  try {
    // Two sides that both refuse everything would agree.
    if (Bun.spawnSync([...ts, 'project', 'show'], { cwd: work, env }).exitCode !== 0) {
      throw new Error(`${s.name}: the catalog made for this part is not one`)
    }
    await body()
  } finally {
    await stopAll()
    child.kill()
    await child.exited
  }
}

let same = 0
let different = 0
for (const [name, part] of Object.entries(parts)) {
  if (!name.includes(word)) continue
  const sides: Side[] = []
  for (const which of ['ts', 'blood']) {
    build()
    writeFileSync(join(bin, 'aimux'), readFileSync(binary), { mode: 0o755 })
    const side = new Side(which, which === 'ts' ? ts : [join(bin, 'aimux')])
    sides.push(side)
    try {
      await part(side)
    } finally {
      await stopAll()
    }
  }
  const [x, y] = sides as [Side, Side]
  for (let i = 0; i < Math.max(x.said.length, y.said.length); i++) {
    const [p, q] = [x.said[i], y.said[i]]
    const shown = (r: Said | undefined): string => (r ? `${r.code}\n${r.err}${r.out}` : 'nothing')
    if (process.env.SHOW === '1') log(`${p?.argv} -> ${shown(p).trimEnd().replaceAll('\n', ' | ')}`)
    if (p?.code !== -1 && p?.argv === q?.argv && shown(p) === shown(q)) {
      same++
      continue
    }
    different++
    log(`--- ${name}: ${p?.argv ?? q?.argv}${p?.argv === q?.argv ? '' : ` / ${q?.argv}`}`)
    writeFileSync(join(root, 'ts'), shown(p))
    writeFileSync(join(root, 'blood'), shown(q))
    const diff = Bun.spawnSync(['diff', join(root, 'ts'), join(root, 'blood')], {})
    for (const line of diff.stdout.toString().split('\n'))
      if (/^[<>]/.test(line)) log(`  ${line.slice(0, 900)}`)
  }
}
rmSync(root, { force: true, recursive: true })
log(`${same} the same, ${different} different`)
process.exit(different === 0 ? 0 : 1)
