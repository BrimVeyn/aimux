// One UI under comparison: a program in a terminal with a throwaway home, and what a test can do to it.
import { Terminal } from '@xterm/headless'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

export const say = (line: string): boolean => process.stdout.write(`${line}\n`)

const README_OLD = `# Title

Some *text* with **weight** and \`code\`.

- one
- two
- three

| Name | Size |
| ---- | ---- |
| a    | 1    |
| b    | 2    |

\`\`\`ts
const a = 1
const b = 2
\`\`\`

> A quote that stays.

Last words.
`
const README_NEW = `# Title changed

Some *text* with **more weight** and \`code\`, and a [link](https://example.com) that makes it a long line to wrap.

- one
- two and a half
- three
- four

| Name | Size |
| ---- | ---- |
| a    | 1    |
| c    | 3    |

\`\`\`ts
const a = 1
const b = 3
\`\`\`

> A quote that stays.

![drawing](docs/drawing.png)

---

Last words.
`

export interface Cell {
  text: string
  look: string
}

/** As hex; a palette colour is the grey `answer` gives for its index. */
function colour(n = 0, rgb = false, none = true): string {
  if (none) return '-'
  return rgb ? n.toString(16).padStart(6, '0') : n.toString(16).padStart(2, '0').repeat(3)
}

