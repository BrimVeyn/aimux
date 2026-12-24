/* oxlint-disable typescript/no-explicit-any, eslint/no-nested-ternary, perfectionist/sort-objects */
// Asks the TypeScript git layer and `aimux git-task` the same questions about the same repositories,
// built here in a throwaway directory, and compares the answers and what is left on disk.
//   bun blood/tools/compare-git.ts BINARY
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const binary = process.argv[2] === undefined ? undefined : resolve(process.argv[2])
if (binary === undefined) throw new Error('usage: compare-git.ts BINARY')

// `Bun.which` looks along the PATH it started with, so a `gh` of ours has to be on it from the start.
if (process.env.AIMUX_COMPARE_BASE === undefined) {
  const made = realpathSync(mkdtempSync(join(tmpdir(), 'aimux-git-')))
  mkdirSync(join(made, 'bin'))
  const env = { ...process.env, AIMUX_COMPARE_BASE: made, PATH: `${made}/bin:${process.env.PATH}` }
  const r = Bun.spawnSync([process.execPath, import.meta.path, binary], {
    env,
    stderr: 'inherit',
    stdout: 'inherit',
  })
  rmSync(made, { force: true, recursive: true })
  process.exit(r.exitCode)
}

const base = process.env.AIMUX_COMPARE_BASE
const home = join(base, 'home')
mkdirSync(home)
Object.assign(process.env, {
  AIMUX_PROFILE: 'compare',
  GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
  GIT_AUTHOR_EMAIL: 'a@example.com',
  GIT_AUTHOR_NAME: 'a',
  GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z',
  GIT_COMMITTER_EMAIL: 'a@example.com',
  GIT_COMMITTER_NAME: 'a',
  GIT_CONFIG_NOSYSTEM: '1',
  HOME: home,
  XDG_RUNTIME_DIR: home,
})

const { fetchDiff } = await import('../../src/git/git-diff')
const { collectGitStatus } = await import('../../src/git/git-status')
const { readFileAsIs, loadFileView } = await import('../../src/git/file-view')
const { listRepoFiles } = await import('../../src/git/repo-files')
const { discoverRepos } = await import('../../src/git/repo-discovery')
const divergence = await import('../../src/git/divergence')
const worktree = await import('../../src/git/worktree')
const { copyWorktreeFiles } = await import('../../src/git/worktree-files')
const writes = await import('../../src/git/plugin-git-writes')
const { moveWorkspace } = await import('../../src/git/move-workspace')
const pr = await import('../../src/git/pr-status')

type Json = Record<string, any>

function sh(cwd: string, script: string): string {
  const r = Bun.spawnSync(['sh', '-ec', script], { cwd, env: process.env })
  if (r.exitCode !== 0) throw new Error(`${script}\n${r.stderr.toString()}`)
  return r.stdout.toString()
}

function ask(request: Json | string): Json {
  const r = Bun.spawnSync([binary as string, 'git-task'], {
    env: process.env,
    stdin: Buffer.from(JSON.stringify(request)),
  })
  if (r.exitCode !== 0) throw new Error(`git-task: ${r.exitCode} ${r.stderr.toString()}`)
  return JSON.parse(r.stdout.toString()) as Json
}

let passed = 0
let failed = 0
function same(what: string, theirs: unknown, ours: unknown): void {
  const [a, b] = [JSON.stringify(sorted(theirs)), JSON.stringify(sorted(ours))]
  if (a === b) passed++
  else {
    failed++
    process.stdout.write(`FAIL ${what}\n  ts:    ${a.slice(0, 600)}\n  blood: ${b.slice(0, 600)}\n`)
  }
}

/** Members in one order, and nothing that says "absent". */
function sorted(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sorted)
  if (typeof v !== 'object' || v === null) return v
  return Object.fromEntries(
    Object.entries(v)
      .filter(([, x]) => x !== null && x !== undefined && x !== '')
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([k, x]) => [k, sorted(x)])
  )
}

