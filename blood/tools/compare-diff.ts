/* oxlint-disable typescript/no-explicit-any, typescript/no-non-null-assertion, typescript/strict-boolean-expressions, eslint/no-console, eslint/no-nested-ternary, perfectionist/sort-objects */
/**
 * Compares `blood/diff` with the TypeScript diff parser, renderer rows and Markdown diff, on the
 * same files: hand-made cases, random edits diffed by git, and the documents of this repository.
 *
 *   bun blood/tools/compare-diff.ts PROBE [SEEDS]
 *
 * PROBE is `blood build aimux.probe.main -o PROBE`, run in blood/.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

import type { AppState, GitFileEntry } from '../../src/state/types'

import { parsePatchFiles } from '../../src/diff-parser'
import { buildContextPatch } from '../../src/git/file-view'
import { diffSpans, diffUnits, parseUnits } from '../../src/markdown-diff'
import {
  buildGitTreeRows,
  gitFileKey,
  gitModeVisibleFiles,
  treeGuides,
} from '../../src/state/git-tree'
import { appReducer, createInitialState } from '../../src/state/store'
import {
  buildDiffSegments,
  buildFileSegments,
  collectFoldables,
  expandSplitSegment,
  expandUnifiedSegment,
  firstChangeSegmentOffset,
  gutterWidth,
  rowHeight,
} from '../../src/ui/components/git/diff-renderer/build-rows'
import {
  changeBlockOffsets,
  changeBlocks,
  formatChangeBlock,
} from '../../src/ui/components/git/diff-renderer/hunks'
import { foldEntries } from '../../src/ui/components/git/markdown-diff/markdown-diff-view'

const probe = resolve(process.argv[2] ?? '')
const seeds = Number(process.argv[3] ?? 60)
const dir = mkdtempSync(join(tmpdir(), 'aimux-diff-'))
const root = resolve(import.meta.dir, '../..')
let checks = 0
let wrong = 0

function ask(args: string[]): any {
  const run = Bun.spawnSync([probe, ...args], { env: { HOME: dir, PATH: process.env.PATH ?? '' } })
  if (run.exitCode !== 0) throw new Error(`probe ${args.join(' ')}: ${run.stderr.toString()}`)
  return JSON.parse(run.stdout.toString())
}

function same(what: string, mine: unknown, theirs: unknown): void {
  checks++
  if (Bun.deepEquals(mine, theirs)) return
  wrong++
  if (wrong > 12) return
  const a = JSON.stringify(mine) ?? 'undefined'
  const b = JSON.stringify(theirs) ?? 'undefined'
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const from = Math.max(0, i - 80)
  console.error(
    `DIFFERENT ${what}\n  blood ${a.slice(from, i + 160)}\n  ts    ${b.slice(from, i + 160)}`
  )
}

const KINDS: Record<string, string> = {
  'change': 'Changed',
  'deleted': 'Deleted',
  'new': 'Added',
  'rename-changed': 'Renamed',
  'rename-pure': 'Moved',
}

/** The TypeScript rows in the shape the probe prints. */
function theirDiff(
  text: string,
  shape: string,
  widths: { left: number; right: number },
  folds: any
) {
  const files = parsePatchFiles(text).flatMap((p) => p.files)
  const file = files.length === 1 ? files[0] : undefined
  if (!file) return null
  const segments =
    shape === 'whole' ? buildFileSegments(file) : buildDiffSegments(file, folds).segments
  const view = shape === 'split' ? 'split' : 'stacked'
  let top = 0
  const rows: any[] = []
  for (const s of segments) {
    const expanded: any[] =
      shape === 'split'
        ? expandSplitSegment(file, s, widths)
        : expandUnifiedSegment(file, s, widths.left)
    for (const r of expanded) {
      const row = {
        kind: '',
        old: 0,
        new: 0,
        height: rowHeight(r),
        top,
        hidden: 0,
        shown_top: 0,
        shown_bottom: 0,
        left: '',
        right: '',
        header: '',
      }
      top += row.height
      const cell = r.type === 'row' ? r.left : r
      if (r.type === 'hunk-header') {
        row.kind = 'Header'
        row.header = `${r.spec}|${(r.context ?? '').trimEnd()}`
      } else if (cell.type === 'fold') {
        row.kind = 'Fold'
        row.hidden = cell.fold.hidden
        row.shown_top = cell.fold.topExpanded
        row.shown_bottom = cell.fold.bottomExpanded
      } else if (r.type === 'row') {
        row.kind = r.left.type === 'context' ? 'Kept' : 'Pair'
        if (r.left.type !== 'filler') {
          row.old = r.left.lineNumber
          row.left = r.left.content
        }
        if (r.right.type !== 'filler') {
          row.new = r.right.lineNumber
          row.right = r.right.content
        }
      } else if (r.type === 'context') {
        row.kind = 'Kept'
        row.old = r.delLineNumber
        row.new = r.addLineNumber
        row.left = r.content
        row.right = r.content
      } else if (r.type === 'deletion') {
        row.kind = 'Removed'
        row.old = r.lineNumber
        row.left = r.content
      } else {
        row.kind = 'Added'
        row.new = r.lineNumber
        row.right = r.content
      }
      rows.push(row)
    }
  }
  const blocks = changeBlocks(file)
  const first = shape === 'whole' ? -1 : firstChangeSegmentOffset(file, folds, widths, view)
  return {
    name: file.name,
    old_name: file.prevName ?? null,
    kind: KINDS[file.type],
    gutter: gutterWidth(file),
    rows,
    height: top,
    tops: shape === 'whole' ? [] : changeBlockOffsets(file, segments, widths, view),
    first: first < 0 ? null : Math.max(0, first - 2),
    blocks: blocks.map((b) => ({
      hunk: Number(b.id.split(':')[0]),
      part: Number(b.id.split(':')[1]),
      removed: b.deletions,
      added: b.additions,
      old_line: b.delLine,
      new_line: b.addLine,
      old_at: b.delIdx,
      new_at: b.addIdx,
    })),
    quotes: blocks.map((b) => formatChangeBlock(file, b, 'src/x.ts')),
  }
}