/** One UI in one terminal, answering what a real terminal is asked. */
/** The smallest PDF with a page for each text. */
function pdf(texts: string[]): string {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${texts.length} /Kids [${texts.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...texts.flatMap((text, i) => {
      const drawn = `BT /F1 48 Tf 40 100 Td (${text}) Tj ET`
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`,
        `<< /Length ${drawn.length} >>\nstream\n${drawn}\nendstream`,
      ]
    }),
  ]
  let out = '%PDF-1.4\n'
  const at = objects.map((o, i) => {
    const start = out.length
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
    return start
  })
  const start = out.length
  const table = at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')
  return `${out}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`
}

export class Side {
  readonly root: string
  private measured = false
  private readonly term: Terminal
  private child: Bun.Subprocess | undefined
  private last = Date.now()
  private asked = ''
  private at = '?'
  private cut = ''
  private readonly shown = new Map<string, string>()
  output = 0
  exited = false
  leaving = false

  constructor(
    readonly name: string,
    private readonly command: string[],
    base: string,
    private readonly cols: number,
    private readonly rows: number
  ) {
    this.term = new Terminal({ allowProposedApi: true, cols, rows, scrollback: 0 })
    // Emoji are as wide here as in the terminals people use.
    const width = (code: number): 0 | 1 | 2 =>
      Math.min(2, code < 32 ? 0 : Bun.stringWidth(String.fromCodePoint(code))) as 0 | 1 | 2
    this.term.unicode.register({
      charProperties: (code, before) => {
        // The bits: whether it joins the cell before, then the width of the two.
        const [own, held] = [width(code), (before >> 1) & 3]
        const joins = own === 0 && held > 0
        return ((joins ? Math.max(own, held) : own) << 1) | (joins ? 1 : 0)
      },
      version: 'aimux',
      wcwidth: width,
    })
    this.term.unicode.activeVersion = 'aimux'
    this.root = join(base, name)
    for (const dir of ['h', 'r', 'bin', 'w', 'x'])
      mkdirSync(join(this.root, dir), { recursive: true })
    // Assistants that say where they are and wait. Never the real ones.
    for (const name of ['claude', 'codex', 'opencode']) {
      writeFileSync(
        join(this.root, 'bin', name),
        `#!/bin/sh
case "$*" in
  *TITLE:*)
    echo "$*" > ${this.root}/prompted
    sleep 1.5
    printf 'TITLE: the fake title\\nBODY:\\nIts body.\\n'
    exit ;;
esac
echo "I am ${name}"
while read line; do
  case "$line" in
    work) printf '\\033[2J\\033[H✱ Thinking… (esc to interrupt)\\r\\n' ;;
    ask) printf '\\033[2J\\033[HDo you want to edit foo.ts?\\r\\n❯ 1. Yes\\r\\n  2. No\\r\\n' ;;
    done) printf '\\033[2J\\033[H● Done.\\r\\n❯ \\r\\n' ;;
    code) cat ${this.root}/code ;;
    *) eval "echo "you said $line"" ;;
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
    writeFileSync(join(this.root, 'bin', 'open'), `#!/bin/sh\necho "$*" >> ${this.root}/opened\n`, {
      mode: 0o755,
    })
    // Neither the settings of whoever runs this nor their screen are any of our business, and macOS
    // answers for the user whatever HOME says.
    this.program(
      'defaults',
      `case "$3" in location) echo '${this.root}/h/Shots é' ;; *) exit 1 ;; esac`
    )
    this.program('osascript', 'echo true')
    this.program('screencapture', 'exit 0')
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

  /** Puts a program in reach, in front of the system's own. */
  program(name: string, script: string): void {
    writeFileSync(join(this.root, 'bin', name), `#!/bin/sh\n${script}\n`, { mode: 0o755 })
  }

  /** What went wrong that no screen shows. */
  readonly problems: string[] = []

  /** Where the system saves captures, for this side. */
  get shots(): string {
    return join(this.root, 'h', 'Shots é')
  }

  trash(path: string): void {
    rmSync(path)
  }

  /** A picture of one colour, as large as asked. */
  shot(path: string, colour: string, size = '640x400'): void {
    const made = Bun.spawnSync([
      join(this.root, 'bin', 'ffmpeg'),
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `testsrc2=s=${size}:d=1,drawbox=c=${colour}@0.6:t=fill`,
      '-frames:v',
      '1',
      path,
    ])
    if (made.exitCode !== 0) throw new Error(made.stderr.toString())
  }

  /** A recording: `filter` is what ffmpeg is to draw. */
  film(path: string, filter: string, ...more: string[]): void {
    const made = Bun.spawnSync([
      join(this.root, 'bin', 'ffmpeg'),
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      filter,
      '-pix_fmt',
      'yuv420p',
      ...more,
      path,
    ])
    if (made.exitCode !== 0) throw new Error(made.stderr.toString())
  }

  sound(path: string): void {
    const made = Bun.spawnSync([
      join(this.root, 'bin', 'ffmpeg'),
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=d=2',
      path,
    ])
    if (made.exitCode !== 0) throw new Error(made.stderr.toString())
  }

  /** After `wait` milliseconds, that many pictures have to be on the screen. */
  async placed(count: number, wait: number): Promise<void> {
    await Bun.sleep(wait)
    await this.settle(300)
    if (this.shown.size !== count)
      this.problems.push(`shows ${this.shown.size} pictures, not ${count}: ${this.pictures()}`)
  }

  /** Assistants that keep what is pasted into them, the tools for recordings, and a few captures. */
  captures(): void {
    for (const tool of ['ffmpeg', 'ffprobe']) {
      const path = Bun.which(tool)
      if (path === null) throw new Error(`${tool} is needed for this`)
      symlinkSync(path, join(this.root, 'bin', tool))
    }
    for (const name of ['claude', 'opencode'])
      this.program(
        name,
        `stty raw -echo; printf 'I am ${name}\\033[?2004h'; exec cat >> ${this.root}/pasted`
      )
    // The user draws an area: a picture lands where it was asked to.
    this.program('screencapture', `echo "$*" >> ${this.root}/took; cp ${this.root}/area.png "$2"`)
    this.shot(join(this.root, 'area.png'), 'orange', '900x500')
    mkdirSync(this.shots, { recursive: true })
    this.shot(join(this.shots, 'Capture d’écran 2026-12-24 à 10.10.54.png'), 'red')
    this.shot(join(this.shots, 'Capture d\'écran it\'s "q" $b.png'), 'green', '300x700')
    writeFileSync(join(this.shots, 'budget.png'), 'not a capture')
    this.film(
      join(this.shots, 'Screen Recording 2026.mov'),
      "color=c=white:s=1280x720:r=30:d=6,drawbox=x=100:y=100:w=500:h=300:c=blue:t=fill:enable='gte(t,2)',drawbox=x=700:y=400:w=400:h=250:c=red:t=fill:enable='gte(t,4)'",
      '-vf',
      "select='not(mod(n,7))+eq(n,60)+eq(n,120)'",
      '-fps_mode',
      'vfr'
    )
  }

  /** A made-up Claude Code, in its classic or its full screen, and pictures for its tools to answer. */
  assistant(mode: 'classic' | 'full'): void {
    const path = Bun.which('ffmpeg')
    if (path === null) throw new Error('ffmpeg is needed for this')
    symlinkSync(path, join(this.root, 'bin', 'ffmpeg'))
    this.program(
      'claude',
      `exec '${process.execPath}' '${join(import.meta.dir, 'fake-claude.ts')}' '${this.root}' ${mode} "$@"`
    )
    const at = (name: string): string => join(this.root, name)
    this.shot(at('one.png'), 'red', '1512x982')
    this.shot(at('two.png'), 'green', '390x844')
    this.shot(at('odd.png'), 'blue', '246x160')
    const change = (from: string, to: string, filter: string): void => {
      const made = Bun.spawnSync([
        path,
        '-loglevel',
        'error',
        '-y',
        '-i',
        at(from),
        '-vf',
        filter,
        at(to),
      ])
      if (made.exitCode !== 0) throw new Error(made.stderr.toString())
    }
    change('one.png', 'near.png', 'drawbox=x=700:y=300:w=30:h=16:c=white:t=fill')
    change('two.png', 'two-small.png', 'scale=74:160:flags=lanczos')
    for (const name of ['one', 'near'])
      change(`${name}.png`, `${name}-small.png`, 'scale=246:160:flags=lanczos')
  }

  /** Has the made-up assistant do something; `@` is where the pictures are. */
  tell(what: object): void {
    appendFileSync(
      join(this.root, 'do'),
      `${JSON.stringify(what).replaceAll('@', `${this.root}/`)}\n`
    )
  }

  /** The picture that is open has to be the same as that file. */
  async viewing(name: string, kept = 'agent-pictures'): Promise<void> {
    const dir = join(this.root, 'h', '.local', 'state', 'aimux-cmp', kept)
    await Bun.sleep(900)
    this.keys('y')
    await Bun.sleep(400)
    const copied = join(this.root, 'copied')
    const path = existsSync(copied)
      ? (readFileSync(copied, 'utf8').trim().split('\n').at(-1) ?? '')
      : ''
    if (!path.startsWith(dir) || !readFileSync(path).equals(readFileSync(join(this.root, name))))
      this.problems.push(`shows ${path}, which is not ${name}`)
  }

  /** What the program was told since the last time has to begin with that. */
  heard(wanted: string): void {
    const all = readFileSync(join(this.root, 'pasted'))
    const got = all.subarray(this.read_to).toString('utf8')
    this.read_to = all.length
    if (!got.startsWith(wanted))
      this.problems.push(`heard ${JSON.stringify(got)}, not ${JSON.stringify(wanted)}`)
  }

  private read_to = 0

  /** What was pasted since the last time, which has to be `wanted`; `@` is where captures are. */
  pasted(...wanted: (RegExp | string)[]): void {
    const file = join(this.root, 'pasted')
    const all = existsSync(file) ? readFileSync(file) : Buffer.alloc(0)
    const got = all.subarray(this.read_to).toString('utf8')
    this.read_to = all.length
    const parts = got.split('\u001b[201~').filter((p) => p !== '')
    const bad =
      parts.length !== wanted.length ||
      parts.some((p, i) => {
        const text = p.replace('\u001b[200~', '')
        const w = wanted[i] ?? ''
        return !p.startsWith('\u001b[200~') || (typeof w === 'string' ? text !== w : !w.test(text))
      })
    // Enter is the user's.
    if (bad || got.includes('\r') || got.includes('\n'))
      this.problems.push(
        `pasted ${JSON.stringify(parts)}, wanted ${wanted.map(String).join(' and ')}`
      )
  }

  /** On top of the environment both sides get. */
  extra: Record<string, string> = {}

  env(): Record<string, string> {
    return {
      AIMUX_DISABLE_UPDATE_CHECK: '1',
      AIMUX_NO_USAGE_ROLLUP: '1',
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
      ...this.extra,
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

  /** A year of made-up use, quotas asked a moment ago, and colours that named workspaces. */
  usage(): void {
    let seed = 7
    const random = (n: number): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return Math.floor((seed / 2147483648) * n)
    }
    const days = (scale: number): Record<string, object> => {
      const out: Record<string, object> = {}
      for (let back = 300; back >= 0; back--) {
        if (random(5) === 0) continue
        const at = new Date(Date.now() - back * 86_400_000)
        const pad = (n: number): string => String(n).padStart(2, '0')
        const key = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`
        const hours = Array.from({ length: 24 }, (_, h) => (h < 8 ? 0 : random(4 * scale)))
        const prompts = hours.reduce((sum, n) => sum + n, 0)
        const first = new Date(at.getFullYear(), at.getMonth(), at.getDate(), 9, random(60))
        const [input, output, cacheRead, cacheWrite] = [
          random(90_000),
          random(200_000),
          random(9_000_000),
          random(400_000),
        ]
        out[key] = {
          branches: { [`feat/thing-${random(6)}`]: prompts, main: 3 },
          hours,
          models: { 'claude-haiku-4-5-20251001': random(5e5), 'claude-opus-4-6': random(5e6) },
          projects: { '/work/alpha': prompts, '/work/beta': random(20) },
          promptChars: { count: prompts, max: 900, sum: prompts * (40 + random(90)) },
          prompts,
          sessions: {
            [`s${back}`]: {
              first: first.getTime(),
              last: first.getTime() + random(3e7),
              prompts,
            },
          },
          tokens: {
            cacheRead,
            cacheWrite,
            input,
            output,
            total: input + output + cacheRead + cacheWrite,
          },
          turnMs: { count: 10, max: 90_000, sum: random(900_000) },
        }
      }
      return out
    }
    this.write('../usage-history.json', {
      tools: { claude: days(3), codex: days(1) },
      version: 2,
    })
    const counted: Record<string, object> = {}
    for (const day of Object.keys(days(1)).slice(-40)) {
      counted[day] = {
        keys: random(9000),
        longestRunMs: random(4e7),
        runsStarted: 1 + random(5),
        scrollLines: random(4000),
        snippetsFired: random(9),
        splitsHorizontal: random(4),
        splitsVertical: random(6),
        tabsOpened: random(20),
        uptimeMs: random(5e7),
        workspacesCreated: random(5),
      }
    }
    this.write('../usage-counters.json', { days: counted, version: 1 })
    this.write('../worktree-colors.json', { azure: 4, coral: 9, crimson: 2, teal: 1 })
    const quota = (tool: string, percent: number): object => ({
      fetchedAt: Date.now(),
      snapshot: {
        burnRatePerHour: null,
        costUSD: null,
        lastUpdated: new Date().toISOString(),
        percent,
        planTier: tool === 'claude' ? 'max20' : 'plus',
        resetAt: null,
        timeRemaining: '2h 10m',
        tokens: { cache: 0, input: 0, output: 0, total: 0 },
        tool,
        windows: [
          {
            kind: 'session',
            label: 'Session',
            pace: { delta: 12, label: '12% in deficit', rightText: null, stage: 'behind' },
            percent,
            resetAt: new Date(Date.now() + 7_800_000).toISOString(),
            timeRemaining: '2h 10m',
            windowSeconds: 18_000,
          },
          {
            kind: 'weekly',
            label: 'Weekly',
            pace: { delta: -9, label: '9% in reserve', rightText: null, stage: 'ahead' },
            percent: 91,
            resetAt: new Date(Date.now() + 200_000_000).toISOString(),
            timeRemaining: '2d 7h',
            windowSeconds: 604_800,
          },
        ],
      },
    })
    this.write('../../../.cache/aimux/ai-usage.json', {
      claude: quota('claude', 64),
      codex: quota('codex', 12),
    })
  }

  /** A release of the next version on this disk, packed the way a real one is. */
  release(): void {
    const machine = `${process.platform}-${process.arch}`
    const tools = join(import.meta.dir, '../release')
    const out = join(this.root, 'release')
    for (const args of [
      [join(tools, 'package.sh'), process.env.AIMUX_NEXT ?? '', machine, out],
      [join(tools, 'checksums.sh'), out],
    ]) {
      const run = Bun.spawnSync(args)
      if (run.exitCode !== 0) throw new Error(`${args.join(' ')}: ${run.stderr.toString()}`)
    }
    const name = `aimux-${machine}.tar.gz`
    const sum = readFileSync(join(out, 'SHA256SUMS'), 'utf8').split(' ')[0] ?? ''
    const url = `file://${join(out, name)}`
    writeFileSync(
      join(out, 'latest.json'),
      JSON.stringify({
        assets: [{ browser_download_url: url, digest: `sha256:${sum}`, name }],
        tag_name: 'v99.1.0',
      })
    )
    this.extra = {
      AIMUX_DISABLE_UPDATE_CHECK: '0',
      AIMUX_RELEASE_API: `file://${join(out, 'latest.json')}`,
    }
  }

  /** A history in the first project: `count` plain commits, then one of each kind worth seeing. */
  history(count: number): void {
    const now = Math.floor(Date.now() / 1000)
    const out: string[] = []
    let mark = 0
    const commit = (
      subject: string,
      files: string[],
      more: { from?: number; merge?: number } = {}
    ): number => {
      mark++
      const at = now - 6000 - (count + 12 - mark) * 40_000
      const who = `Zoé Durand <z@b.c> ${at} +0100`
      out.push(`commit refs/heads/main`, `mark :${mark}`, `author ${who}`, `committer ${who}`)
      out.push(`data ${Buffer.byteLength(subject)}`, subject)
      const from = more.from ?? mark - 1
      if (from > 0) out.push(`from :${from}`)
      if (more.merge !== undefined) out.push(`merge :${more.merge}`)
      out.push(...files, '')
      return mark
    }
    const file = (path: string, text: string): string =>
      `M 100644 inline ${path}\ndata ${Buffer.byteLength(text)}\n${text}`
    const numbered = (n: number): string =>
      Array.from({ length: n }, (_, i) => `line ${i}\n`).join('')
    for (let i = 1; i <= count; i++) commit(`Change ${i}`, [file('notes.txt', `${i}\n`)])
    const base = commit('Add a long list', [file('src/deep/down/list.txt', numbered(120))])
    const side = commit('Work on the side', [file('side.txt', 'side\n')])
    commit('Keep going', [file('notes.txt', 'on\n')], { from: base })
    commit("Merge branch 'side'", [file('side.txt', 'side\n')], { merge: side })
    commit('Rename the list', ['R src/deep/down/list.txt src/list.txt'])
    commit('Add a picture', [file('dot.png', '\u0000\u0001\u0002binary\u0000')])
    commit('Ajoute un café 日本語 👍', [file('café/日本語.txt', 'é\n')])
    commit('Only take away', [file('src/list.txt', numbered(20))])
    commit(
      'Explain at length why this one commit needed a subject far longer than half of any terminal',
      [file('notes.txt', numbered(9)), file('src/list.txt', numbered(40))]
    )
    commit('Say more\n\nA body of two paragraphs.\n\nThe second one is here.', [
      file('a.txt', 'a\n'),
      ...Array.from({ length: 30 }, (_, i) => file(`many/file-${i}.txt`, numbered(i + 1))),
    ])
    const cwd = join(this.root, 'w')
    const run = (args: string[], stdin = ''): void => {
      const done = Bun.spawnSync(['git', ...args], {
        cwd,
        env: this.env(),
        stdin: Buffer.from(stdin),
      })
      if (done.exitCode !== 0) throw new Error(`git ${args.join(' ')}: ${done.stderr.toString()}`)
    }
    run(['fast-import', '--quiet', '--force'], out.join('\n'))
    run(['reset', '-q', '--hard', 'main'])
  }

  /** The example plugin the git log comes from, for the side that runs plugins. */
  gitlog(config: object = {}): void {
    const path = join(import.meta.dir, '../../examples/plugins/gitlog')
    this.write('aimux-plugins.json', {
      plugins: [{ config, enabled: true, id: 'aimux-examples.gitlog', path, source: 'link' }],
      version: 1,
    })
  }

  /** What Claude prints of an edit when it leaves the colours to others. */
  code(): void {
    const added = '\x1b[48;2;20;60;30m'
    const gone = '\x1b[48;2;70;20;30m'
    const lines = [
      '\x1b[2J\x1b[H⏺ Update(src/some/file.ts)',
      '  ⎿  Updated with 2 additions',
      '       1  import { a } from "b"',
      `       2 ${gone}- const old = 1 // number\x1b[0m`,
      `       2 ${added}+ export function added(x: number): string {\x1b[0m`,
      `       3 ${added}+   return \`text \${x}\`\x1b[0m`,
      '       4  }',
      '',
      '⏺ Read(tool.py)',
      '    10  def f(self):',
      '    11      return "é" # done',
      'plain words, 12 of them',
      '',
    ]
    writeFileSync(join(this.root, 'code'), lines.join('\r\n'))
  }

  /** A sprite of the user's own, in place of the shipped one. */
  sprite(): void {
    for (const tool of ['magick', 'convert']) {
      const path = Bun.which(tool)
      if (path === null) continue
      writeFileSync(join(this.root, 'bin', tool), `#!/bin/sh\nexec ${path} "$@"\n`, { mode: 0o755 })
    }
    const dir = join(this.config, 'sprites')
    mkdirSync(dir, { recursive: true })
    const shipped = join(import.meta.dir, '../assets/sprites/working@150')
    const made = Bun.spawnSync([
      'magick',
      '-delay',
      '40',
      join(shipped, '0.png'),
      join(shipped, '1.png'),
      join(dir, 'waiting.gif'),
    ])
    if (made.exitCode !== 0) say(`no GIF was made: ${made.stderr.toString()}`)
    writeFileSync(join(dir, 'notes.txt'), 'not a sprite')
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
          cols: this.cols,
          data: (_t: unknown, data: Uint8Array) => {
            this.last = Date.now()
            this.output += data.length
            const text = Buffer.from(data).toString('latin1')
            this.answer(text)
            this.track(text)
            this.term.write(data)
          },
          rows: this.rows,
        },
      } as unknown as Parameters<typeof Bun.spawn>[1]
    )
    this.child = child
    void (async () => {
      await child.exited
      this.exited = true
    })()
  }

  /** Follows the pictures the terminal was told to show: where each starts and the cells it takes. */
  private track(text: string): void {
    const all = this.cut + text
    // eslint-disable-next-line no-control-regex
    const re = /\x1b\[(\d+);(\d+)H|\x1b_G([^;\x1b]*)(?:;[^\x1b]*)?\x1b\\/g
    let end = 0
    for (const m of all.matchAll(re)) {
      end = m.index + m[0].length
      if (m[3] === undefined) {
        this.at = `${m[2]},${m[1]}`
        continue
      }
      const f = new Map(m[3].split(',').map((kv) => kv.split('=') as [string, string]))
      const id = f.get('i') ?? ''
      if (f.get('a') === 'd') this.shown.delete(id)
      if (f.get('a') === 'p' && !f.has('U'))
        this.shown.set(id, `${this.at} ${f.get('c') ?? '-'}x${f.get('r') ?? '-'}`)
    }
    this.cut = all.slice(Math.max(end, all.lastIndexOf('\x1b'))).slice(-9000)
  }

  /** The pictures on the screen now. */
  pictures(): string {
    return [...this.shown.values()].toSorted().join(' | ')
  }

  /** Answers the questions in what the program wrote, the way Ghostty does. */
  private answer(text: string): void {
    const all = this.asked + text
    const re =
      // eslint-disable-next-line no-control-regex
      /\x1b\[>0?q|\x1b\[c|\x1b\[6n|\x1b\[\?u|\x1b\[14t|\x1b\[16t|\x1b_Gi=(\d+)[^;]*a=q[^\x1b]*\x1b\\|\x1b\[\?(\d+)\$p|\x1b\]4;(\d+);\?(?:\x07|\x1b\\)|\x1b\]1([012]);\?(?:\x07|\x1b\\)/g
    let end = 0
    for (const m of all.matchAll(re)) {
      end = m.index + m[0].length
      const q = m[0]
      if (m[1] !== undefined) this.keys(`\x1b_Gi=${m[1]};OK\x1b\\`)
      else if (q.includes('q')) this.keys('\x1bP>|ghostty 1.2.3\x1b\\')
      else if (q === '\x1b[c') this.keys('\x1b[?62;22;52c')
      else if (q === '\x1b[6n') this.keys('\x1b[1;1R')
      else if (q === '\x1b[?u') this.keys('\x1b[?0u')
      else if (q === '\x1b[14t' && !this.measured) {
        // Asked again after a resize, where the old UI lets the answer through to the program.
        this.measured = true
        this.keys(`\x1b[4;${this.rows * 20};${this.cols * 10}t`)
      } else if (q === '\x1b[16t') this.keys('\x1b[6;20;10t')
      else if (m[2] !== undefined) this.keys(`\x1b[?${m[2]};2$y`)
      else if (m[3] !== undefined) {
        const v = Number(m[3]).toString(16).padStart(2, '0')
        this.keys(`\x1b]4;${m[3]};rgb:${v}${v}/${v}${v}/${v}${v}\x1b\\`)
      } else if (m[4] !== undefined)
        this.keys(`\x1b]1${m[4]};rgb:${m[4] === '1' ? '1010/2020/3030' : 'd0d0/d0d0/d0d0'}\x1b\\`)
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

  /** Presses one key after the other, as a person does. */
  async tap(all: string): Promise<void> {
    for (const key of all) {
      this.keys(key)
      await Bun.sleep(60)
    }
  }

  /** Runs git in the first project's repository. */
  /** What git says of the project, for a check of what the UI left there. */
  gitSays(...args: string[]): string {
    const run = Bun.spawnSync(['git', ...args], { cwd: join(this.root, 'w'), env: this.env() })
    return run.stdout.toString().trim()
  }

  git(...a: string[]): void {
    const date = '2026-01-02T00:00:00Z'
    const env = { ...this.env(), GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }
    const done = Bun.spawnSync(['git', ...a], { cwd: join(this.root, 'w'), env })
    if (done.exitCode !== 0) throw new Error(`git ${a.join(' ')}: ${done.stderr.toString()}`)
  }

  /** Puts a git that only says `why` in front of the real one; without it, takes it away. */
  breakGit(why?: string): void {
    const path = join(this.root, 'bin', 'git')
    if (why === undefined) rmSync(path)
    else writeFileSync(path, `#!/bin/sh\necho "${why}" >&2\nexit 128\n`, { mode: 0o755 })
  }

  /** The first project is no repository any more. */
  unrepo(): void {
    renameSync(join(this.root, 'w', '.git'), join(this.root, 'was-git'))
  }

  put(file: string, text: string | Uint8Array): void {
    mkdirSync(join(this.root, 'w', file, '..'), { recursive: true })
    writeFileSync(join(this.root, 'w', file), text)
  }

  /** Changes of every kind in the first project: two commits ahead, staged, unstaged and new files. */
  fill(): void {
    const code = Array.from({ length: 90 }, (_, i) => `export const n${i} = ${i} // number ${i}`)
    this.put('src/lib/code.ts', `${code.join('\n')}\n`)
    this.put('src/lib/deep/only/here.ts', 'const a = 1\n')
    this.put('src/gone.ts', 'const gone = true\n')
    this.put('src/old-name.ts', 'const one = 1\nconst two = 2\nconst three = 3\nconst four = 4\n')
    this.put('README.md', README_OLD)
    this.put('data.bin', new Uint8Array([0, 1, 2, 3, 0, 255]))
    this.git('add', '.')
    this.git('commit', '-qm', 'second')
    this.git('update-ref', 'refs/remotes/origin/main', 'HEAD~1')
    this.git('config', 'branch.main.remote', 'origin')
    this.git('config', 'branch.main.merge', 'refs/heads/main')
    this.git('config', 'remote.origin.url', join(this.root, 'nowhere'))
    this.git('config', 'remote.origin.fetch', '+refs/heads/*:refs/remotes/origin/*')
    code[4] = "export const n4 = 'a string that is changed' // number four"
    code.splice(40, 3, 'export function added(x: number): string {', '\treturn `${x}`', '}')
    code.push('// the end')
    this.put('src/lib/code.ts', `${code.join('\n')}\n`)
    this.put('README.md', README_NEW)
    this.put('data.bin', new Uint8Array([0, 9, 9, 9, 0, 255, 7]))
    this.git('mv', 'src/old-name.ts', 'src/new-name.ts')
    this.git('rm', '-q', 'src/gone.ts')
    this.put('src/lib/deep/only/here.ts', 'const a = 2\nconst b = 3\n')
    this.git('add', 'src/lib/deep')
    this.put('src/fresh.ts', `const long = '${'wide '.repeat(40)}'\nexport default long\n`)
    this.put('notes/todo.txt', 'écrire à 日本語\n')
  }

  /** Two repositories inside the project's, one of them without changes. */
  nest(): void {
    for (const name of ['one', 'two']) {
      const dir = join(this.root, 'w', name)
      mkdirSync(dir)
      const git = (...a: string[]): void => {
        Bun.spawnSync(['git', ...a], { cwd: dir, env: this.env() })
      }
      git('init', '-qb', 'trunk')
      writeFileSync(join(dir, 'a.txt'), 'a\nb\n')
      git('add', '.')
      git('commit', '-qm', 'first')
      if (name === 'one') {
        writeFileSync(join(dir, 'a.txt'), 'a\nc\n')
        writeFileSync(join(dir, 'new.txt'), 'n\n')
      }
    }
    this.put('top.txt', 'top\n')
  }

  /** A repository of pictures: changed, new and deleted ones, a PDF, and a page that shows one. */
  paint(): void {
    const own = join(import.meta.dir, '..', '..', 'assets', 'demo-images')
    const file = (name: string): Uint8Array => readFileSync(join(own, name))
    for (const tool of ['pdftoppm', 'pdfinfo', 'pdftotext']) {
      const path = Bun.which(tool)
      if (path !== null) symlinkSync(path, join(this.root, 'bin', tool))
    }
    this.put('a.png', file('square-red.png'))
    this.put('gone.jpg', file('square-blue.jpg'))
    this.put('paper.pdf', pdf(['one', 'two', 'three', 'four']))
    this.put('page.md', '# Page\n')
    this.git('add', '.')
    this.git('commit', '-qm', 'pictures')
    this.put('a.png', readFileSync(join(own, '..', '..', 'blood/assets/sprites/working@150/1.png')))
    this.git('rm', '-q', 'gone.jpg')
    this.put('new.jpg', file('square-blue.jpg'))
    this.put('vector.svg', file('vector.svg'))
    this.put('broken.png', 'this is no image')
    this.put('paper.pdf', pdf(['one', 'zwei', 'drei', 'four', 'five']))
    this.put('page.md', '# Page\n\nBefore.\n\n![a square](a.png)\n\nAfter.\n')
  }

  /** Puts a `gh` that knows one pull request in reach. */
  hub(state: 'broken' | 'merged' | 'open'): void {
    const checks = [
      ['build', 'CI', 'COMPLETED', 'SUCCESS'],
      ['lint', 'CI', 'COMPLETED', 'FAILURE'],
      ['deploy', 'Release', 'COMPLETED', 'SKIPPED'],
    ].map(([name, workflowName, status, conclusion]) => ({
      __typename: 'CheckRun',
      completedAt: '2026-01-01T00:01:12Z',
      conclusion,
      detailsUrl: `https://example.com/${name}`,
      name,
      startedAt: '2026-01-01T00:00:00Z',
      status,
      workflowName,
    }))
    const pr = {
      additions: 12,
      baseRefName: 'dev',
      body: 'Adds the thing.\n\n- one\n- two\n- three\n- four\n- five\n- six\n',
      changedFiles: 3,
      deletions: 4,
      headRefName: 'main',
      isDraft: false,
      mergeable: 'MERGEABLE',
      mergeStateStatus: 'UNSTABLE',
      number: 42,
      reviewDecision: '',
      state: state === 'merged' ? 'MERGED' : 'OPEN',
      statusCheckRollup: checks,
      title: 'Add the thing that everyone has been waiting for',
      url: 'https://example.com/pull/42',
    }
    writeFileSync(
      join(this.root, 'bin', 'gh'),
      `#!/bin/sh
echo "$*" >> ${this.root}/asked
case "$1 $2" in
  "pr view") ${state === 'broken' ? 'echo "HTTP 401: Bad credentials" >&2; exit 1' : `cat ${this.root}/pr.json`} ;;
  "repo view") echo '{"mergeCommitAllowed":true,"squashMergeAllowed":true,"rebaseMergeAllowed":true}' ;;
  "auth status") printf 'github.com\\n  ✓ Logged in to github.com account ada (keyring)\\n  - Active account: true\\n\\n  ✓ Logged in to github.com account bob (keyring)\\n  - Active account: false\\n' ;;
esac
`,
      { mode: 0o755 }
    )
    writeFileSync(join(this.root, 'pr.json'), JSON.stringify(pr))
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
      for (let x = 0; x < this.cols; x++) {
        const c = line?.getCell(x)
        const text = c?.getChars() ?? ''
        const bg = colour(c?.getBgColor(), c?.isBgRGB(), c?.isBgDefault())
        // The old scroll bar's thumb depends on what the list showed before, so it is left out.
        const blank = text === '' || bg === '252527'
        // The two run on clocks of their own: which animation counts, not which frame of it.
        const frame = (c?.getFgColor() ?? 0) - 0x100000
        const sprite = ['done', 'done', 'idle', 'idle', 'waiting', 'waiting'][frame] ?? 'working'
        const fg = text.startsWith('\u{10eeee}')
          ? sprite
          : colour(c?.getFgColor(), c?.isFgRGB(), c?.isFgDefault())
        row.push({
          look: `${fg}/${bg}`,
          text: blank && c?.getWidth() !== 0 ? ' ' : text,
        })
      }
      out.push(row)
    }
    return out
  }

  underlined(x: number, y: number): boolean {
    const buffer = this.term.buffer.active
    return (
      buffer
        .getLine(buffer.baseY + y)
        ?.getCell(x)
        ?.isUnderline() !== 0
    )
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
    if (this.text().some((l) => l.includes(text))) return true
    // As it stands on the screen, version and all.
    return this.screen().some((r) =>
      r
        .map((c) => c.text)
        .join('')
        .includes(text)
    )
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
