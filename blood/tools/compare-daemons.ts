// Runs one scenario against the TypeScript daemon and the Blood one, each with its own terminal
// manager and its own throwaway home, over the raw protocol, and compares every answer and event.
//   bun blood/tools/compare-daemons.ts BINARY [ts|blood]     (one side only prints what it saw)
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { connect, type Socket } from 'node:net'
import { join, resolve } from 'node:path'

const binary = process.argv[2] === undefined ? undefined : resolve(process.argv[2])
if (binary === undefined) throw new Error('usage: compare-daemons.ts BINARY [ts|blood]')
const only = process.argv[3]
const entry = join(import.meta.dir, '..', '..', 'src', 'index.tsx')

type Json = Record<string, unknown>
interface Message {
  id?: string
  type: string
  payload: Json
}

const log = (line: string): boolean => process.stdout.write(`${line}\n`)

async function until(what: string, ok: () => boolean, ms = 8000): Promise<void> {
  const end = Date.now() + ms
  while (!ok()) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`)
    await Bun.sleep(10)
  }
}

/** A client that shows what is on the wire, unparsed by any code under test. */
class Raw {
  readonly events: Message[] = []
  private readonly answers = new Map<string, (m: Message) => void>()
  private buffer = Buffer.alloc(0)
  private nextId = 0
  closed = false

  private constructor(private readonly socket: Socket) {
    socket.on('data', (chunk: Buffer) => {
      this.buffer = Buffer.concat([this.buffer, chunk])
      this.drain()
    })
    socket.on('close', () => (this.closed = true))
    socket.on('error', () => (this.closed = true))
  }

  static async open(path: string): Promise<Raw> {
    return new Promise((resolve, reject) => {
      const socket = connect(path, () => resolve(new Raw(socket)))
      socket.once('error', reject)
    })
  }

  private drain(): void {
    for (;;) {
      const newline = this.buffer.indexOf(10)
      if (newline < 0) return
      const length = Number(this.buffer.subarray(0, newline).toString())
      if (this.buffer.length < newline + 1 + length) return
      const body = this.buffer.subarray(newline + 1, newline + 1 + length).toString()
      this.buffer = this.buffer.subarray(newline + 1 + length)
      const message = JSON.parse(body) as Message
      if (message.id === undefined) this.events.push(message)
      else this.settle(message.id, message)
    }
  }

  readonly strays: Message[] = []

  /** The TypeScript daemon answers a request it cannot read under an id nobody asked with. */
  private settle(id: string, message: Message): void {
    const known = this.answers.has(id) ? id : [...this.answers.keys()][0]
    if (known === undefined) this.strays.push(message)
    else this.answers.get(known)?.(message)
    this.answers.delete(known ?? '')
  }

  text(body: string): void {
    this.socket.write(`${Buffer.byteLength(body)}\n${body}`)
  }

  async ask(type: string, payload?: unknown): Promise<Message> {
    const id = `q${this.nextId++}`
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no answer to ${type}`)), 12_000)
      this.answers.set(id, (m) => {
        clearTimeout(timer)
        resolve({ payload: m.payload, type: m.type })
      })
      this.text(JSON.stringify({ id, payload, type }))
    })
  }

  async hello(): Promise<Message> {
    return this.ask('hello', { maxVersion: 19, minVersion: 17 })
  }

  has(type: string, match: Json = {}): boolean {
    return this.events.some(
      (e) =>
        e.type === type && Object.entries(match).every(([k, v]) => Bun.deepEquals(e.payload[k], v))
    )
  }

  close(): void {
    this.socket.destroy()
  }
}

