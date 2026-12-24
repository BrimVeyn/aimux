/* oxlint-disable eslint/no-console, typescript/no-explicit-any */
/**
 * Plugins against a real daemon in a throwaway home: the example plugin sees an assistant finish a
 * turn, its readouts reach a UI, switching it off takes them away, and a plugin that hangs, floods
 * or fails holds up nobody.
 *
 *   bun blood/tools/check-plugins.ts BINARY
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { join, resolve } from 'node:path'

const binary = resolve(process.argv[2] ?? '')
// Short: a socket's path has about a hundred bytes.
const root = mkdtempSync('/tmp/axp-')
const env = {
  AIMUX_PROFILE: 'plug',
  AIMUX_TM_IDLE_EXIT_MS: '1500',
  AIMUX_TURN_SETTLE_MS: '300',
  HOME: join(root, 'h'),
  PATH: '/usr/bin:/bin:/usr/sbin',
  SHELL: '/bin/sh',
  XDG_RUNTIME_DIR: join(root, 'r'),
}
for (const d of ['h', 'r', 'rude']) mkdirSync(join(root, d))
const run = join(root, 'r', 'aimux-plug')

let failed = 0
function check(what: string, ok: boolean, detail: unknown = ''): void {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : ` ${JSON.stringify(detail)}`}`)
}
async function until(ok: () => boolean, ms = 8000): Promise<boolean> {
  const end = Date.now() + ms
  while (!ok()) {
    if (Date.now() > end) return false
    await Bun.sleep(10)
  }
  return true
}
function cli(...args: string[]): any {
  const r = Bun.spawnSync([binary, 'plugin', ...args], { env })
  if (r.exitCode !== 0) throw new Error(`plugin ${args.join(' ')}: ${r.stderr.toString()}`)
  return JSON.parse(r.stdout.toString())
}

const events: any[] = []
const answers = new Map<string, (m: any) => void>()
let buffer = Buffer.alloc(0)
let asked = 0

async function client(): Promise<(type: string, payload?: unknown) => Promise<any>> {
  const socket = connect(join(run, 'daemon.sock'))
  socket.on('error', () => {})
  socket.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk])
    for (;;) {
      const at = buffer.indexOf(10)
      const end = at + 1 + Number(buffer.subarray(0, Math.max(at, 0)).toString())
      if (at < 0 || buffer.length < end) return
      const m = JSON.parse(buffer.subarray(at + 1, end).toString())
      buffer = buffer.subarray(end)
      if (m.id === undefined) events.push(m)
      else answers.get(m.id)?.(m)
    }
  })
  return async (type, payload = {}) => {
    const id = String(asked++)
    const body = JSON.stringify({ id, payload, type })
    return new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error(`no answer to ${type}`)), 12_000)
      answers.set(id, (m) => {
        clearTimeout(timer)
        done(m)
      })
      socket.write(`${Buffer.byteLength(body)}\n${body}`)
    })
  }
}
const readouts = (): any[] =>
  events.findLast((e) => e.type === 'pluginReadouts')?.payload.readouts ?? []
const text = (id: string): string | undefined => readouts().find((r) => r.id === id)?.text

writeFileSync(
  join(root, 'rude', 'aimux-plugin.json'),
  JSON.stringify({
    apiVersion: 1,
    entries: { ui: 'src/ui.tsx' },
    hooks: [
      { command: ['sleep', '100'], event: 'tab:renamed' },
      { command: ['yes'], event: 'tab:renamed' },
      { command: ['/no/such/program'], event: 'tab:renamed' },
      {
        command: ['sh', '-c', 'echo $$ > pid; "$AIMUX_BIN_PATH" version > version'],
        event: 'tab:*',
      },
    ],
    id: 'test.rude',
    version: '1',
  })
)
writeFileSync(
  join(root, 'agent'),
  "printf '\\033[2J\\033[H✱ Thinking… (esc to interrupt)\\r\\n'; read a\nprintf '\\033[2J\\033[H● Done.\\r\\n❯ \\r\\n'; read a\n"
)

cli('link', join(import.meta.dir, '..', 'examples', 'plugins', 'turns'))
const daemon = Bun.spawn([binary, 'daemon'], { env, stderr: 'inherit', stdout: 'ignore' })
try {
  await until(() => existsSync(join(run, 'daemon.pid')) && existsSync(join(run, 'daemon.sock')))
  const ask = await client()
  await ask('hello', { maxVersion: 19, minVersion: 17 })
  await ask('attach', { cols: 80, projectId: 'p', protocolVersion: 19, rows: 24 })
  check(
    'a readout without anything to count',
    await until(() => text('today') === '0 turns today'),
    readouts()
  )
  check(
    'a panel, with its title',
    text('latest') === 'none yet' && readouts()[1].title === 'Latest turns',
    readouts()
  )

  await ask('createTab', {
    args: [join(root, 'agent')],
    assistant: 'claude',
    cols: 80,
    command: 'sh',
    cwd: root,
    rows: 24,
    tabId: 't1',
    title: 'one',
  })
  await until(() => events.some((e) => e.type === 'tabStatus' && e.payload.status === 'working'))
  await ask('write', { data: '\r', tabId: 't1' })
  check(
    'a finished turn renews the readout',
    await until(() => text('today') === '1 turns today', 15_000),
    readouts()
  )
  check(
    'the panel names the tab',
    await until(() => (text('latest') ?? '').endsWith(' t1')),
    readouts()
  )

  // ---- A plugin that behaves badly
  cli('link', join(root, 'rude'))
  const listed = cli('list').plugins.find((p: any) => p.id === 'test.rude')
  check('a JavaScript entry is named as not run', /entr/.test(String(listed.unsupported)), listed)
  await Bun.sleep(600)
  await ask('renameTab', { tabId: 't1', title: 'two' })
  check(
    'a hook runs with this binary at hand',
    await until(() => existsSync(join(root, 'rude', 'version')))
  )
  await until(() => readFileSync(join(root, 'rude', 'version'), 'utf8').startsWith('aimux'))
  let slowest = 0
  for (let i = 0; i < 40; i++) {
    const t = performance.now()
    await ask('ping')
    slowest = Math.max(slowest, performance.now() - t)
    await Bun.sleep(10)
  }
  check(`the daemon answers meanwhile, in ${slowest.toFixed(1)} ms at worst`, slowest < 100)
  const rss = Number(
    Bun.spawnSync(['ps', '-o', 'rss=', '-p', String(daemon.pid)]).stdout.toString()
  )
  check(`the flood is not kept: ${Math.round(rss / 1024)} MB in use`, rss < 200 * 1024)
  const log = cli('log', 'test.rude')
  check(
    'the program that is not there is in the log',
    JSON.stringify(log).includes('hooks[2]'),
    log
  )

  cli('disable', 'test.rude')
  const children = (): string =>
    Bun.spawnSync(['pgrep', '-P', String(daemon.pid)])
      .stdout.toString()
      .trim()
  check(
    'switched off, its programs are gone',
    await until(() => {
      const names = Bun.spawnSync([
        'ps',
        '-o',
        'command=',
        '-p',
        children().split('\n').join(',') || '0',
      ])
      return !/sleep 100|yes/.test(names.stdout.toString())
    }),
    children()
  )
  cli('disable', 'aimux-examples.turns')
  check('and its readouts too', await until(() => readouts().length === 0), readouts())
  await ask('closeTab', { tabId: 't1' })
} finally {
  const manager = Bun.spawnSync([
    'lsof',
    '-t',
    join(run, 'terminal-manager.sock'),
  ]).stdout.toString()
  daemon.kill('SIGTERM')
  await daemon.exited
  for (const pid of manager.split('\n').filter(Boolean)) {
    try {
      process.kill(Number(pid), 'SIGTERM')
    } catch {
      // It had left already.
    }
  }
  rmSync(root, { force: true, recursive: true })
}
console.log(failed === 0 ? 'all well' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
