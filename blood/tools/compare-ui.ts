// Runs the TypeScript UI and the Blood one side by side, each in a terminal of the same size with a
// throwaway home of its own, sends both the same keys, and compares what is on the two screens.
//   bun blood/tools/compare-ui.ts BINARY [--size 110x32] [--side ts|blood] [--show] [--colors] [--next BINARY] [scenario...]
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs'
import { join, resolve } from 'node:path'

import { bars, scenarios, snippets } from './ui-scenarios'
import { say, Side } from './ui-side'
import { catalog } from './ui-steps'

const args = process.argv.slice(2)
const option = (name: string): string | undefined => {
  const at = args.indexOf(name)
  return at < 0 ? undefined : args.splice(at, 2)[1]
}
const next = option('--next')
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
  if (a.pictures() !== b.pictures()) {
    n++
    lines.push(`  pictures: ts ${a.pictures()}`, `            blood ${b.pictures()}`)
  }
  say(`${n === 0 ? 'same ' : 'DIFF '} ${step}`)
  for (const l of lines) say(l)
  return n
}

const base = mkdtempSync('/tmp/axu-')
/** Laid out like an install: what aimux finds beside itself has to be found there too. */
function install(dir: string): string {
  const bin = join(dir, 'inst', 'bin', 'aimux')
  mkdirSync(join(bin, '..'), { recursive: true })
  copyFileSync(binary, bin)
  chmodSync(bin, 0o755)
  cpSync(join(import.meta.dir, '..', 'assets'), join(dir, 'inst', 'share', 'aimux'), {
    recursive: true,
  })
  return bin
}
let differences = 0
let failed = 0
try {
  for (const [name, s] of Object.entries(scenarios)) {
    if (wanted.length > 0 && !wanted.includes(name)) continue
    if (name === 'update') {
      if (next === undefined) {
        say('----  update: left out, it needs --next with a build of a later version')
        continue
      }
      process.env.AIMUX_NEXT = resolve(next)
    }
    const dir = join(base, name)
    const sides = [
      new Side('ts', [process.execPath, entry], dir, cols, rows),
      new Side('bl', [install(dir)], dir, cols, rows),
    ].filter((x) =>
      s.alone === true
        ? x.name === 'bl' && only !== 'ts'
        : only === undefined || (only === 'ts') === (x.name === 'ts')
    )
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
        s.prepare?.(x)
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
        if (show || only !== undefined) {
          for (const x of sides) say(`--- ${name}/${step} (${x.name})\n${x.text().join('\n')}`)
        }
        if (sides.length === 2)
          differences += compare(`${name}/${step}`, sides[0] as Side, sides[1] as Side)
      }
      for (const x of sides)
        for (const p of x.problems) {
          failed++
          say(`FAIL  ${name}: ${x.name} ${p}`)
        }
      // What the Blood one did, asked of git: the TypeScript UI is not always there to compare with.
      const mine = sides.find((x) => x.name === 'bl')
      for (const [what, args, wanted] of s.git ?? []) {
        const got = mine?.gitSays(...args)
        if (got === undefined) break
        if (got === wanted) say(`right ${name}: ${what}`)
        else {
          failed++
          say(`FAIL  ${name}: ${what}\n${JSON.stringify(got)}\nwanted ${JSON.stringify(wanted)}`)
        }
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