/** Every event but the screens, whose number depends on timing. */
const quiet = (events: Message[]): Message[] => events.filter((e) => e.type !== 'tabRender')
/** What assistants do arrives on a clock of its own, so its place among the rest means nothing. */
const statusNames = ['tabStatus', 'projectStatus', 'tabTurnComplete', 'tabQuestion']
const isStatus = (e: Message): boolean => {
  const name = e.type === 'pluginEvent' ? ((e.payload.payload as Json).event as string) : ''
  return (
    statusNames.includes(e.type) ||
    /^(tab:(status|turnComplete|question)|project:status)$/.test(name)
  )
}

function lastScreen(events: Message[], tab: string): string[] {
  const render = events.findLast((e) => e.type === 'tabRender' && e.payload.tabId === tab)
  if (!render) return []
  const { lines } = render.payload.viewport as { lines: { spans: { text: string }[] }[] }
  return lines
    .map((l) =>
      l.spans
        .map((s) => s.text)
        .join('')
        .trimEnd()
    )
    .filter((l) => l !== '')
}

const screenHeight = (events: Message[]): number => {
  const viewport = events.findLast((e) => e.type === 'tabRender')?.payload.viewport
  return (viewport as { lines: unknown[] } | undefined)?.lines.length ?? 0
}

// Kept in a file: Bun escapes what is not ASCII in a raw template.
const claudeScript = [
  "printf '\\033[2J\\033[H✱ Thinking… (esc to interrupt)\\r\\n'; read a",
  "printf '\\033[2J\\033[HDo you want to edit foo.ts?\\r\\n❯ 1. Yes\\r\\n  2. No\\r\\n'; read a",
  "printf '\\033[2J\\033[H● Done.\\r\\n❯ \\r\\n'; read a",
].join('\n')

/** A look that came before the program drew anything finds it idle, which is chance. */
const fromFirstWork = (events: Message[]): Message[] =>
  events.slice(events.findIndex((e) => JSON.stringify(e).includes('"working"')))

const byTab = (a: Message, b: Message): number =>
  `${String(a.payload.tabId)} ${a.type}`.localeCompare(`${String(b.payload.tabId)} ${b.type}`)

