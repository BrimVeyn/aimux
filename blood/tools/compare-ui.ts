// Runs the TypeScript UI and the Blood one side by side, each in a terminal of the same size with a
// throwaway home of its own, sends both the same keys, and compares what is on the two screens.
//   bun blood/tools/compare-ui.ts BINARY [--size 110x32] [--side ts|blood] [--show] [--colors] [scenario...]
import { Terminal } from '@xterm/headless'
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const option = (name: string): string | undefined => {
  const at = args.indexOf(name)
  return at < 0 ? undefined : args.splice(at, 2)[1]
}
const flag = (name: string): boolean => {
  const at = args.indexOf(name)
  if (at >= 0) args.splice(at, 1)
  return at >= 0
}
const [cols, rows] = (option('--size') ?? '110x32').split('x').map(Number) as [number, number]
const only = option('--side')
const show = flag('--show')
const colors = flag('--colors')
const [binaryArg, ...wanted] = args
if (binaryArg === undefined) throw new Error('usage: compare-ui.ts BINARY [options] [scenario...]')
const binary = resolve(binaryArg)
const entry = join(import.meta.dir, '..', '..', 'src', 'index.tsx')

const say = (line: string): boolean => process.stdout.write(`${line}\n`)

interface Cell {
  text: string
  look: string
}

/** As hex; a palette colour is the grey `answer` gives for its index. */
function colour(n = 0, rgb = false, none = true): string {
  if (none) return '-'
  return rgb ? n.toString(16).padStart(6, '0') : n.toString(16).padStart(2, '0').repeat(3)
}

/** One UI in one terminal, answering what a real terminal is asked. */
class Side {
  readonly root: string
  private measured = false
  private readonly term = new Terminal({ allowProposedApi: true, cols, rows, scrollback: 0 })
  private child: Bun.Subprocess | undefined
  private last = Date.now()
  private asked = ''
  output = 0
  exited = false
  leaving = false