const fileOf = (f: Json): Json => ({
  added: f.added,
  path: f.path,
  removed: f.removed,
  renamed_from: f.renamedFrom,
  repo: '',
  section: f.section,
  status: f.status,
})
const statusOf = (r: Json): Json => {
  if (r.kind === 'error') return { Status: { result: 'NotARepo' } }
  if (r.kind === 'out-of-range')
    return { Status: { result: { OutOfRange: { max_offset: r.maxOffset } } } }
  const { ahead, behind, branch, files } = r.payload
  return {
    Status: { result: { Got: { status: { ahead, behind, branch, files: files.map(fileOf) } } } },
  }
}
const base64 = (b: Uint8Array | undefined): string | undefined =>
  b === undefined ? undefined : Buffer.from(b).toString('base64')
const KINDS: Record<string, string> = { 'too-large': 'TooLarge' }
const diffOf = (d: Json): Json => ({
  after: base64(d.imageBytesAfter ?? d.pdfBytesAfter),
  before: base64(d.imageBytesBefore ?? d.pdfBytesBefore),
  kind: KINDS[d.status] ?? d.status[0].toUpperCase() + d.status.slice(1),
  old_path: d.oldPath,
  path: d.path,
  size_after: d.binarySizeAfter ?? 0,
  size_before: d.binarySizeBefore ?? 0,
  text: d.rawDiff,
})
const viewOf = (v: Json): unknown => {
  if (v.kind === 'missing') return 'Missing'
  if (v.kind === 'empty') return 'Empty'
  if (v.kind === 'binary') return { Binary: { size: v.size } }
  if (v.kind === 'too-large') return { TooLarge: { limit: v.limit, size: v.size } }
  if (v.kind === 'text') return { Text: { patch: v.patch } }
  return { [v.kind === 'diff' ? 'Changed' : 'Media']: { diff: diffOf(v.diff) } }
}
const failure = async (f: () => Promise<unknown>, done: unknown = 'Done'): Promise<unknown> => {
  try {
    const got = await f()
    return done === 'Name' ? { Name: { name: got } } : done
  } catch (error) {
    return { Failed: { message: (error as Error).message } }
  }
}

const GIT = 'git -c init.defaultBranch=main'

function write(root: string, files: Record<string, string | Uint8Array>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), content)
  }
}

function busyRepo(name: string): string {
  const root = join(base, name)
  mkdirSync(root)
  sh(root, `${GIT} init -q`)
  write(root, {
    'a.txt': 'one\ntwo\nthree\n',
    'both.txt': 'x\n',
    'gone.txt': 'bye\n',
    'latin.txt': new Uint8Array([99, 97, 102, 233, 10]),
    'old name.txt': 'content that stays the same\nline 2\nline 3\n',
    'pic.png': new Uint8Array([137, 80, 78, 71, 0, 1, 2]),
    'sub/é t.txt': 'accent\n',
    'tab\tname.txt': 'tab\n',
    'z.bin': new Uint8Array([0, 1, 2, 3, 0]),
  })
  sh(root, 'git add -A; git commit -qm one; echo four >> a.txt; git commit -qam two')
  write(root, { 'both.txt': 'x\ny\n' })
  sh(root, 'git add both.txt; git rm -q gone.txt; git mv "old name.txt" "new name.txt"')
  write(root, {
    '.gitignore': 'ignored\n',
    'a.txt': 'one\n2\nthree\nfour',
    'both.txt': 'x\ny\nz\n',
    'doc.pdf': '%PDF-1.4\n\0',
    'empty.txt': '',
    'ignored': 'no',
    'latin.txt': new Uint8Array([99, 97, 102, 234, 10]),
    'new/deep.txt': 'l1\nl2',
    'new/data.bin': new Uint8Array([0, 0, 1]),
    'pic.png': new Uint8Array([137, 80, 78, 71, 0, 9]),
    'sub/é t.txt': 'accent\nmore\n',
    'staged.txt': 's\n',
    'z.bin': new Uint8Array([0, 1, 2, 3, 9]),
  })
  sh(root, 'git add staged.txt; rm "tab\tname.txt"')
  return root
}

