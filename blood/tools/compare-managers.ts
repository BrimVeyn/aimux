// Runs one scenario against the TypeScript terminal manager and the Blood one, through the real
// client, each in its own throwaway runtime directory, and compares what the daemon would see.
//   bun blood/tools/compare-managers.ts BINARY
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import type { TerminalSnapshot } from '../../src/state/types'

import { TerminalManagerClient } from '../../src/terminal-manager/manager-client'

const binary = process.argv[2] === undefined ? undefined : resolve(process.argv[2])
if (binary === undefined) throw new Error('usage: compare-managers.ts BINARY')

const log = (line: string): boolean => process.stdout.write(`${line}\n`)

const textOf = (v: TerminalSnapshot): string[] =>
  v.lines.map((l) =>
    l.spans
      .map((s) => s.text)
      .join('')
      .trimEnd()
  )

async function until(what: string, ok: () => boolean, ms = 5000): Promise<void> {
  const end = Date.now() + ms
  while (!ok()) {
    if (Date.now() > end) {
      throw new Error(`timed out waiting for ${what}`)
    }
    await Bun.sleep(10)
  }
}

const saved = (id: string, extra: object = {}): object => ({
  assistant: 'terminal',
  buffer: '',
  command: 'sh',
  id,
  status: 'running',
  terminalModes: {
    alternateScrollMode: false,
    bracketedPasteMode: false,
    isAlternateBuffer: false,
    mouseTrackingMode: 'none',
    sendFocusMode: false,
  },
  title: id,
  ...extra,
})

const leaf = (tabId: string): object => ({ tabId, type: 'leaf' })
const projectSnapshot = {
  activeTabId: 'c',
  layoutTrees: {
    g: { direction: 'vertical', first: leaf('a'), ratio: 0.5, second: leaf('c'), type: 'split' },
  },
  savedAt: 'x',
  sidebar: { visible: true, width: 20 },
  tabGroupMap: { a: 'g', c: 'g' },
  tabs: [
    saved('a', { command: 'claude --resume 01234567-89ab-cdef-0123-456789abcdef' }),
    saved('b', { exitCode: 3, status: 'error', workspaceId: 'w' }),
    saved('c', { workerName: 'bee' }),
    saved('d', { status: 'exited' }),
  ],
  version: 1,
}