async function scenario(command: string[]): Promise<Json> {
  const root = mkdtempSync('/tmp/axc-')
  const home = join(root, 'h')
  const run = join(root, 'r')
  const bin = join(root, 'bin')
  const work = join(root, 'w')
  for (const dir of [home, run, bin, work]) mkdirSync(dir)
  // Naming a tab asks its assistant, which must not be the real one. This Codex always fails.
  const asked = join(root, 'asked')
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\necho "**Title:** Cache Bug Hunt."\n', {
    mode: 0o755,
  })
  writeFileSync(join(bin, 'codex'), `#!/bin/sh\necho x >> ${asked}\nexit 1\n`, { mode: 0o755 })
  // A program of its own: a tab whose command is a shell is never seen working.
  writeFileSync(join(work, 'agent'), `#!/bin/sh\n${claudeScript}\n`, { mode: 0o755 })
  const env = {
    AIMUX_PROFILE: 'cmp',
    AIMUX_TM_IDLE_EXIT_MS: '1500',
    HOME: home,
    PATH: `${bin}:${join(process.execPath, '..')}:/usr/bin:/bin:/usr/sbin`,
    SHELL: '/bin/sh',
    TERM: 'xterm-256color',
    XDG_RUNTIME_DIR: run,
  }
  const dir = join(run, 'aimux-cmp')
  const socket = join(dir, 'daemon.sock')
  const seen: Json = {}
  const clients: Raw[] = []
  const open = async (): Promise<Raw> => {
    const c = await Raw.open(socket)
    clients.push(c)
    return c
  }
  const start = async (): Promise<Bun.Subprocess> => {
    const child = Bun.spawn(command, { cwd: work, env, stderr: 'inherit', stdout: 'ignore' })
    await until('the daemon', () => existsSync(join(dir, 'daemon.pid')) && existsSync(socket))
    return child
  }
  const catalog = (): Json =>
    JSON.parse(
      readFileSync(join(home, '.config', 'aimux', 'cmp', 'aimux-projects.json'), 'utf8')
    ) as Json
  let daemon = await start()
  try {
    seen.files = ['daemon.sock', 'daemon.pid', 'daemon.version', 'claude-hook.url'].map(
      (f) => `${f} ${(statSync(join(dir, f)).mode & 0o777).toString(8)}`
    )
    const second = Bun.spawnSync(command, { env, stderr: 'pipe' })
    seen.second = [second.exitCode, second.stderr.toString().replace(String(daemon.pid), 'PID')]

    // Before any handshake
    const a = await open()
    const strange: Message[] = []
    for (const [type, payload] of [
      ['ping', {}],
      ['listTabs', { projectId: 'p' }],
      ['attach', { cols: 80, projectId: 'p', protocolVersion: 19, rows: 24 }],
      ['write', { data: 'x', tabId: 't' }],
      ['disposeAll', {}],
      ['nonsense', {}],
      ['ping', undefined],
      ['scroll', { deltaLines: 'x', tabId: 't' }],
      ['hello', { maxVersion: 16, minVersion: 1 }],
      ['hello', { maxVersion: 18, minVersion: 1 }],
      ['attach', { cols: 80, projectId: 'p', protocolVersion: 19, rows: 24 }],
      ['write', { data: 'x', tabId: 't' }],
      ['disposeAll', {}],
      ['hello', { maxVersion: 40, minVersion: 1 }],
    ] as const) {
      strange.push(await a.ask(type, payload))
    }
    seen.handshake = strange

    // Commands with no UI around
    const thin = await open()
    const follower = await open()
    await thin.hello()
    seen.subscribe = await follower.ask('pluginRequest', {
      pluginId: 'aimux',
      verb: 'events:subscribe',
    })
    seen.askNobody = await thin.ask('pluginRequest', {
      payload: {},
      pluginId: 'aimux',
      verb: 'ui:state',
    })
    const headless: Message[] = []
    headless.push(await thin.ask('createProject', { name: 'One', projectPath: work, switch: true }))
    headless.push(await thin.ask('createProject', { name: 'Two' }))
    seen.catalogCreated = catalog()
    const [one, two] = (catalog().projects as { id: string }[]).map((p) => p.id) as [string, string]
    headless.push(await thin.ask('switchProject', { targetProjectId: two }))
    headless.push(await thin.ask('switchProject', { targetProjectId: 'nope' }))
    const workspace = {
      createdAt: 'a',
      createdByAimux: false,
      id: 'ws1',
      name: 'side',
      path: work,
      repoRoot: work,
      source: 'external',
      unknownToUs: { kept: [1] },
      updatedAt: 'b',
    }
    headless.push(await thin.ask('addWorkspaceRecord', { projectId: one, workspace }))
    headless.push(await thin.ask('addWorkspaceRecord', { projectId: one, workspace }))
    headless.push(await thin.ask('addWorkspaceRecord', { projectId: 'nope', workspace }))
    headless.push(await thin.ask('addWorkspaceRecord', { projectId: one, workspace: { id: 'x' } }))
    headless.push(await thin.ask('removeWorkspaceRecord', { projectId: one, workspaceId: 'nope' }))
    seen.catalogWorkspace = catalog()

    headless.push(
      await thin.ask('createTab', {
        assistant: 'terminal',
        cols: 0,
        command: 'sh',
        rows: 0,
        tabId: 'z',
        title: 'z',
      })
    )
    seen.thinAttach = await thin.ask('attach', {
      cols: 5,
      projectId: one,
      protocolVersion: 19,
      rows: 5,
      thin: true,
    })
    const tab = (tabId: string, script: string, more: Json = {}): Json => ({
      args: ['-c', script],
      assistant: 'terminal',
      cols: 0,
      command: '/bin/sh',
      rows: 0,
      tabId,
      title: tabId,
      ...more,
    })
    headless.push(
      await thin.ask(
        'createTab',
        tab(
          'size',
          'stty size; echo "$AIMUX_PANE_ID"; test -f "$AIMUX_HOOK_URL_FILE" && echo hooked; exec cat',
          { workspaceId: 'ws1' }
        )
      )
    )
    await until('size', () => lastScreen(thin.events, 'size').includes('hooked'))
    seen.sizeScreen = lastScreen(thin.events, 'size')
    headless.push(await thin.ask('removeWorkspaceRecord', { projectId: one, workspaceId: 'ws1' }))
    seen.afterSweep = await thin.ask('listTabs', { projectId: one })
    headless.push(await thin.ask('closeProject', { targetProjectId: two }))
    headless.push(await thin.ask('closeProject', { targetProjectId: two }))
    seen.catalogClosed = catalog()
    seen.headless = headless
    seen.thinEvents = quiet(thin.events).filter((e) => !isStatus(e))

    // With a UI
    const ui = await open()
    seen.hello = await ui.hello()
    const snapshot = {
      activeTabId: 'old',
      savedAt: 'x',
      sidebar: { visible: true, width: 20 },
      tabs: [
        {
          assistant: 'claude',
          buffer: '',
          command: 'claude',
          id: 'old',
          status: 'running',
          terminalModes: {
            alternateScrollMode: false,
            bracketedPasteMode: false,
            isAlternateBuffer: false,
            mouseTrackingMode: 'none',
            sendFocusMode: false,
          },
          title: 'Old',
        },
      ],
      version: 1,
    }
    seen.uiAttach = await ui.ask('attach', {
      cols: 90,
      projectId: one,
      projectSnapshot: snapshot,
      protocolVersion: 19,
      rows: 20,
    })
    const w: Message[] = []
    w.push(await ui.ask('createTab', tab('bee', 'stty size; exec cat', { workerName: 'bee' })))
    w.push(await ui.ask('createTab', tab('bee2', 'cat', { workerName: 'bee' })))
    w.push(await ui.ask('createTab', tab('bad', '', { args: [], command: '/no/such/program' })))
    await until(
      'bad',
      () => ui.has('tabError', { tabId: 'bad' }) || ui.has('tabExit', { tabId: 'bad' })
    )
    w.push(await ui.ask('closeTab', { tabId: 'bad' }))
    await until('bee', () => lastScreen(ui.events, 'bee').length > 0)
    seen.uiSize = lastScreen(ui.events, 'bee')
    w.push(await ui.ask('write', { data: 'héllo there you\r', tabId: 'bee' }))
    w.push(await ui.ask('write', { data: 'x', tabId: 'ghost' }))
    await until('echo', () => lastScreen(ui.events, 'bee').includes('héllo there you'))
    seen.echo = ui.events.findLast((e) => e.type === 'tabRender' && e.payload.tabId === 'bee')
    w.push(await ui.ask('renameTab', { tabId: 'bee', title: '  Queen  ' }))
    w.push(await ui.ask('renameTab', { tabId: 'ghost', title: 'x' }))
    w.push(await ui.ask('renameTab', { tabId: 'bee', title: '  ' }))
    w.push(await ui.ask('setActiveTab', { tabId: 'bee' }))
    w.push(await ui.ask('resizeTab', { cols: 70, rows: 10, tabId: 'bee' }))
    await until('resize', () => screenHeight(ui.events) === 10)
    w.push(await ui.ask('scroll', { deltaLines: -3, tabId: 'bee' }))
    w.push(await ui.ask('scrollToBottom', { tabId: 'bee' }))
    w.push(await ui.ask('resizeClient', { cols: 100, rows: 25 }))
    // The screens are looked at twice a second; everything below waits for its tab's first look.
    await until('a look', () => ui.has('tabStatus', { tabId: 'bee' }))
    seen.list = await ui.ask('listTabs', { projectId: one })
    seen.listOther = await ui.ask('listTabs', { projectId: 'other' })
    w.push(await ui.ask('createTab', tab('exits', 'read a; exit 3')))
    await until('a look', () => ui.has('tabStatus', { tabId: 'exits' }))
    w.push(await ui.ask('write', { data: '\r', tabId: 'exits' }))
    await until('exit', () => ui.has('tabExit', { tabId: 'exits' }))

    // Naming
    w.push(
      await ui.ask(
        'createTab',
        tab('name', 'exec cat', { assistant: 'claude', autoRenameCandidate: true })
      )
    )
    w.push(await ui.ask('write', { data: 'yes\r', tabId: 'name' }))
    w.push(await ui.ask('write', { data: 'please fix the cachf\x7fe bug\r', tabId: 'name' }))
    await until('the title', () => ui.has('tabMetadataUpdated', { tabId: 'name' }), 9000)
    w.push(await ui.ask('closeTab', { tabId: 'name' }))

    const failing = tab('fails', 'exec cat', { assistant: 'codex', autoRenameCandidate: true })
    w.push(await ui.ask('createTab', failing))
    for (const [i, prompt] of [
      'can you rework the parser',
      'and the lexer too',
      'then ship the whole thing',
    ].entries()) {
      w.push(await ui.ask('write', { data: `${prompt}\r`, tabId: 'fails' }))
      await until(
        'a question',
        () => existsSync(asked) && readFileSync(asked, 'utf8').length > i * 2
      )
      await Bun.sleep(200)
    }
    await until('the plain title', () => ui.has('tabMetadataUpdated', { tabId: 'fails' }))
    w.push(await ui.ask('closeTab', { tabId: 'fails' }))

    // Relays
    const relays: Message[] = []
    relays.push(
      await thin.ask('createProject', { name: 'Three', projectPath: work, switch: false })
    )
    relays.push(await thin.ask('switchProject', { targetProjectId: one }))
    relays.push(await thin.ask('switchProject', { targetProjectId: 'nope' }))
    relays.push(await thin.ask('closeProject', { targetProjectId: one }))
    relays.push(await thin.ask('addWorkspaceRecord', { projectId: one, workspace }))
    relays.push(await thin.ask('removeWorkspaceRecord', { projectId: one, workspaceId: 'ws1' }))
    relays.push(await ui.ask('announceProjectSwitched', { projectId: one }))
    const reply = thin.ask('pluginRequest', {
      payload: { q: 1 },
      pluginId: 'aimux',
      verb: 'action:run',
    })
    await until('the question', () => ui.has('pluginEvent', { verb: 'action:run' }))
    const question = ui.events.findLast((e) => e.type === 'pluginEvent')?.payload.payload as Json
    seen.question = question.payload
    relays.push(
      await ui.ask('pluginRequest', {
        payload: { __call: question.__call, ok: true, result: { done: true } },
        pluginId: 'aimux',
        verb: '__reply',
      })
    )
    relays.push(await reply)
    seen.relays = relays
    seen.catalogRelayed = catalog()

    // What an assistant does
    seen.beforeAssistant = ui.events
      .filter(isStatus)
      .filter(
        (e) =>
          e.payload.tabId !== 'old' &&
          e.payload.tabId !== undefined &&
          !['name', 'fails'].includes(e.payload.tabId as string)
      )
      .toSorted(byTab)
    const from = ui.events.length
    const followedFrom = follower.events.length
    w.push(
      await ui.ask(
        'createTab',
        tab('agent', '', { args: [], assistant: 'claude', command: join(work, 'agent') })
      )
    )
    await until('working', () => ui.has('tabStatus', { status: 'working', tabId: 'agent' }))
    await ui.ask('write', { data: '\r', tabId: 'agent' })
    await until('question', () => ui.has('tabQuestion', { tabId: 'agent' }))
    await ui.ask('write', { data: '\r', tabId: 'agent' })
    await until('turn', () => ui.has('tabTurnComplete', { tabId: 'agent' }))
    const hook = async (body: unknown, path = ''): Promise<string> => {
      const url = readFileSync(join(dir, 'claude-hook.url'), 'utf8')
      const r = await fetch(path === '' ? url : new URL(path, url), {
        body: typeof body === 'string' ? body : JSON.stringify(body),
        method: 'POST',
      })
      return `${r.status} ${await r.text()}`
    }
    const doors = [
      await hook('nope'),
      await hook([1]),
      await hook({ hook_event_name: 'Stop' }),
      await hook({}, '/hook/other'),
    ]
    const curl = Bun.spawnSync([
      'curl',
      '-fsS',
      '-m',
      '2',
      '-X',
      'POST',
      '-H',
      'Content-Type: application/json',
      '--data-raw',
      JSON.stringify({
        aimuxPaneId: 'agent',
        hook_event_name: 'UserPromptSubmit',
        prompt: `do it all ${'x'.repeat(3000)}`,
      }),
      readFileSync(join(dir, 'claude-hook.url'), 'utf8'),
    ])
    doors.push(curl.stdout.toString())
    const mark = ui.events.length
    await until('the hook', () =>
      ui.events
        .slice(mark - 1)
        .some((e) => e.type === 'tabStatus' && e.payload.status === 'working')
    )
    doors.push(
      await hook({ aimuxPaneId: 'agent', hook_event_name: 'Stop', parent_tool_use_id: 'sub' })
    )
    doors.push(await hook({ aimuxPaneId: 'agent', hook_event_name: 'Stop' }))
    await until(
      'idle again',
      () => ui.events.filter((e) => e.type === 'tabTurnComplete').length > 1
    )
    await ui.ask('write', { data: 'typed after a hook\r', tabId: 'agent' })
    await until('the end', () => ui.has('tabExit', { tabId: 'agent' }))
    await Bun.sleep(600)
    seen.doors = doors
    seen.assistant = fromFirstWork(ui.events.slice(from).filter(isStatus))
    seen.followedAssistant = fromFirstWork(follower.events.slice(followedFrom).filter(isStatus))
    seen.ui = w
    seen.uiEvents = quiet(ui.events).filter((e) => !isStatus(e))
    seen.followed = follower.events.filter((e) => !isStatus(e))

    // The daemon restarts; the tabs do not
    for (const c of clients) c.close()
    daemon.kill('SIGTERM')
    seen.exitCode = await daemon.exited
    seen.left = ['daemon.sock', 'daemon.pid', 'daemon.version', 'claude-hook.url'].filter((f) =>
      existsSync(join(dir, f))
    )
    daemon = await start()
    const again = await open()
    await again.hello()
    seen.reattach = await again.ask('attach', {
      cols: 90,
      projectId: one,
      projectSnapshot: snapshot,
      protocolVersion: 19,
      rows: 20,
    })
    seen.dispose = await again.ask('disposeAll', {})
    seen.empty = await again.ask('listTabs', { projectId: one })
    again.text('{"broken')
    await until('the complaint', () => again.strays.length > 0)
    seen.broken = again.strays[0]?.type
    seen.alive = await again.ask('ping', {})
  } catch (error) {
    seen.failed = String(error)
    if (only !== undefined) seen.trace = clients.map((c) => c.events.slice(-12))
  } finally {
    for (const c of clients) c.close()
    const manager = Bun.spawnSync(['lsof', '-t', join(dir, 'terminal-manager.sock')], {
      stderr: 'ignore',
    }).stdout.toString()
    daemon.kill('SIGTERM')
    await daemon.exited
    for (const pid of manager.split('\n').filter(Boolean)) {
      try {
        process.kill(Number(pid), 'SIGTERM')
      } catch {
        // It had left already.
      }
    }
  }
  const text = JSON.stringify(seen).replaceAll(`/private${root}`, 'ROOT').replaceAll(root, 'ROOT')
  rmSync(root, { force: true, recursive: true })
  return normal(JSON.parse(text)) as Json
}