async function reading(): Promise<void> {
  const root = busyRepo('busy')
  const plain = join(base, 'plain')
  mkdirSync(plain)
  const first = sh(root, 'git rev-parse HEAD~1').trim()
  for (const [cwd, offset, ref] of [
    [root, 0, ''],
    [root, 1, ''],
    [root, 9, ''],
    [root, 0, first],
    [plain, 0, ''],
    [join(root, 'sub'), 0, ''],
  ] as const) {
    const theirs = (await collectGitStatus(cwd, { compareRef: ref, headOffset: offset })) as Json
    const label = `status ${cwd.replace(base, '')} ~${offset} ${ref.slice(0, 7)}`
    const ours = ask({ Status: { compare_ref: ref, head_offset: offset, project: cwd, repos: [] } })
    const got = ours.Status.result.Got?.status
    if (got !== undefined) for (const f of got.files) f.repo = ''
    same(label, statusOf(theirs), ours)
    if (theirs.kind !== 'ok') continue
    for (const f of theirs.payload.files) {
      const data = await fetchDiff(cwd, f, offset, ref)
      same(
        `${label} diff ${f.section} ${f.path}`,
        { Diff: { diff: diffOf(data) } },
        ask({ Diff: { compare_ref: ref, cwd, file: fileOf(f), head_offset: offset } })
      )
    }
  }
  write(root, { 'big.txt': 'x'.repeat(5 * 1024 * 1024 + 1) })
  same(
    'a file too large',
    {
      Diff: {
        diff: diffOf(
          await fetchDiff(root, {
            added: null,
            path: 'big.txt',
            removed: null,
            section: 'untracked',
            status: '?',
          })
        ),
      },
    },
    ask({ Diff: { cwd: root, file: { path: 'big.txt', section: 'untracked', status: '?' } } })
  )
  for (const path of [
    'a.txt',
    'big.txt',
    'doc.pdf',
    'empty.txt',
    'gone.txt',
    'latin.txt',
    'new/data.bin',
    'new/deep.txt',
    'nope',
    'pic.png',
    'staged.txt',
    'sub',
    'z.bin',
    '.gitignore',
  ]) {
    same(
      `view ${path}`,
      { View: { view: viewOf(await loadFileView(root, path)) } },
      ask({ View: { cwd: root, path } })
    )
    same(
      `read ${path}`,
      { View: { view: viewOf(await readFileAsIs(root, path)) } },
      ask({ View: { as_is: true, cwd: root, path } })
    )
  }
  for (const cwd of [root, join(root, 'sub'), plain]) {
    const theirs = await failure(async () => {
      throw new Error(JSON.stringify(await listRepoFiles(cwd)))
    })
    const text = (theirs as Json).Failed.message as string
    const expected = text.startsWith('[')
      ? {
          Files: {
            files: (JSON.parse(text) as Json[]).map((f) => ({
              added: f.added,
              change: f.change === null ? null : fileOf(f.change),
              path: f.path,
              removed: f.removed,
            })),
          },
        }
      : theirs
    same(`files ${cwd.replace(base, '')}`, expected, ask({ Files: { cwd } }))
  }
  sh(
    plain,
    `for d in b A a/inner node_modules/x .hid/y c/d/e; do mkdir -p $d; (cd $d; ${GIT} init -q); done`
  )
  for (const depth of [1, 2, 3]) {
    const repos = (await discoverRepos(plain, depth)).map((r) => ({
      is_root: r.isRoot,
      name: r.name,
      path: r.path,
    }))
    same(
      `discover ${depth}`,
      { Repos: { repos } },
      ask({ Discover: { max_depth: depth, project: plain } })
    )
  }
}

/** Runs one change in two copies of the same repository, and compares the answers and the outcome. */
async function twice(
  what: string,
  build: (root: string) => void,
  theirs: (root: string) => Promise<unknown>,
  ours: (root: string) => Json,
  look: string
): Promise<void> {
  const slug = what.replaceAll(/\W+/g, '-')
  const roots = ['ts', 'bl'].map((side) => join(base, `${slug}-${side}`))
  for (const root of roots) {
    mkdirSync(root)
    build(root)
  }
  const [a, b] = roots as [string, string]
  const answers = [await theirs(a), ask(ours(b))].map((v, i) =>
    JSON.parse(JSON.stringify(v).replaceAll(roots[i] as string, 'ROOT'))
  )
  same(what, answers[0], answers[1])
  const states = roots.map((root) => sh(root, look).replaceAll(root, 'ROOT'))
  same(`${what}: outcome`, states[0], states[1])
}

const TWO = (root: string): void => {
  mkdirSync(join(root, 'repo'))
  sh(
    root,
    `cd repo; ${GIT} init -q; printf '1\\n2\\n3\\n' > f; echo o > other; git add -A; git commit -qm base; git worktree add -q -b work ../work`
  )
}
const LOOK =
  'cd repo; git status --porcelain; cat f; git stash list; cd ../work; git status --porcelain; git log --format=%s'