function compareDiff(what: string, text: string, rand: () => number): void {
  const at = join(dir, 'case.diff')
  writeFileSync(at, text)
  const file = parsePatchFiles(text).flatMap((p) => p.files)[0]
  const foldables = file ? collectFoldables(file) : []
  // A file shown as it is comes as a diff without a change; nothing else is drawn that way.
  const plain = file !== undefined && changeBlocks(file).length === 0
  for (const shape of plain ? ['whole', 'split', 'stacked'] : ['split', 'stacked']) {
    for (const [left, right] of [
      [0, 0],
      [20, 34],
      [80, 80],
    ] as const) {
      const folds: any = {}
      const args: string[] = []
      for (const f of foldables) {
        if (rand() < 0.5) continue
        const top = Math.floor(rand() * (f.middle + 4))
        const bottom = Math.floor(rand() * 9)
        folds[f.foldId] = { top, bottom }
        args.push(`${f.foldId}:${top}:${bottom}`)
      }
      same(
        `${what} ${shape} ${left}/${right} ${args.join(' ')}`,
        ask(['diff', at, shape, String(left), String(right), ...args]),
        theirDiff(text, shape, { left, right }, folds)
      )
    }
  }
  const all = Object.fromEntries(foldables.map((f) => [f.foldId, { top: f.middle, bottom: 0 }]))
  same(
    `${what} every fold open`,
    ask(['diff', at, 'split', '40', '40', 'all']),
    theirDiff(text, 'split', { left: 40, right: 40 }, all)
  )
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

const LINES = [
  '',
  '  const value = compute(first, second)',
  '\tif (ready) {\t// tabs',
  '}',
  '-- a line that looks like a header',
  '++ and another',
  '@@ not a hunk @@',
  'diff --git a/x b/y',
  '漢字漢字漢字漢字漢字漢字漢字漢字漢字',
  'é è ü accents',
  `a long line ${'word '.repeat(30)}`,
  '```',
  '\\ backslash',
]

function edited(lines: string[], rand: () => number): string[] {
  const out: string[] = []
  for (const l of lines) {
    const r = rand()
    if (r < 0.04) continue
    if (r < 0.08) out.push(`${l} changed`)
    else out.push(l)
    if (r > 0.95)
      for (let i = 0; i < rand() * 6; i++) out.push(LINES[Math.floor(rand() * LINES.length)]!)
  }
  return out
}

function gitDiff(before: string, after: string, context: number, name = 'file.ts'): string {
  writeFileSync(join(dir, 'before'), before)
  writeFileSync(join(dir, 'after'), after)
  const run = Bun.spawnSync(
    ['git', 'diff', '--no-index', '--no-color', `--unified=${context}`, 'before', 'after'],
    { cwd: dir, env: { HOME: dir, PATH: process.env.PATH ?? '', GIT_CONFIG_NOSYSTEM: '1' } }
  )
  return run.stdout
    .toString()
    .replaceAll('a/before', `a/${name}`)
    .replaceAll('b/after', `b/${name}`)
}

for (let seed = 1; seed <= seeds; seed++) {
  const rand = random(seed)
  const n = Math.floor(rand() * 220)
  const before = Array.from({ length: n }, () => LINES[Math.floor(rand() * LINES.length)]!)
  const end = rand() < 0.8 ? '\n' : ''
  const eol = rand() < 0.15 ? '\r\n' : '\n'
  const after = edited(before, rand)
  const text = gitDiff(
    before.join(eol) + end,
    after.join(eol) + (rand() < 0.8 ? '\n' : ''),
    seed % 3 === 0 ? 3 : 99999
  )
  if (text !== '') compareDiff(`random ${seed}`, text, rand)
  if (n > 0) compareDiff(`whole ${seed}`, buildContextPatch('a.ts', before.join(eol) + end), rand)
}

const HEAD = 'index 123abc4..def5678 100644'
const NAMED: Record<string, string> = {
  'empty': '',
  'not a diff': 'hello\nthere\n',
  'new':
    'diff --git a/n.ts b/n.ts\nnew file mode 100644\nindex 0000000..e69de29\n--- /dev/null\n+++ b/n.ts\n@@ -0,0 +1,2 @@\n+a\n+b\n',
  'deleted':
    'diff --git a/n.ts b/n.ts\ndeleted file mode 100644\nindex e69de29..0000000\n--- a/n.ts\n+++ /dev/null\n@@ -1 +0,0 @@\n-a\n\\ No newline at end of file\n',
  'pure rename':
    'diff --git a/old name.ts b/new name.ts\nsimilarity index 100%\nrename from old name.ts\nrename to new name.ts\n',
  'changed rename': `diff --git a/a.ts b/b/c.ts\nsimilarity index 80%\nrename from a.ts\nrename to b/c.ts\n${HEAD}\n--- a/a.ts\n+++ b/b/c.ts\n@@ -1,2 +1,2 @@ function x() {\n a\n-b\n+c\n`,
  'quoted': `diff --git "a/caf\\303\\251.ts" "b/caf\\303\\251.ts"\n${HEAD}\n--- "a/caf\\303\\251.ts"\n+++ "b/caf\\303\\251.ts"\n@@ -1 +1 @@\n-a\n+b\n`,
  'two files': `diff --git a/a b/a\n${HEAD}\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-a\n+b\ndiff --git a/c b/c\n${HEAD}\n--- a/c\n+++ b/c\n@@ -1 +1 @@\n-a\n+b\n`,
  'no git header':
    '--- a/x.txt\t2020-01-01\n+++ b/x.txt\t2020-01-02\n@@ -1,2 +1,2 @@\n a\n-b\n+c\n',
  'mode only': 'diff --git a/run.sh b/run.sh\nold mode 100644\nnew mode 100755\n',
  'as it is': buildContextPatch('a.ts', 'one\n\n\tthree\n@@ four @@\nfive'),
}
for (const [name, text] of Object.entries(NAMED)) compareDiff(name, text, random(7))

// ---- Markdown

const style = (s: any) => ({
  strong: s.strong === true,
  em: s.em === true,
  del: s.del === true,
  code: s.code === true,
  link: s.link === true,
})

/**
 * Neighbours of one style as one: `marked` cuts text at every escape, which nothing draws.
 *
 * `marked` also keeps the blanks a later line of a paragraph starts with. CommonMark skips them (section 4.8), and so
 * do we; a table's row out of its table is such a line.
 */
function joined(spans: readonly any[]): any[] {
  const out: any[] = []
  for (const { style: look, text } of spans) {
    const s = { style: look, text: look.code === true ? text : text.replaceAll(/\n[ \t]+/g, '\n') }
    const last = out.at(-1)
    if (s.text === '') continue
    if (last && Bun.deepEquals(last.style, style(s.style))) last.text += s.text
    else out.push({ style: style(s.style), text: s.text })
  }
  return out
}

const title = (s: string) => s[0]!.toUpperCase() + s.slice(1)

function unit(u: any): any {
  return {
    kind: title(u.kind),
    indent: u.indent,
    quote: u.quote,
    level: u.depth ?? 0,
    marker: u.marker ?? '',
    spans: joined(u.spans ?? []),
    lang: u.lang ?? '',
    lines: u.kind === 'image' ? [u.alt] : u.kind === 'html' ? u.text.split('\n') : (u.lines ?? []),
    src: u.src ?? '',
    rows: u.kind === 'table' ? [u.header, ...u.rows].map((r: any) => r.map(joined)) : [],
    align: (u.align ?? []).map((a: string | null) => title(a ?? 'none')),
  }
}

/** Units whose spans are joined, so that both sides cut words out of the same text. */
function units(text: string): any[] {
  return parseUnits(text).map((u: any) => {
    const clean = (spans: any[]) =>
      joined(spans).map((s) => ({
        text: s.text,
        style: Object.fromEntries(Object.entries(s.style).filter(([, on]) => on)),
      }))
    if ('spans' in u) return { ...u, spans: clean(u.spans) }
    if (u.kind === 'table') {
      return { ...u, header: u.header.map(clean), rows: u.rows.map((r: any) => r.map(clean)) }
    }
    return u
  })
}

function compareMarkdown(what: string, before: string, after: string): void {
  writeFileSync(join(dir, 'before.md'), before)
  writeFileSync(join(dir, 'after.md'), after)
  const mine = ask(['markdown', join(dir, 'before.md'), join(dir, 'after.md')])
  same(`${what} units`, mine.units, units(after).map(unit))
  const entries = diffUnits(units(before), units(after)) as any[]
  same(
    `${what} entries`,
    mine.entries,
    entries.map((e) => ({
      change: title(e.type),
      old: e.old ? unit(e.old) : null,
      new: e.new ? unit(e.new) : null,
    }))
  )
  same(
    `${what} words`,
    mine.pieces,
    entries
      .filter((e) => e.type === 'modified')
      .map((e) =>
        diffSpans(e.old.spans ?? [], e.new.spans ?? []).map((p) => ({
          op: title(p.op),
          style: style(p.style),
          text: p.text,
        }))
      )
  )
  same(
    `${what} folds`,
    mine.shown,
    foldEntries(entries, new Set(), false)
      .map((i: any) =>
        i.type === 'entry'
          ? { at: i.index, hidden: 0, run: 0 }
          : { at: -1, hidden: i.hidden, run: Number(i.id.slice(5)) }
      )
      .map((i, k) => (i.at < 0 ? { ...i, at: mine.shown[k]?.at } : i))
  )
}

const DOC = `# Title with **bold** and \`code\`

A paragraph over
two lines, with a [link](https://x.y "t"), *emphasis*, ~~gone~~ &amp; an \\*escape\\*.
A hard  
break. ![inline](pic.png) here.

![one](a.png) ![two](b.png)

- one
  - nested **deep**
    1. third
- two

  second paragraph of two

  \`\`\`sh
  echo in an item
  \`\`\`

Tasks, in a list of their own: in a list with blank lines TypeScript shows \`[ ]\` twice.

- [ ] todo
- [x] done

3. three
4. four

> a quote
> - with a list
>
> > and a quote

\`\`\`ts title="x"
const a = 1

const b = 2
\`\`\`

    indented code

| a | b **c** | d |
| :- | :-: | -: |
| 1 | \`2\` | 3 |
| 4 |

<div align="center">
  <b>html</b>
</div>

---

Setext
======

[![badge](https://img/x.svg)](https://link)

Last words: 日本語のテキスト, café, https://auto.link and <me@x.y>.
`
compareMarkdown('sample', DOC, DOC)
compareMarkdown('sample against nothing', '', DOC)
const docs = [
  ...readdirSync(join(root, 'docs'), { recursive: true }).map((f) => join('docs', String(f))),
  'README.md',
  'STYLE.md',
].filter((f) => f.endsWith('.md'))
for (const f of docs) {
  const text = readFileSync(join(root, f), 'utf8')
  compareMarkdown(f, text, text)
}
for (let seed = 1; seed <= seeds; seed++) {
  const rand = random(seed + 5000)
  const words = (l: string): string =>
    l.slice(0, l.length - l.trimStart().length) +
    l
      .trimStart()
      .split(' ')
      .flatMap((w) => (rand() < 0.02 ? [] : rand() < 0.03 ? [w, 'extra'] : [w]))
      .join(' ')
  const lines = (
    seed % 2 === 0
      ? DOC.replace('A hard  \n', 'A soft\n')
      : readFileSync(join(root, docs[seed % docs.length]!), 'utf8')
  ).split('\n')
  // Left alone: what holds a fence, a hard break or a task list together. Without them `marked` keeps
  // blanks at the edges of a paragraph's lines, which CommonMark and Blood drop.
  const after = lines.flatMap((l) =>
    /^\s*(```|- \[|Tasks|[-*]|\d+\.|<)| {2}$|^\s{2,}|^$/.test(l)
      ? [l]
      : rand() < 0.03
        ? []
        : rand() < 0.2
          ? [words(l)]
          : [l]
  )
  compareMarkdown(`edited ${seed}`, lines.join('\n'), after.join('\n'))
}

// ---- The git screen's model, driven by the same random acts

const PATHS = [
  'src/ui/a.ts',
  'src/ui/a_b.ts',
  'src/ui/a-b.ts',
  'src/ui/a.b/deep/er/x.ts',
  'src/ui/B.ts',
  'src/state/b.ts',
  'src/state/10.ts',
  'src/state/9.ts',
  'README.md',
  'readme.txt',
  'docs/guide/x/y.md',
  'docs/guide/x/z.md',
  'Zed/_hidden',
  'zed/file (1).txt',
  'a',
]

function entry(rand: () => number, path: string): GitFileEntry {
  const section = (['unstaged', 'staged', 'untracked', 'historical'] as const)[
    Math.floor(rand() ** 2 * 4)
  ]!
  const n = (): number | null => (rand() < 0.1 ? null : Math.floor(rand() * 3))
  return {
    added: n(),
    path,
    removed: n(),
    section,
    status: section === 'untracked' ? '?' : 'M',
    // One path is in one repository: TypeScript mixes up the cached diffs of two that share it.
    ...(path.includes('ed/') ? { repoPath: path.startsWith('Z') ? 'one' : 'Two' } : {}),
  }
}

function compareMode(seed: number): void {
  const rand = random(seed + 90_000)
  let state: AppState = createInitialState()
  const acts: any[] = []
  const theirs: any[] = []
  const pick = <T>(all: readonly T[]): T => all[Math.floor(rand() * all.length)]!
  const unique = (files: GitFileEntry[]): GitFileEntry[] => [
    ...new Map(files.map((f) => [gitFileKey(f), f])).values(),
  ]
  const rows = () =>
    buildGitTreeRows(
      gitModeVisibleFiles(state),
      state.gitMode.collapsedFolders,
      state.gitPane.fileListMode,
      state.gitPane.treeCompaction
    )
  const refresh = (): [any, any[]] => {
    const files = unique(
      rand() < 0.5 && state.gitPanel.files.length > 0
        ? state.gitPanel.files.flatMap((f) =>
            rand() < 0.2 ? [] : rand() < 0.1 ? [entry(rand, f.path)] : [f]
          )
        : PATHS.flatMap((p) =>
            rand() < 0.6 ? [entry(rand, p)] : rand() < 0.3 ? [entry(rand, p), entry(rand, p)] : []
          )
    )
    return [
      {
        Refresh: {
          files: files.map((f: any) => ({
            added: f.added,
            path: f.path,
            removed: f.removed,
            renamed_from: null,
            repo: f.repoPath ?? '',
            section: f.section,
            status: f.status,
          })),
        },
      },
      [{ payload: { ahead: 0, behind: 0, branch: 'main', files }, type: 'git-refresh-success' }],
    ]
  }
  const choose = (): [any, any[]] => {
    const open = state.modal.type === 'git-file-filter'
    const all = rows().visibleRows
    const by = rand() < 0.5 ? 1 : -1
    switch (Math.floor(rand() * 21)) {
      case 0:
      case 1:
        return refresh()
      case 2:
      case 3:
        return [
          { Move: { by, files_only: false } },
          [{ delta: by, type: 'git-mode-move-selection' }],
        ]
      case 4:
        return [
          { Move: { by, files_only: true } },
          [{ delta: by, type: 'git-mode-move-file-selection' }],
        ]
      case 5: {
        const key = all.length > 0 ? pick(all).key : 'nothing'
        return [{ Select: { key } }, [{ key, type: 'git-mode-select-entry-by-key' }]]
      }
      case 6: {
        // Closing a folder around the selection leaves TypeScript with a selection nobody sees;
        // Blood selects the folder.
        const selected = state.gitMode.selectedEntryKey ?? ''
        const around = new Set<string>()
        for (let k = all.find((r) => r.key === selected)?.parentKey; k != null;) {
          around.add(k)
          const key = k
          k = all.find((r) => r.key === key)?.parentKey
        }
        const folders = all.filter((r) => r.kind === 'folder' && !around.has(r.key))
        const key = folders.length > 0 ? pick(folders).key : 'nothing'
        return [{ Toggle: { key } }, [{ key, type: 'git-mode-toggle-folder' }]]
      }
      case 7:
        return ['Collapse', [{ type: 'git-mode-collapse-selection' }]]
      case 8:
        return ['Expand', [{ type: 'git-mode-expand-selection' }]]
      case 9:
      case 10:
        return ['Reviewed', [{ type: 'git-mode-toggle-reviewed' }]]
      case 11:
        return ['HideReviewed', [{ type: 'git-mode-toggle-hide-reviewed' }]]
      case 12:
        return ['List', [{ type: 'git-mode-toggle-file-list-mode' }]]
      case 13:
        return ['Join', [{ type: 'git-mode-toggle-tree-compaction' }]]
      case 14: {
        // One key at a time, as each narrows the list.
        const draft = open ? (state.modal.editBuffer ?? '') : state.gitMode.fileFilter
        const char =
          draft.length > 0 && rand() < 0.4
            ? '\b'
            : pick(['s', 'S', 'r', 'c', 'u', 'i', '/', 'a', '.', 'm', 'd', 'z'])
        const text = char === '\b' ? draft.slice(0, -1) : draft + char
        return [
          { Type: { text } },
          [
            ...(open ? [] : [{ type: 'open-git-file-filter' }]),
            { char, type: 'update-command-edit' },
          ],
        ]
      }
      case 15:
        return open
          ? rand() < 0.5
            ? ['Apply', [{ type: 'commit-git-file-filter' }]]
            : ['Cancel', [{ type: 'close-modal' }]]
          : ['Clear', [{ type: 'clear-git-file-filter' }]]
      case 16:
        return rand() < 0.5
          ? ['Shape', [{ type: 'git-mode-toggle-diff-view' }]]
          : ['Base', [{ type: 'git-mode-toggle-review-base' }]]
      case 17: {
        const to = Math.floor(rand() * 5) - 1
        return [{ Offset: { to } }, [{ offset: to, type: 'git-mode-set-head-offset' }]]
      }
      case 18: {
        const files = state.gitPanel.files.filter((f: any) => f.repoPath == null)
        if (files.length === 0) return refresh()
        const f = pick(files)
        const to = pick(['staged', 'unstaged', 'untracked', ''] as const)
        return [
          { MoveFile: { from: f.section, path: f.path, to } },
          [
            {
              fromSection: f.section,
              path: f.path,
              toSection: to === '' ? null : to,
              type: 'git-mode-optimistic-move',
            },
          ],
        ]
      }
      case 19: {
        if (state.gitPanel.files.length === 0) return refresh()
        const f = pick(state.gitPanel.files)
        const key = gitFileKey(f)
        return [
          { Diff: { key, path: f.path, text: 'x' } },
          [
            {
              diff: { path: f.path, rawDiff: 'x', status: 'modified' },
              hash: 'h',
              key,
              type: 'git-mode-set-diff',
            },
          ],
        ]
      }
      default:
        if (open) return refresh()
        return rand() < 0.3
          ? ['Reset', [{ type: 'git-panel-reset' }]]
          : rand() < 0.2
            ? ['Fail', [{ kind: 'not-a-repo', type: 'git-refresh-error' }]]
            : state.focusMode === 'git'
              ? ['Leave', [{ type: 'exit-git-mode' }, { type: 'enter-git-mode' }]]
              : ['Enter', [{ type: 'enter-git-mode' }]]
    }
  }
  const run = ([act, actions]: [any, any[]]): void => {
    for (const a of actions) state = appReducer(state, a)
    acts.push(act)
    if (act === 'Leave') {
      theirs.push(null)
      acts.push('Enter')
    }
    const files = gitModeVisibleFiles(state)
    const tree = rows()
    theirs.push({
      selected: state.gitMode.selectedEntryKey ?? '',
      rows: tree.sections.flatMap((s) => {
        const guides = treeGuides(s.rows)
        return s.rows.map((r, i) => ({
          key: r.key,
          section: r.section,
          depth: r.depth,
          parent: r.parentKey ?? '',
          name: r.kind === 'folder' ? r.name : '',
          folder: r.kind === 'folder' ? r.folderPath : '',
          closed: r.kind === 'folder' && r.isCollapsed,
          file:
            r.kind === 'file'
              ? state.gitPanel.files.indexOf(files.find((f) => f === r.file)!)
              : null,
          guide: guides[i],
        }))
      }),
      files: state.gitPanel.files.map((f) => gitFileKey(f)),
      reviewed: Object.keys(state.gitMode.reviewed).sort(),
      filter: state.gitMode.fileFilter,
      offset: state.gitMode.headOffset,
      base: state.gitMode.reviewBase,
      docs: Object.keys(state.gitMode.diffs).sort(),
      split: state.gitMode.diffView === 'split',
    })
  }
  if (!state.gitPane.treeCompaction)
    state = appReducer(state, { type: 'git-mode-toggle-tree-compaction' })
  run(['Enter', [{ type: 'enter-git-mode' }]])
  run(refresh())
  for (let i = 0; i < 120; i++) run(choose())
  const at = join(dir, 'acts.json')
  writeFileSync(at, JSON.stringify(acts))
  const mine = ask(['mode', at])
  for (let i = 0; i < theirs.length; i++) {
    if (theirs[i] === null) continue
    const before = wrong
    same(`mode ${seed} act ${i} ${JSON.stringify(acts[i]).slice(0, 200)}`, mine[i], theirs[i])
    if (wrong > before) break
  }
}
for (let seed = 1; seed <= seeds; seed++) compareMode(seed)

rmSync(dir, { force: true, recursive: true })
console.log(`${checks} comparisons, ${wrong} different`)
process.exit(wrong === 0 ? 0 : 1)