/** Replaces what differs from run to run: ids, times, versions. */
const ids = new Map<string, string>()
function normal(value: unknown, key = ''): unknown {
  // Meant to differ: the Blood daemon has no plugin channel and does not replace itself while running,
  // and says what is left of that channel by name. Pictures are new in it.
  if (/^(capabilities|managerCapabilities|events)$/.test(key) && Array.isArray(value)) {
    const own = ['hotReexec', 'pluginRpc', 'daemon:reexec', 'eventStream', 'uiControl', 'pictures']
    return value
      .filter((v) => !own.includes(v as string))
      .toSorted((a, b) => String(a).localeCompare(String(b)))
  }
  if (Array.isArray(value)) return value.map((v) => normal(v, key))
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        // Where a tab's program is now, which file links start from: only ours says it.
        .filter(([k]) => !(k === 'cwd' && 'lines' in value))
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => [k, normal(v, k)])
    )
  }
  if (key === 'idleMs')
    return typeof value === 'number' && value >= 1500 && value < 2600 ? 'IDLE' : value
  // `switch: false` is the same as saying nothing.
  if (key === 'switch' && value === false) return undefined
  if (typeof value !== 'string') return value
  if (key === '__call') return 'CALL'
  if (value.startsWith('Failed to start session: ')) return 'Failed to start session'
  if (['processVersion', 'appVersion'].includes(key)) return 'VERSION'
  return value
    .replaceAll(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/g, 'TIME')
    .replaceAll(/(project|workspace)-\d{13}-[a-z0-9]{6}/g, (id, kind: string) => {
      if (!ids.has(id))
        ids.set(id, `${kind}#${[...ids.keys()].filter((k) => k.startsWith(kind)).length}`)
      return ids.get(id) as string
    })
}