async function writing(): Promise<void> {
  const move = async (what: string, setup: string, options: Json = {}): Promise<void> =>
    twice(
      `move ${what}`,
      (root) => {
        TWO(root)
        sh(root, setup)
      },
      async (root) => {
        const r = (await moveWorkspace({
          keepConflicts: options.keep_conflicts,
          sourceBranch: 'work',
          sourcePath: join(root, 'work'),
          stashTarget: options.stash,
          targetPath: join(root, 'repo'),
        })) as Json
        const names: Json = {
          'conflict': 'Conflict',
          'conflict-kept': 'ConflictKept',
          'needs-stash': 'NeedsStash',
        }
        const result =
          r.kind === 'ok'
            ? { Done: { files: r.filesChanged, stashed: r.stashedTarget } }
            : r.kind === 'error'
              ? { Failed: { message: r.message } }
              : { [names[r.kind]]: { files: r.files } }
        return { Moved: { result } }
      },
      (root) => ({
        Move: {
          branch: 'work',
          source: join(root, 'work'),
          target: join(root, 'repo'),
          ...options,
        },
      }),
      LOOK
    )
  await move('clean', 'cd work; echo 4 >> f; git commit -qam c; echo new > n')
  await move('nothing', 'true')
  await move('dirty elsewhere', 'echo mine >> repo/other; echo 4 >> work/f')
  await move('overlap', 'echo mine >> repo/f; echo 4 >> work/f')
  await move('overlap untracked', 'echo mine > repo/n; echo 4 >> work/n')
  await move('overlap stashed', 'echo mine >> repo/f; echo 4 >> work/f', { stash: true })
  const clash =
    'cd repo; echo a > f; git commit -qam a; echo keep >> other; cd ../work; echo b > f; git commit -qam b'
  await move('conflict', clash)
  await move('conflict kept', clash, { keep_conflicts: true })

  const origin = (root: string): void => {
    TWO(root)
    sh(root, 'git clone -q repo clone; cd repo; git commit -q --allow-empty -m newer')
  }
  const add = async (
    what: string,
    build: (root: string) => void,
    repo: string,
    from: string,
    refresh: boolean,
    branch = 'aimux/x'
  ): Promise<void> =>
    twice(
      `add worktree ${what}`,
      build,
      async (root) =>
        failure(
          async () =>
            worktree.createGitWorktree({
              baseRef: from,
              branchName: branch,
              refreshBase: refresh,
              repoPath: join(root, repo),
              targetPath: join(root, 'wt'),
            }),
          'Name'
        ),
      (root) => ({
        AddWorktree: {
          base: from,
          branch,
          path: join(root, 'wt'),
          refresh,
          repo: join(root, repo),
        },
      }),
      `cd ${repo}; git worktree list --porcelain; git branch -vv; cd ../wt 2>/dev/null && git log --format=%s || true`
    )
  await add('local', TWO, 'repo', 'main', false)
  await add('fresh', origin, 'clone', 'main', true)
  await add('no origin', TWO, 'repo', 'main', true)
  await add('unknown base', TWO, 'repo', 'nope', false)
  await add('taken branch', TWO, 'repo', 'main', false, 'work')
  await add(
    'failing hook',
    (root) => {
      TWO(root)
      sh(
        root,
        'printf "#!/bin/sh\\nexit 1\\n" > repo/.git/hooks/post-checkout; chmod +x repo/.git/hooks/post-checkout'
      )
    },
    'repo',
    'main',
    false
  )

  const remove = async (what: string, setup: string, force = false): Promise<void> =>
    twice(
      `remove worktree ${what}`,
      (root) => {
        TWO(root)
        sh(root, setup)
      },
      async (root) =>
        failure(async () =>
          worktree.removeGitWorktree({
            force,
            repoPath: join(root, 'repo'),
            targetPath: join(root, 'work'),
          })
        ),
      (root) => ({ RemoveWorktree: { force, path: join(root, 'work'), repo: join(root, 'repo') } }),
      'ls; cd repo; git worktree list --porcelain'
    )
  await remove('clean', 'true')
  await remove('dirty', 'echo x > work/x')
  await remove('dirty forced', 'echo x > work/x', true)
  await remove('gone', 'rm -rf work')
  await remove('broken', 'rm work/.git', true)

  const act = async (
    what: string,
    setup: string,
    theirs: (cwd: string) => Promise<unknown>,
    ours: (cwd: string) => Json
  ): Promise<void> =>
    twice(
      what,
      (root) => {
        TWO(root)
        sh(root, `cd repo; ${setup}`)
      },
      async (root) => failure(async () => theirs(join(root, 'repo'))),
      (root) => ours(join(root, 'repo')),
      'cd repo; git status --porcelain; ls; git log -3 --format=%B'
    )
  const dirty = 'echo x >> f; echo y > new; echo z > "s p"; git add "s p"'
  await act(
    'stage',
    dirty,
    async (c) => writes.gitStage(c, ['f', 'new']),
    (cwd) => ({ Stage: { cwd, paths: ['f', 'new'] } })
  )
  await act(
    'stage nothing',
    dirty,
    async (c) => writes.gitStage(c, ['']),
    (cwd) => ({ Stage: { cwd, paths: [''] } })
  )
  await act(
    'stage missing',
    dirty,
    async (c) => writes.gitStage(c, ['zz']),
    (cwd) => ({ Stage: { cwd, paths: ['zz'] } })
  )
  await act(
    'unstage',
    dirty,
    async (c) => writes.gitUnstage(c, ['s p']),
    (cwd) => ({ Unstage: { cwd, paths: ['s p'] } })
  )
  await act(
    'discard',
    dirty,
    async (c) => writes.gitDiscard(c, ['f', 'new']),
    (cwd) => ({ Discard: { cwd, paths: ['f', 'new'] } })
  )
  await act(
    'commit',
    dirty,
    async (c) => writes.gitCommitStaged(c, { body: 'B', title: 'T' }),
    (cwd) => ({ Commit: { body: 'B', cwd, title: 'T' } })
  )
  await act(
    'commit untitled',
    dirty,
    async (c) => writes.gitCommitStaged(c, { title: ' ' }),
    (cwd) => ({ Commit: { cwd, title: ' ' } })
  )
  await act(
    'checkout missing',
    '',
    // Not git's words for a path: ours never takes the name for one.
    async (c) =>
      worktree.checkoutBranch(c, 'nope').catch(() => {
        throw new Error('fatal: invalid reference: nope')
      }),
    (cwd) => ({ Checkout: { branch: 'nope', cwd } })
  )
  await act(
    'checkout',
    'git branch b2',
    async (c) => worktree.checkoutBranch(c, 'b2'),
    (cwd) => ({ Checkout: { branch: 'b2', cwd } })
  )

  const root = join(base, 'ask')
  mkdirSync(root)
  origin(root)
  sh(
    root,
    'cd work; git commit -q --allow-empty -m w1; echo l >> f; cd ../repo; git branch aimux/orphan; git worktree add -q -b aimux/live ../live'
  )
  const [repo, work] = [join(root, 'repo'), join(root, 'work')]
  same(
    'branches',
    { Names: { names: await worktree.listLocalBranches(repo) } },
    ask({ Branches: { cwd: repo } })
  )
  for (const cwd of [repo, join(root, 'clone'), base]) {
    same(
      'default branch',
      { Name: { name: await worktree.getDefaultBranch(cwd) } },
      ask({ DefaultBranch: { cwd } })
    )
    same(
      'current branch',
      { Name: { name: await worktree.getCurrentBranch(cwd) } },
      ask({ CurrentBranch: { cwd } })
    )
    same(
      'divergence',
      { Divergence: { divergence: await divergence.getBranchDivergence(cwd, 'main', 'work') } },
      ask({ Divergence: { base: 'main', branch: 'work', cwd } })
    )
    same(
      'stat',
      { Stat: { stat: await divergence.getWorkspaceDiffStat(cwd, 'main') } },
      ask({ WorkspaceStat: { base: 'main', path: cwd } })
    )
  }
  same(
    'stat of a changed one',
    { Stat: { stat: await divergence.getWorkspaceDiffStat(work, 'main') } },
    ask({ WorkspaceStat: { base: 'main', path: work } })
  )
  same('orphans', { Count: { count: 1 } }, ask({ PruneOrphans: { repo } }))
  same(
    'branches after',
    { Names: { names: await worktree.listLocalBranches(repo) } },
    ask({ Branches: { cwd: repo } })
  )

  const seeds = join(base, 'seeds')
  write(seeds, {
    '.env': '1',
    '.env.local': '2',
    'a/.env': '3',
    'a/b/c.local': '4',
    'a/b/skip': '5',
    'kept': 'theirs',
  })
  sh(seeds, 'ln -s .env link; mkdir -p .git')
  sh(seeds, `${GIT} init -q; git commit -q --allow-empty -m s`)
  const patterns = ['.env*', '**/*.local', 'a/*', 'link', 'kept', 'nothing*', './a/.env']
  const [t1, t2] = [join(base, 'seed-ts'), join(base, 'seed-bl')]
  mkdirSync(t1)
  await copyWorktreeFiles(seeds, t1, patterns)
  ask({
    AddWorktree: {
      base: 'main',
      branch: 'seeded',
      copy: patterns,
      path: t2,
      refresh: false,
      repo: seeds,
    },
  })
  const list = 'find . -name .git -prune -o -type f -print -o -type l -print | sort'
  same('copied files', sh(t1, list), sh(t2, list))
}

