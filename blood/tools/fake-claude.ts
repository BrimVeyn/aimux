// Stands in for Claude Code in the tests of pictures: it starts nothing and asks nobody. What it does is
// told in the file `do` beside its `bin`, a JSON line for each thing. It answers with a picture the way the
// real one does (2.1.358): a line in the transcript, its hooks run, and in the classic screen what they
// say between the lines, in the full screen a small version of the picture.
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  unwatchFile,
  watchFile,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

interface Told {
  /** `mcp` or `Read`: the shapes of their answers differ. */
  tool?: string
  picture?: string
  thumb?: string
  /** The user attached it: no tool, no hook. */
  attached?: boolean
  say?: string
  agent?: boolean
  /** Its hooks run where there is no aimux, or one that is gone. */
  without?: 'aimux' | 'daemon'
  leave?: boolean
}
const [root = '', mode = 'classic', ...args] = process.argv.slice(2)
const full = mode === 'full'
const home = process.env.HOME ?? ''
const at = args.findIndex((a) => a === '--session-id' || a === '--resume')
const session = args[at + 1] ?? '11111111-2222-4333-8444-555555555555'
const dir = join(home, '.claude', 'projects', '-made-up')
const transcript = join(dir, `${session}.jsonl`)
mkdirSync(dir, { recursive: true })
if (!existsSync(transcript)) writeFileSync(transcript, '')

const out = (s: string): void => void process.stdout.write(s)
process.stdin.setRawMode(true)
process.stdin.on('data', (d) => {
  appendFileSync(join(root, 'pasted'), d)
  if (full && d.includes('\x1b[<')) appendFileSync(join(root, 'mouse'), d)
})
out(full ? '\x1b[?1049h\x1b[?1000h\x1b[?1006h\x1b[H' : '')
out('\x1b[?2004hI am claude\r\n')

const hooks = (): string[] => {
  const path = join(home, '.claude', 'settings.json')
  if (!existsSync(path)) return []
  const settings = JSON.parse(readFileSync(path, 'utf8')) as {
    hooks?: Record<string, { hooks: { command: string }[] }[]>
  }
  return (settings.hooks?.PostToolUse ?? []).flatMap((g) => g.hooks.map((h) => h.command))
}

let calls = 0
function surroundings(t: Told): Record<string, string | undefined> {
  if (t.without === undefined) return process.env
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !k.startsWith('AIMUX'))
  )
  if (t.without === 'daemon') {
    env.AIMUX_PANE_ID = process.env.AIMUX_PANE_ID
    env.AIMUX_HOOK_URL = 'http://127.0.0.1:9/claude-hook'
  }
  return env
}
function answer(t: Told): void {
  const data = readFileSync(t.picture ?? '').toString('base64')
  const call = `toolu_${session.slice(0, 8)}_${process.pid}_${++calls}`
  const image = { source: { data, media_type: 'image/png', type: 'base64' }, type: 'image' }
  const result =
    t.tool === 'mcp'
      ? [{ text: 'done', type: 'text' }, image]
      : { file: { base64: data, type: 'image/png' }, type: 'image' }
  const line =
    t.attached === true
      ? {
          message: { content: [{ text: 'look', type: 'text' }, image], role: 'user' },
          timestamp: new Date().toISOString(),
          type: 'user',
          uuid: call,
        }
      : {
          message: {
            content: [{ content: [image], tool_use_id: call, type: 'tool_result' }],
            role: 'user',
          },
          timestamp: new Date().toISOString(),
          toolUseResult: result,
          type: 'user',
        }
  appendFileSync(transcript, `${JSON.stringify(line)}\n`)
  if (t.attached === true) return small(t)
  const name = t.tool === 'mcp' ? 'mcp__made__up' : 'Read'
  out(`\r\n⏺ ${name}(shot)\r\n  ⎿  ${t.picture?.split('/').at(-1)}\r\n`)
  for (const command of hooks()) {
    const event = {
      ...(t.agent === true ? { agent_id: 'a1' } : {}),
      hook_event_name: 'PostToolUse',
      tool_name: name,
      tool_response: result,
      tool_use_id: call,
      transcript_path: transcript,
    }
    const run = Bun.spawnSync(['sh', '-c', command], {
      env: surroundings(t),
      stdin: Buffer.from(JSON.stringify(event)),
    })
    const said = run.stdout.toString()
    appendFileSync(join(root, 'hooked'), `${run.exitCode} ${said === '' ? 'nothing' : 'rows'}\n`)
    if (said === '') continue
    const { systemMessage } = JSON.parse(said) as { systemMessage: string }
    out(`  ⎿  PostToolUse:${name} says: ${systemMessage.replaceAll('\n', '\r\n     ')}\r\n`)
  }
  small(t)
}

function small(t: Told): void {
  if (!full || t.thumb === undefined) return
  const id = 4242 + calls
  out(
    `\x1b_Ga=T,U=1,q=2,f=100,i=${id},c=26,r=8,p=1;${readFileSync(t.thumb).toString('base64')}\x1b\\`
  )
  const marks = [0x305, 0x30d, 0x30e, 0x310, 0x312, 0x33d, 0x33e, 0x33f]
  for (const m of marks) {
    const cell = String.fromCodePoint(0x10eeee)
    out(
      `     \x1b[38;2;${id >> 16};${(id >> 8) & 255};${id & 255}m${cell}${String.fromCodePoint(m)}${cell.repeat(25)}\x1b[39m\r\n`
    )
  }
}

const orders = join(root, 'do')
let done = 0
const look = (): void => {
  if (!existsSync(orders)) return
  const lines = readFileSync(orders, 'utf8').split('\n').filter(Boolean)
  while (done < lines.length) {
    const t = JSON.parse(lines[done++] ?? '{}') as Told
    if (t.say !== undefined) out(t.say.replaceAll('\n', '\r\n'))
    if (t.picture !== undefined) answer(t)
    if (t.leave === true) {
      unwatchFile(orders)
      process.exit(0)
    }
  }
}
// Those of an earlier one are done.
if (existsSync(orders)) done = readFileSync(orders, 'utf8').split('\n').filter(Boolean).length
watchFile(orders, { interval: 60 }, look)