async function scenario(command: string[]): Promise<Record<string, unknown>> {
  const runtime = mkdtempSync(join(tmpdir(), 'aimux-tm-'))
  process.env.XDG_RUNTIME_DIR = runtime
  process.env.AIMUX_PROFILE = 'compare'
  const socket = join(runtime, 'aimux-compare', 'terminal-manager.sock')
  const env = { ...process.env, AIMUX_TM_IDLE_EXIT_MS: '700', GHOSTTY_RESOURCES_DIR: '' }
  const tm = Bun.spawn(command, { env, stderr: 'inherit', stdout: 'inherit' })
  const seen: Record<string, unknown> = {}
  try {
    await until('socket', () => {
      try {
        return statSync(socket).isSocket()
      } catch {
        return false
      }
    })
    await Bun.sleep(50)
    seen.socketMode = (statSync(socket).mode & 0o777).toString(8)
    seen.dirMode = (statSync(join(runtime, 'aimux-compare')).mode & 0o777).toString(8)
    const lsof = Bun.spawnSync(['lsof', '-t', socket]).stdout.toString().trim()
    seen.pidFound = lsof.split('\n').includes(String(tm.pid))
    seen.secondInstance = Bun.spawnSync(command, { env }).exitCode

    const client = new TerminalManagerClient()
    await client.connect()
    const screens = new Map<string, TerminalSnapshot>()
    const modes = new Map<string, unknown>()
    const exits: string[] = []
    const errors: string[] = []
    let renders = 0
    client.on('render', (_p, tab, viewport, m) => {
      renders += 1
      // Only the Blood manager says where the program works.
      delete (viewport as { cwd?: string }).cwd
      screens.set(tab, viewport)
      modes.set(tab, m)
    })
    client.on('exit', (p, tab, code) => exits.push(`${p}/${tab}=${code}`))
    client.on('error', (p, tab) => errors.push(`${p}/${tab}`))
    const screen = (tab: string): TerminalSnapshot =>
      screens.get(tab) ?? { baseY: 0, cursorVisible: true, lines: [], viewportY: 0 }
    const has = (tab: string, s: string) => (): boolean =>
      textOf(screen(tab)).join('\n').includes(s)
    const start = async (tabId: string, script: string, more: object = {}): Promise<void> => {
      await client.createTab({
        args: ['-c', script],
        assistant: 'terminal',
        cols: 60,
        command: '/bin/sh',
        cwd: '/',
        projectId: 'p',
        rows: 12,
        tabId,
        title: tabId,
        ...more,
      })
    }

    seen.restored = await client.attachSession({
      cols: 80,
      projectId: 'r',
      projectSnapshot,
      rows: 24,
    } as never)
    seen.empty = await client.attachSession({ cols: 80, projectId: 'p', rows: 24 } as never)

    await start(
      'one',
      'printf "\\033[31mred\\033[0m $TERM $COLORTERM $PWD $EXTRA $(stty size)\\n"; cat',
      {
        env: { EXTRA: 'x y' },
        workspaceId: 'ws',
      }
    )
    await until('one', has('one', 'red'))
    await client.write('p', 'one', 'héllo ✓\r')
    await until('echo', () => textOf(screen('one')).filter((l) => l === 'héllo ✓').length === 2)
    seen.one = screens.get('one')
    seen.oneModes = modes.get('one')

    await start('cwd', 'pwd; cat', { cwd: '/no/such/dir' })
    await until('cwd', has('cwd', '/'))
    seen.cwd = textOf(screen('cwd'))

    await start('many', 'i=0; while [ $i -lt 300 ]; do echo "row $i"; i=$((i+1)); done; cat')
    await until('many', has('many', 'row 299'))
    await client.scroll('p', 'many', -50)
    await until('scroll', has('many', 'row 240'))
    seen.scrolled = screens.get('many')
    await client.resizeTab('p', 'many', 70, 20)
    await until('resize', () => screen('many').lines.length === 20)
    seen.scrolledResized = screens.get('many')
    await client.scrollToBottom('p', 'many')
    await until('bottom', has('many', 'row 299'))
    seen.bottom = screens.get('many')
    await client.resize('p', 5, 2)
    await until('clamped', () => screen('one').lines.length === 8)
    seen.clamped = screen('one').lines[0]?.spans.reduce((n, s) => n + s.text.length, 0)

    await start(
      'query',
      'stty raw -echo; printf "\\033[6n\\033[?6n\\033]11;?\\007\\033[?u"; dd bs=1 count=38 2>/dev/null | od -c; cat',
      {
        env: { AIMUX_TERM_COLORS: JSON.stringify({ bg: '#1e1e2e' }) },
      }
    )
    await until('query', has('query', '0000046'))
    seen.query = textOf(screen('query'))

    await start('exit3', 'echo bye; exit 3')
    await start('sig', 'kill -9 $$')
    await until('exits', () => exits.length === 2)
    seen.exits = exits.toSorted()
    seen.exitScreen = textOf(screen('exit3'))
    await start('bad', '', { args: [], command: '/no/such/program' }).catch(() => {})
    await Bun.sleep(300)
    seen.badReported = errors.includes('p/bad') || exits.some((e) => e.startsWith('p/bad'))

    await client.updateTabMetadata('p', 'one', { autoRenameStatus: 'attempted', title: 'renamed' })
    await client.setActiveTab('p', 'one')
    await client.setBroadcastEnabled(false)
    await Bun.sleep(60)
    const before = renders
    await client.write('p', 'one', 'quiet\r')
    await Bun.sleep(150)
    seen.quiet = renders - before
    await client.setBroadcastEnabled(true)
    await until('resume', has('one', 'quiet'))

    await client.closeTab('p', 'bad')
    await client.closeTab('p', 'cwd')
    await client.closeTab('p', 'query')
    const again = await client.attachSession({ cols: 60, projectId: 'p', rows: 12 } as never)
    seen.attached = {
      active: again.activeTabId,
      tabs: again.tabs.map((t) => ({ ...t, viewport: t.viewport !== undefined })),
    }

    const pid = Bun.spawnSync(['pgrep', '-P', String(tm.pid)])
      .stdout.toString()
      .trim()
      .split('\n').length
    seen.children = pid
    await client.disposeSession('p')
    await Bun.sleep(400)
    seen.childrenAfter = Bun.spawnSync(['pgrep', '-P', String(tm.pid)])
      .stdout.toString()
      .trim()
    client.destroy()
    seen.idleExit = await Promise.race([tm.exited, Bun.sleep(4000).then(() => 'still running')])
    seen.socketRemoved = !(await Bun.file(socket).exists())
  } catch (error) {
    seen.failed = String(error)
  } finally {
    tm.kill()
    rmSync(runtime, { force: true, recursive: true })
  }
  return seen
}

const ts = await scenario([
  'bun',
  new URL('../../src/index.tsx', import.meta.url).pathname,
  'terminal-manager',
])
const blood = await scenario([binary, 'terminal-manager'])
let differing = 0
for (const key of new Set([...Object.keys(ts), ...Object.keys(blood)])) {
  const a = JSON.parse(JSON.stringify(ts[key] ?? null))
  const b = JSON.parse(JSON.stringify(blood[key] ?? null))
  const same = key !== 'failed' && Bun.deepEquals(a, b)
  if (!same) differing += 1
  log(`${same ? '✓' : '✗'} ${key}`)
  if (!same) log(`    ts    ${JSON.stringify(a)}\n    blood ${JSON.stringify(b)}`)
}
process.exit(differing === 0 ? 0 : 1)