async function pullRequests(): Promise<void> {
  // A `gh` of our own: what it prints and how it ends is what a file says.
  const bin = join(base, 'bin')
  write(bin, { gh: `#!/bin/sh\ncat ${bin}/out; cat ${bin}/err >&2; exit $(cat ${bin}/code)\n` })
  sh(bin, 'chmod +x gh')
  const say = (out: string, err: string, code: number): void =>
    write(bin, { code: String(code), err, out })
  const view = {
    additions: 3,
    baseRefName: 'main',
    body: 'Text\n',
    changedFiles: 1,
    deletions: 1,
    headRefName: 'x',
    isDraft: false,
    mergeStateStatus: 'CLEAN',
    mergeable: 'MERGEABLE',
    number: 12,
    reviewDecision: '',
    state: 'OPEN',
    statusCheckRollup: [
      {
        completedAt: '2026-01-01T00:01:00Z',
        conclusion: 'SUCCESS',
        detailsUrl: 'u',
        name: 'ci',
        startedAt: '2026-01-01T00:00:00Z',
        status: 'COMPLETED',
        workflowName: 'w',
      },
      { __typename: 'StatusContext', context: 'c', state: 'PENDING', targetUrl: 't' },
      { name: 'q', status: 'QUEUED' },
      { conclusion: 'SKIPPED', name: 's', status: 'COMPLETED' },
    ],
    title: 'Title',
    url: 'https://example.com',
  }
  for (const [out, err, code] of [
    [JSON.stringify(view), '', 0],
    ['not json', '', 0],
    ['', 'no pull requests found for branch "x"', 1],
    ['', 'error: boom\nmore', 1],
    ['', 'gh: Bad credentials', 1],
  ] as const) {
    say(out, err, code)
    const r = (await pr.collectPrStatus(base)) as Json
    const result =
      r.kind === 'ok'
        ? {
            Found: {
              checks: r.checks.map((c: Json) => ({
                duration_ms: c.durationMs,
                name: c.name,
                state: c.state,
                url: c.url,
                workflow: c.workflow,
              })),
              pr: {
                additions: r.pr.additions,
                base: r.pr.base,
                body: r.pr.body,
                changed_files: r.pr.changedFiles,
                deletions: r.pr.deletions,
                head: r.pr.head,
                is_draft: r.pr.isDraft,
                merge_state: r.pr.mergeStateStatus,
                mergeable: r.pr.mergeable,
                number: r.pr.number,
                review_decision: r.pr.reviewDecision,
                state: r.pr.state,
                title: r.pr.title,
                url: r.pr.url,
              },
            },
          }
        : r.kind === 'no-pr'
          ? 'NoRequest'
          : { Failed: { message: r.message } }
    const ours = ask({ PullRequest: { cwd: base } })
    same(`pull request ${err || out.slice(0, 10)}`, { PullRequest: { result } }, ours)
  }
}

await reading()
await writing()
await pullRequests()
process.stdout.write(`${passed} the same, ${failed} different\n`)
if (failed > 0) process.exit(1)