async function play(command: string[]): Promise<Json> {
  ids.clear()
  return scenario(command)
}

const runs: [string, string[]][] = [
  ['ts', ['bun', entry, 'daemon']],
  ['blood', [binary, 'daemon']],
]
if (only !== undefined) {
  const [, command] = runs.find(([name]) => name === only) ?? []
  log(JSON.stringify(await play(command ?? []), null, 1))
  process.exit(0)
}

const [ts, blood] = [await play(runs[0]?.[1] ?? []), await play(runs[1]?.[1] ?? [])]
// Meant to differ: the TypeScript daemon tells its followers of a change before it finds that it
// cannot be made. Here those are the ones to projects that do not exist, and the second of a pair.
ts.followed = (ts.followed as Json[] | undefined)?.filter(
  (e, i, all) => !JSON.stringify(e).includes('"nope"') && !Bun.deepEquals(e, all[i - 1])
)
let differing = 0

/** Says where two values part, rather than printing both. */
function explain(path: string, a: unknown, b: unknown): void {
  const both = typeof a === 'object' && typeof b === 'object' && a !== null && b !== null
  if (!both) {
    log(
      `    ${path}\n      ts    ${JSON.stringify(a)?.slice(0, 300)}\n      blood ${JSON.stringify(b)?.slice(0, 300)}`
    )
    return
  }
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!Bun.deepEquals((a as Json)[key], (b as Json)[key]))
      explain(`${path}.${key}`, (a as Json)[key], (b as Json)[key])
  }
}

for (const key of new Set([...Object.keys(ts), ...Object.keys(blood)])) {
  const same = key !== 'failed' && Bun.deepEquals(ts[key], blood[key])
  if (!same) differing += 1
  log(`${same ? '✓' : '✗'} ${key}`)
  if (!same) explain(key, ts[key], blood[key])
}
process.exit(differing === 0 ? 0 : 1)