  constructor(
    readonly name: string,
    private readonly command: string[],
    base: string
  ) {
    this.root = join(base, name)
    for (const dir of ['h', 'r', 'bin', 'w', 'x'])
      mkdirSync(join(this.root, dir), { recursive: true })
    // Assistants that say where they are and wait. Never the real ones.
    for (const name of ['claude', 'codex', 'opencode']) {
      writeFileSync(
        join(this.root, 'bin', name),
        `#!/bin/sh
echo "I am ${name}"
while read line; do
  case "$line" in
    work) printf '\\033[2J\\033[H✱ Thinking… (esc to interrupt)\\r\\n' ;;
    ask) printf '\\033[2J\\033[HDo you want to edit foo.ts?\\r\\n❯ 1. Yes\\r\\n  2. No\\r\\n' ;;
    done) printf '\\033[2J\\033[H● Done.\\r\\n❯ \\r\\n' ;;
    *) echo "you said $line" ;;
  esac
done
`,
        { mode: 0o755 }
      )
    }
    writeFileSync(
      join(this.root, 'bin', 'afplay'),
      `#!/bin/sh\necho "$1 $2 $(basename "$3")" >> ${this.root}/played\n`,
      { mode: 0o755 }
    )
    writeFileSync(
      join(this.root, 'bin', 'edit'),
      `#!/bin/sh\nprintf '\\033[2J\\033[Hediting %s\\r\\n' "$(basename "$1")"; read a\n`,
      { mode: 0o755 }
    )
    writeFileSync(join(this.root, 'bin', 'pbcopy'), `#!/bin/sh\ncat > ${this.root}/copied\n`, {
      mode: 0o755,
    })
    writeFileSync(join(this.root, 'bin', 'open'), `#!/bin/sh\necho "$1" >> ${this.root}/opened\n`, {
      mode: 0o755,
    })
    // One repository for each project.
    for (const repo of ['w', 'x']) {
      const git = (...a: string[]): void => {
        const date = '2026-01-01T00:00:00Z'
        const env = { ...this.env(), GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
        const done = Bun.spawnSync(['git', ...a], { cwd: join(this.root, repo), env })
        if (done.exitCode !== 0) throw new Error(`git ${a.join(' ')}: ${done.stderr.toString()}`)
      }
      git('init', '-q', '-b', 'main')
      git('config', 'user.email', 'a@b.c')
      git('config', 'user.name', 'A')
      writeFileSync(join(this.root, repo, 'file.txt'), 'one\ntwo\n')
      git('add', '.')
      git('commit', '-qm', 'first')
      git('branch', 'dev')
    }
  }

  env(): Record<string, string> {
    return {
      AIMUX_DISABLE_UPDATE_CHECK: '1',
      AIMUX_PROFILE: 'cmp',
      AIMUX_TM_IDLE_EXIT_MS: '1500',
      COLORTERM: 'truecolor',
      EDITOR: 'edit',
      HOME: join(this.root, 'h'),
      LANG: 'en_US.UTF-8',
      PATH: `${join(this.root, 'bin')}:${join(process.execPath, '..')}:/usr/bin:/bin:/usr/sbin`,
      PS1: '$ ',
      SHELL: '/bin/sh',
      TERM: 'xterm-256color',
      TERM_PROGRAM: 'ghostty',
      XDG_RUNTIME_DIR: join(this.root, 'r'),
    }
  }

  get config(): string {
    return join(this.root, 'h', '.config', 'aimux', 'cmp')
  }

  write(file: string, value: unknown): void {
    mkdirSync(this.config, { recursive: true })
    mkdirSync(join(this.config, file, '..'), { recursive: true })
    const text = (typeof value === 'string' ? value : JSON.stringify(value, null, 2)).replaceAll(
      '@',
      `${this.root}/`
    )
    writeFileSync(join(this.config, file), text)
  }

  read(file: string): string {
    const path = join(this.config, file)
    return existsSync(path) ? readFileSync(path, 'utf8') : ''
  }

  start(): void {
    this.exited = false
    this.leaving = false
    this.output = 0
    this.term.reset()
    const child = Bun.spawn(
      ['/bin/sh', '-c', 'exec "$@" 2>>"$0"', join(this.root, 'stderr'), ...this.command],
      {
        cwd: join(this.root, 'w'),
        env: this.env(),
        terminal: {
          cols,
          data: (_t: unknown, data: Uint8Array) => {
            this.last = Date.now()
            this.output += data.length
            this.answer(Buffer.from(data).toString('latin1'))
            this.term.write(data)
          },
          rows,
        },
      } as unknown as Parameters<typeof Bun.spawn>[1]
    )
    this.child = child
    void (async () => {
      await child.exited
      this.exited = true
    })()
  }

  /** Answers the questions in what the program wrote, the way Ghostty does. */
  private answer(text: string): void {
    const all = this.asked + text
    const re =
      // eslint-disable-next-line no-control-regex
      /\x1b\[>0?q|\x1b\[c|\x1b\[6n|\x1b\[\?u|\x1b\[14t|\x1b\[16t|\x1b\[\?(\d+)\$p|\x1b\]4;(\d+);\?(?:\x07|\x1b\\)|\x1b\]1([012]);\?(?:\x07|\x1b\\)/g
    let end = 0
    for (const m of all.matchAll(re)) {
      end = m.index + m[0].length
      const q = m[0]
      if (q.includes('q')) this.keys('\x1bP>|ghostty 1.2.3\x1b\\')
      else if (q === '\x1b[c') this.keys('\x1b[?62;22;52c')
      else if (q === '\x1b[6n') this.keys('\x1b[1;1R')
      else if (q === '\x1b[?u') this.keys('\x1b[?0u')
      else if (q === '\x1b[14t' && !this.measured) {
        // Asked again after a resize, where the old UI lets the answer through to the program.
        this.measured = true
        this.keys(`\x1b[4;${rows * 20};${cols * 10}t`)
      } else if (q === '\x1b[16t') this.keys('\x1b[6;20;10t')
      else if (m[1] !== undefined) this.keys(`\x1b[?${m[1]};2$y`)
      else if (m[2] !== undefined) {
        const v = Number(m[2]).toString(16).padStart(2, '0')
        this.keys(`\x1b]4;${m[2]};rgb:${v}${v}/${v}${v}/${v}${v}\x1b\\`)
      } else if (m[3] !== undefined)
        this.keys(`\x1b]1${m[3]};rgb:${m[3] === '1' ? '1010/2020/3030' : 'd0d0/d0d0/d0d0'}\x1b\\`)
    }
    this.asked = all.slice(Math.max(end, all.length - 24))
  }

  keys(text: string): void {
    ;(this.child as unknown as { terminal?: { write: (s: string) => void } })?.terminal?.write(text)
  }

  /** Waits until nothing was drawn for `quiet` ms. */
  async settle(quiet = 350, limit = 6000): Promise<void> {
    const end = Date.now() + limit
    await Bun.sleep(120)
    while (Date.now() - this.last < quiet && Date.now() < end) await Bun.sleep(20)
    await new Promise<void>((done) => this.term.write('', done))
  }

  async until(ok: () => boolean, limit = 8000): Promise<boolean> {
    const end = Date.now() + limit
    while (!ok()) {
      if (Date.now() > end) return false
      await Bun.sleep(30)
    }
    return true
  }

  /** Changes a file in the workspace aimux made. */
  dirty(): void {
    const root = join(this.root, 'h', '.local', 'share', 'aimux', 'worktrees', 'alpha')
    for (const d of readdirSync(root).filter((name) => !name.startsWith('.')))
      writeFileSync(join(root, d, 'file.txt'), 'one\nthree\nfour\n')
  }

  /** Runs an aimux command beside the UI. */
  async cli(...words: string[]): Promise<void> {
    const child = Bun.spawn([...this.command, ...words], {
      cwd: join(this.root, 'w'),
      env: this.env(),
      stderr: 'pipe',
      stdout: 'pipe',
    })
    if ((await child.exited) !== 0)
      say(`      ${this.name}: ${words.join(' ')}: ${await new Response(child.stderr).text()}`)
  }

  resize(width: number, height: number): void {
    this.term.resize(width, height)
    ;(
      this.child as unknown as { terminal?: { resize: (c: number, r: number) => void } }
    ).terminal?.resize(width, height)
  }

  /** Ends the daemon under the UI, which has to notice and start another. */
  loseDaemon(): void {
    const dir = join(this.root, 'r')
    const file = readdirSync(dir, { recursive: true }).find((f) => String(f).endsWith('daemon.pid'))
    if (file === undefined) throw new Error('no daemon.pid')
    const pid = Number(readFileSync(join(dir, String(file)), 'utf8'))
    if (!this.pids().includes(pid)) throw new Error(`${pid} is not ours`)
    process.kill(pid, 'SIGTERM')
  }

  /** Leaves a daemon of an older version running, which speaks another protocol. */
  oldDaemon(): void {
    const dir = join(this.root, 'r', 'aimux-cmp')
    mkdirSync(dir, { mode: 0o700, recursive: true })
    const file = join(this.root, 'old-daemon.ts')
    writeFileSync(
      file,
      `import { chmodSync } from 'node:fs'
const path = process.argv[2]
Bun.listen({ unix: path, socket: { data(s, data) {
  const id = /"id":"([^"]*)"/.exec(data.toString())?.[1]
  const text = JSON.stringify({ id, payload: { message: 'unsupported protocol' }, type: 'error' })
  s.write(text.length + '\\n' + text)
} } })
chmodSync(path, 0o600)
`
    )
    Bun.spawn([process.execPath, file, join(dir, 'daemon.sock')], {
      env: this.env(),
      stdio: ['ignore', 'ignore', 'ignore'],
    })
  }

  /** Asks the UI to quit, and waits for it. */
  async quit(): Promise<void> {
    this.keys('\x03')
    await this.until(() => this.exited)
    this.leaving = true
  }

  screen(): Cell[][] {
    const buffer = this.term.buffer.active
    const out: Cell[][] = []
    for (let y = 0; y < this.term.rows; y++) {
      const line = buffer.getLine(buffer.baseY + y)
      const row: Cell[] = []
      for (let x = 0; x < cols; x++) {
        const c = line?.getCell(x)
        const text = c?.getChars() ?? ''
        const bg = colour(c?.getBgColor(), c?.isBgRGB(), c?.isBgDefault())
        // The old scroll bar's thumb depends on what the list showed before, so it is left out.
        const blank = text === '' || bg === '252527'
        row.push({
          look: `${colour(c?.getFgColor(), c?.isFgRGB(), c?.isFgDefault())}/${bg}`,
          text: blank && c?.getWidth() !== 0 ? ' ' : text,
        })
      }
      out.push(row)
    }
    return out
  }

  text(): string[] {
    return this.screen().map((r) =>
      r
        .map((c) => c.text)
        .join('')
        .trimEnd()
        .replaceAll(`/${this.name}/`, '/S/')
        // Worktrees are named after a colour drawn at random.
        .replace(/aimux\/[a-z]+/, 'aimux/COLOUR')
        // Each has a version of its own.
        .replace(/[\s\ue0b2]*v\d+\.\d+\.\d+$/, '')
    )
  }

  has(text: string): boolean {
    return this.text().some((l) => l.includes(text))
  }

  pids(): number[] {
    const run = `XDG_RUNTIME_DIR=${join(this.root, 'r')}`
    const list = Bun.spawnSync(['ps', 'axeww', '-o', 'pid=,command=']).stdout.toString()
    return list
      .split('\n')
      .filter((line) => line.split(' ').includes(run))
      .map((line) => Number.parseInt(line, 10))
      .filter((pid) => pid > 1 && pid !== process.pid)
  }

  async stop(): Promise<void> {
    const pids = this.pids()
    this.child?.kill('SIGKILL')
    for (const pid of pids) {
      try {
        process.kill(pid, 'SIGTERM')
      } catch {
        // Already gone.
      }
    }
    await Bun.sleep(100)
  }
}

const stamp = '2026-01-01T00:00:00.000Z'
const workspace = (id: string, name: string, path: string, more: object = {}): object => ({
  branch: 'main',
  createdAt: stamp,
  createdByAimux: false,
  id,
  name,
  path,
  repoRoot: path,
  source: 'primary',
  updatedAt: stamp,
  ...more,
})
const project = (id: string, name: string, path: string, opened: string): object => ({
  activeWorkspaceId: `${id}-w`,
  createdAt: stamp,
  id,
  lastOpenedAt: opened,
  name,
  projectPath: path,
  projectSnapshot: {
    activeTabId: null,
    savedAt: stamp,
    sidebar: { visible: true, width: 28 },
    tabs: [],
    version: 1,
  },
  updatedAt: stamp,
  workspaces: [workspace(`${id}-w`, 'main', path)],
})
const catalog = {
  projects: [
    project('p1', 'alpha', '@w', '2026-01-03T00:00:00.000Z'),
    project('p2', 'beta', '@x', '2026-01-02T00:00:00.000Z'),
  ],
  version: 2,
}
// Without the git widget, which the Blood UI does not have yet.
const bars = {
  left: {
    visible: true,
    widgets: [
      { grow: 50, id: 'projects', visible: true },
      { grow: 50, id: 'git', visible: false },
    ],
    width: 28,
  },
  right: { visible: false, widgets: [], width: 40 },
}
const snippets = {
  snippets: [
    { content: 'echo hello there', id: 's1', name: 'Greet', trigger: 'hi' },
    { content: 'first line\nsecond line', id: 's2', name: 'Two lines' },
  ],
  version: 1,
}

type Step = [name: string, keys: string | ((s: Side) => void | Promise<void>), wait?: string]
const ESC = '\x1b'
const click = (x: number, y: number, button = 0): string =>
  `\x1b[<${button};${x + 1};${y + 1}M\x1b[<${button};${x + 1};${y + 1}m`

const start: Step = ['start', (s) => s.start(), 'Prev|Quit']
const terminalTab: Step[] = [
  ['new tab list', '\x0e'],
  ['filter terminal', 'term'],
  ['terminal tab', '\r', '$'],
]
const scenarios: Record<
  string,
  { files?: Record<string, unknown>; bars?: string[]; steps: Step[] }
> = {
  activity: {
    steps: [
      start,
      ['new tab', '\x0e'],
      ['claude', '\r', 'I am claude'],
      ['asking in view', 'ask\r'],
      ['answered in view', 'done\r'],
      ['navigation', '\x1a'],
      ['other tab', '\x0e'],
      ['other tab open', '\r', 'I am claude'],
      ['back', '\x1a'],
      ['first', 'h'],
      ['typing', 'i'],
      ['asks later', '(sleep 1; echo) &\r'],
      ['switch', '\x1a'],
      ['beta', 'jj'],
      ['alpha', 'kk'],
    ],
  },
  bars: {
    steps: [
      start,
      ['hidden', '\x02'],
      ['shown', '\x02'],
      ['right', '\x17B'],
      ['tab bar', '\x17b'],
      ['tab bar back', '\x17b'],
      ['widget menu', click(6, 20, 2)],
      ['moved', '\r'],
      ['navigation', '\x1a'],
      ['theme', '\x14'],
      ['transparent', '\x14'],
      ['light', '\x0c'],
      ['another', '\x1b[B\x1b[B'],
      ['kept', '\r'],
      ['tab', '\x0e'],
      ['tab open', '\r', 'I am claude'],
    ],
  },
  breaking: {
    steps: [
      [
        'started on an old daemon',
        async (s) => {
          s.oldDaemon()
          await Bun.sleep(400)
          s.start()
        },
        'Breaking update',
      ],
      ['another key', 'x'],
      ['restarted', '\r', 'Quit'],
      ...terminalTab,
      ['typed', 'echo works\r'],
    ],
  },
  editor: {
    steps: [
      start,
      ...terminalTab,
      ['navigation', '\x1a'],
      ['snippets', '\x13'],
      ['editing', '\x0f', 'editing'],
      ['back', '\r', 'Snippets'],
      ['closed', ESC],
      ['still typing', 'i'],
      ['typed', 'echo ok\r'],
    ],
  },
  empty: { files: {}, steps: [start, ['type name', 'zz'], ['escape', ESC], ['help', '?']] },
  git: {
    bars: ['projects', 'setup'],
    files: { 'aimux-projects.json': catalog, 'projects/p1/setup.sh': 'echo setting up; exit 3\n' },
    steps: [
      start,
      ['create', '\x10', 'dev|main'],
      ['created', '\r', 'Created workspace'],
      ['no launch', ESC],
      ['set up', async () => Bun.sleep(1500)],
      ['toasts gone', async () => Bun.sleep(5000)],
      ['dirty', (s) => s.dirty()],
      ['measured', async () => Bun.sleep(5000)],
      ['main', click(6, 5)],
      ['menu', click(6, 8, 2)],
      ['ask', '\x1b[B'],
      ['asked', '\r'],
      ['deleted', 'y'],
      ['gone', async () => Bun.sleep(1500)],
      [
        'restarted',
        async (s) => {
          await s.quit()
          s.start()
        },
        'Quit',
      ],
    ],
  },
  main: { steps: [start, ['help', '?'], ['help filter', 'split'], ['help closed', ESC]] },
  modals: {
    steps: [
      start,
      ['new tab', '\x0e'],
      ['new tab moved', '\x1b[B'],
      ['new tab closed', ESC],
      ['projects', '\x07'],
      ['projects filter', 'be'],
      ['projects closed', ESC],
      ['snippets', '\x13'],
      ['snippets down', '\x1b[B'],
      ['snippets closed', ESC],
      ['theme', '\x14'],
      ['theme down', '\x1b[B'],
      ['theme closed', ESC],
    ],
  },
  mouse: {
    steps: [
      start,
      ['button', click(70, 17)],
      ['close', ESC],
      ...terminalTab,
      ['text', 'seq 1 60\r', '60'],
      ['wheel', '\x1b[<64;60;10M'],
      ['wheel twice', '\x1b[<64;60;10M\x1b[<64;60;10M'],
      ['drag', '\x1b[<0;30;8M\x1b[<32;32;9M\x1b[<32;33;10M'],
      ['release', '\x1b[<0;33;10m'],
      ['navigation', '\x1a'],
      ['project menu', click(6, 3, 2)],
      ['menu closed', ESC],
      ['workspace menu', click(6, 5, 2)],
      ['menu closed again', ESC],
      ['tab menu', click(36, 0, 2)],
      ['tab menu closed', ESC],
      ['pane menu', click(60, 12, 2)],
      ['pane menu closed', ESC],
      ['bar menu', click(6, 24, 2)],
      ['bar menu closed', ESC],
      ['fold', click(1, 3)],
      ['unfold', click(1, 3)],
      ['beta', click(4, 9)],
      ['edge', '\x1b[<0;28;12M\x1b[<32;34;12M\x1b[<0;34;12m'],
    ],
  },
  naming: {
    // The same configuration, in the form each reads.
    files: {
      'aimux-projects.json': catalog,
      'aimux.config.ts': `export default {
        snippets: [{ name: 'V', text: 'on {{branch}} {{who}} $| end', trigger: 'v', vars: { who: { sh: 'echo dyn' } } }],
        theme: { initialId: 'dracula' },
      }\n`,
      'aimux.toml':
        '[[snippets]]\nname = "V"\ntext = "on {{branch}} {{who}} $| end"\ntrigger = "v"\nvars.who = { sh = "echo dyn" }\n[theme]\ninitial_id = "dracula"\n',
    },
    steps: [
      start,
      ['create', '\x10', 'dev|main'],
      ['prompt', 'Fix the login bug'],
      ['created', '\r', 'Created workspace'],
      ['launched', '\r', 'I am claude'],
      ['prompted', async () => Bun.sleep(5000)],
      ['trigger', ':'],
      ['its name', 'v'],
      ['snippet', ' ', 'dyn'],
      ['at the caret', 'X'],
    ],
  },
  programs: {
    steps: [
      start,
      ...terminalTab,
      ['paste', '\x1b[200~echo one\necho two\n\x1b[201~'],
      ['modes', "clear; printf '\\033[?1000h\\033[?1006h\\033[?2004h\\033[4 q'; cat -v\r"],
      ['click', click(50, 10)],
      ['scroll', '\x1b[<64;60;10M'],
      ['pasted', '\x1b[200~a\nb\x1b[201~'],
      ['keys', '\x1b[A\x1bOP\x1b[3~\x1b[1;5C\x1bx\t'],
      ['kitty keys', '\x1b[97;5u\x1b[13;2u\x1b[98;3u'],
      ['stop', '\x03'],
      ['reset', "printf '\\033[?1000l\\033[?1006l'; clear\r"],
      [
        'links',
        "printf '\\033]8;;https://a.b/c\\033\\\\here\\033]8;;\\033\\\\ https://x.y/z\\n\\033[1mbold\\033[0m \\033[3mitalic\\033[0m \\033[4munder\\033[0m \\033[7minverse\\033[0m \\033[38;5;200mpink\\033[0m\\n日本語 é 👍🏽 ok\\n'\r",
      ],
      ['triple click', click(30, 6) + click(30, 6) + click(30, 6)],
      ['cleared', click(60, 20)],
      ['press link', click(30, 5)],
      ['wait', async () => Bun.sleep(700)],
      ['bare link', click(36, 5)],
      ['wait again', async () => Bun.sleep(700)],
      ['double click', click(35, 6) + click(35, 6)],
      ['exit', 'exit\r'],
    ],
  },
  projects: {
    steps: [
      start,
      ['menu', click(6, 3, 2)],
      ['rename', '\r'],
      ['typed name', 'x'],
      ['renamed', '\r'],
      ['picker', '\x07'],
      ['down', '\x1b[B\x1b[B'],
      ['new project', '\r'],
      ['search', 'w'],
      ['name', '\t'],
      ['named', 'gamma'],
      ['made', '\r', 'gamma'],
      ['next', 'j'],
      ['back to picker', '\x07'],
      ['deleted', click(77, 17)],
      ['closed', ESC],
    ],
  },
  remote: {
    steps: [
      start,
      ['project made', async (s) => s.cli('project', 'create', 'gamma', '--switch')],
      ['tab made', async (s) => s.cli('tab', 'create', '--assistant', 'claude', '--project', 'p1')],
      ['tabs shown', 'k'],
      ['switched', async (s) => s.cli('project', 'switch', 'p2')],
      ['switched back', async (s) => s.cli('project', 'switch', 'p1')],
      [
        'workspace made',
        async (s) => s.cli('workspace', 'create', '--project', 'p1', '--name', 'side'),
      ],
      ['closed', async (s) => s.cli('project', 'close', 'p2')],
      ['settled', async () => Bun.sleep(4500)],
    ],
  },
  resize: {
    steps: [
      start,
      ...terminalTab,
      ['narrow', (s) => s.resize(84, 24)],
      ['settled', async () => Bun.sleep(600)],
      ['size', 'stty size\r'],
      ['tiny', (s) => s.resize(40, 12)],
      ['tiny settled', async () => Bun.sleep(600)],
      ['wide', (s) => s.resize(110, 32)],
      ['wide settled', async () => Bun.sleep(600)],
      ['wide size', 'stty size\r'],
      ['daemon lost', (s) => s.loseDaemon()],
      ['back again', async () => Bun.sleep(5000)],
      ['typed', 'echo still here\r'],
      ['later', async () => Bun.sleep(1500)],
    ],
  },
  restart: {
    steps: [
      start,
      ...terminalTab,
      ['typed', 'echo kept\r'],
      ['leave', '\x1a'],
      ['second', '\x0e'],
      ['second open', '\r', 'I am claude'],
      ['split', '\x17|'],
      ['split open', '\r'],
      ['navigation', '\x1a'],
      ['wide', '\x0c\x0c\x0c'],
      ['quit', async (s) => s.quit()],
      ['started again', (s) => s.start(), 'Quit'],
      [
        'quit with the daemon',
        async (s) => {
          await s.quit()
          await s.stop()
        },
      ],
      ['started afresh', (s) => s.start(), 'Quit'],
      ['first tab', 'h'],
    ],
  },
  snippets: {
    steps: [
      start,
      ['picker', '\x13'],
      ['new', '\x0e'],
      ['name', 'Third'],
      ['next field', '\t'],
      ['content', 'some text'],
      ['more', '\t'],
      ['trigger', 'zz'],
      ['saved', '\r'],
      ['picker again', ESC],
      ['picker once more', '\x13'],
      ['filtered', 'thi'],
    ],
  },
  splits: {
    steps: [
      start,
      ...terminalTab,
      ['leader', '\x17'],
      ['split picker', '|'],
      ['split', '\r', 'I am claude'],
      ['typed', 'echo right\r'],
      ['focus left', '\x17h'],
      ['split below', '\x17-'],
      ['split below open', '\r'],
      ['navigation', '\x1a'],
      ['drag seam', '\x1b[<0;69;5M\x1b[<32;60;5M\x1b[<32;55;5M\x1b[<0;55;5m'],
      ['press pane', click(80, 5)],
      ['close pane', '\x17q'],
    ],
  },
  tabs: {
    steps: [
      start,
      ...terminalTab,
      ['typed', 'echo hi\r', 'hi'],
      ['colours', "printf '\\033[31mred\\033[0m \\033[1;44mblue\\033[0m\\n'\r"],
      ['snippet', 'echo :hi'],
      ['snippet undone', '\x7f'],
      ['line', '\r'],
      ['navigation', '\x1a'],
      ['second', '\x0e'],
      ['second open', 'claude\r', 'I am claude'],
      ['back', '\x1a'],
      ['previous', 'h'],
      ['rename', 'r'],
      ['typed name', 'zed'],
      ['renamed', '\r'],
      ['jump', 'S'],
      ['jump cancelled', ESC],
      ['close', 'dd'],
      ['restart', '\x12'],
    ],
  },
  themes: {
    steps: [
      start,
      ['picker', '\x14'],
      ...Array.from({ length: 33 }, (_, i): Step => [`dark ${i + 1}`, '\x1b[B']),
      ['light', '\x0c'],
      ...Array.from({ length: 33 }, (_, i): Step => [`light ${i + 1}`, '\x1b[B']),
    ],
  },
  workspaces: {
    steps: [
      start,
      ['create', '\x10', 'dev|main'],
      ['create next', '\t'],
      ['create pick', 'dev'],
      ['create back', '\t'],
      ['prompt', 'fix the thing'],
      ['cancel', ESC],
      ['next workspace', 'j'],
      ['back up', 'k'],
      ['create for good', '\x10', 'dev|main'],
      ['its prompt', 'fix the thing'],
      ['created', '\r', 'Created workspace'],
      ['launcher', (s) => s.keys('claude'), 'claude'],
      ['launched', '\r', 'I am claude'],
      ['bar', '\x1a'],
      ['workspace menu', click(6, 8, 2)],
      ['menu rename', '\r'],
      ['typed name', ' two'],
      ['renamed', '\r'],
      ['toast gone', async () => Bun.sleep(4500)],
      ['menu again', click(6, 8, 2)],
      ['menu down', '\x1b[B'],
      ['ask delete', '\r'],
      ['cancel delete', 'n'],
      ['main', click(6, 5)],
    ],
  },
}

function compare(step: string, a: Side, b: Side): number {
  const [left, right] = [a.text(), b.text()]
  const [ca, cb] = [a.screen(), b.screen()]
  let n = 0
  const lines: string[] = []
  for (let y = 0; y < rows; y++) {
    if (left[y] !== right[y]) {
      n++
      lines.push(`  ${String(y).padStart(2)} ts    |${left[y]}`, `     blood |${right[y]}`)
      continue
    }
    if (!colors) continue
    const end = /v\d+\.\d+\.\d+ *$/.test((ca[y] ?? []).map((c) => c.text).join(''))
      ? left[y]?.length
      : cols
    const wrong = ca[y]?.findIndex((c, x) => {
      if (x >= (end ?? cols)) return false
      const o = cb[y]?.[x]
      const [f1, b1] = c.look.split('/')
      const [f2, b2] = (o?.look ?? '').split('/')
      return b1 !== b2 || (c.text.trim() !== '' && f1 !== f2)
    })
    if (wrong === undefined || wrong < 0) continue
    n++
    lines.push(
      `  ${String(y).padStart(2)} colour at ${wrong} "${ca[y]?.[wrong]?.text}": ts ${ca[y]?.[wrong]?.look} blood ${cb[y]?.[wrong]?.look}   |${left[y]?.slice(0, 60)}`
    )
  }
  say(`${n === 0 ? 'same ' : 'DIFF '} ${step}`)
  for (const l of lines) say(l)
  return n
}

const base = mkdtempSync('/tmp/axu-')
// Laid out like an install: what aimux finds beside itself has to be found there too.
const installed = join(base, 'inst', 'bin', 'aimux')
mkdirSync(join(installed, '..'), { recursive: true })
copyFileSync(binary, installed)
chmodSync(installed, 0o755)
cpSync(
  join(import.meta.dir, '..', 'assets', 'sounds'),
  join(base, 'inst', 'share', 'aimux', 'sounds'),
  {
    recursive: true,
  }
)
let differences = 0
let failed = 0
try {
  for (const [name, s] of Object.entries(scenarios)) {
    if (wanted.length > 0 && !wanted.includes(name)) continue
    const dir = join(base, name)
    const sides = [
      new Side('ts', [process.execPath, entry], dir),
      new Side('bl', [installed], dir),
    ].filter((x) => only === undefined || (only === 'ts') === (x.name === 'ts'))
    try {
      for (const x of sides) {
        const left = {
          ...bars.left,
          widgets:
            s.bars?.map((id) => ({ grow: id === 'projects' ? 300 : 80, id, visible: true })) ??
            bars.left.widgets,
        }
        x.write('aimux.json', {
          bars: { ...bars, left },
          prunedOrphanAimuxBranches: true,
          version: 1,
        })
        const files = s.files ?? { 'aimux-projects.json': catalog, 'aimux-snippets.json': snippets }
        for (const [f, v] of Object.entries(files)) x.write(f, v)
      }
      for (const [step, keys, wait] of s.steps) {
        await Promise.all(
          sides.map(async (x) => {
            if (typeof keys === 'string') x.keys(keys)
            else await keys(x)
            if (typeof keys !== 'string') await x.until(() => x.output > 500)
            if (
              wait !== undefined &&
              !(await x.until(() => wait.split('|').some((w) => x.has(w))))
            ) {
              failed++
              say(`FAIL  ${name}/${step}: ${x.name} never showed "${wait}"`)
            }
            await x.settle()
            if (x.exited && !x.leaving) {
              failed++
              say(`FAIL  ${name}/${step}: ${x.name} exited`)
            }
          })
        )
        if (show || sides.length === 1) {
          for (const x of sides) say(`--- ${name}/${step} (${x.name})\n${x.text().join('\n')}`)
        }
        if (sides.length === 2)
          differences += compare(`${name}/${step}`, sides[0] as Side, sides[1] as Side)
      }
      // What was copied and which links were opened.
      const [a, b, c] = ['copied', 'opened', 'played'].map((f) =>
        sides.map((x) =>
          existsSync(join(x.root, f)) ? readFileSync(join(x.root, f), 'utf8') : '(nothing)'
        )
      ) as [string[], string[], string[]]
      if (new Set(a).size > 1 || new Set(b).size > 1 || new Set(c).size > 1) {
        differences++
        say(
          `DIFF  ${name}: copied ${JSON.stringify(a)}, opened ${JSON.stringify(b)}, played ${JSON.stringify(c)}`
        )
      } else
        say(
          `      ${name}: copied ${JSON.stringify(a[0])}, opened ${JSON.stringify(b[0])}, played ${JSON.stringify(c[0])}`
        )
    } finally {
      for (const x of sides) await x.stop()
    }
  }
} finally {
  rmSync(base, { force: true, recursive: true })
}
say(`${differences} line(s) differ, ${failed} failure(s)`)
if (failed > 0) process.exit(2)
process.exit(differences > 0 ? 1 : 0)
