#!/usr/bin/env python3
"""Times what one waits for in a built aimux, in a throwaway home with 8 projects, 40 checkouts and a large repository.
  release/bench.py BINARY            its times
  release/bench.py BEFORE AFTER      both, by turns; fails when something got slower
Needs Python 3.9 and git. Takes about a minute, two for both, on a machine that has nothing else to do."""
import fcntl, json, os, pty, re, select, shutil, signal, statistics, struct, subprocess, sys, tempfile, termios, time

ROUNDS = 5
# Slower by this much, and by this many milliseconds, is no chance.
WORSE, LEAST = 1.4, 3.0
CSI = re.compile(rb'\x1b\[([<>=?]?)([0-9;:]*)([ !"$\']?)([@-~])')


class Term:
    """A program on a terminal of 160 by 48, answering what aimux asks as Ghostty does. Knows the text on it, no colours."""

    def __init__(self, argv, cwd, env, cols=160, rows=48):
        self.cols, self.rows, self.x, self.y = cols, rows, 0, 0
        self.grid = [[' '] * cols for _ in range(rows)]
        self.rest_of, self.out, self.last, self.dead = b'', b'', ' ', False
        self.since = self.at = time.perf_counter()
        self.pid, self.fd = pty.fork()
        if self.pid == 0:
            os.chdir(cwd)
            os.execve(argv[0], argv, env)
        fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack('HHHH', rows, cols, cols * 10, rows * 20))
        os.set_blocking(self.fd, False)

    def text(self):
        return '\n'.join(''.join(row) for row in self.grid)

    def answer(self, b):
        for m in re.finditer(rb'\x1b\](1[0-9]);\?', b):
            self.out += b'\x1b]' + m[1] + b';rgb:2828/2c2c/3434\x1b\\'
        for m in re.finditer(rb'\x1b\]4;(\d+);\?', b):
            self.out += b'\x1b]4;' + m[1] + b';rgb:8080/8080/8080\x1b\\'
        if b'\x1b[>q' in b or b'\x1b[>0q' in b:
            self.out += b'\x1bP>|ghostty 1.3.1\x1b\\'
        if b'\x1b[c' in b:
            self.out += b'\x1b[?62;22c'

    def feed(self, b):
        self.answer(b)
        b, self.rest_of, i = self.rest_of + b, b'', 0
        while i < len(b):
            c = b[i]
            if c == 27:
                if i + 1 >= len(b):
                    break
                if b[i + 1] == ord('['):
                    m = CSI.match(b, i)
                    if m:
                        self.control(m)
                        i = m.end()
                        continue
                    if len(b) - i < 64:
                        break
                elif b[i + 1] in b']P_^X':
                    ends = [e for e in (b.find(b'\x1b\\', i + 2), b.find(b'\x07', i + 2) if b[i + 1] == ord(']') else -1) if e >= 0]
                    if not ends:
                        break
                    i = min(ends) + (1 if b[min(ends)] == 7 else 2)
                    continue
                i += 3 if b[i + 1] in b'()*+#' else 2
            elif c < 32:
                if c == 13: self.x = 0
                if c == 10: self.y = min(self.rows - 1, self.y + 1)
                if c == 8: self.x = max(0, self.x - 1)
                i += 1
            else:
                n = 1 if c < 128 else 2 if c < 0xe0 else 3 if c < 0xf0 else 4
                if i + n > len(b):
                    break
                self.put(b[i:i + n].decode('utf8', 'replace')[0])
                i += n
        self.rest_of = b[i:]

    def put(self, c):
        self.last = c
        if self.x < self.cols:
            self.grid[self.y][self.x] = c
        self.x += 1

    def control(self, m):
        if m[1]:
            return
        p, k = [int(x or 0) for x in m[2].replace(b':', b';').split(b';')], chr(m[4][0])
        n = max(1, p[0])
        if k in 'Hf': self.y, self.x = min(self.rows, n) - 1, min(self.cols, max(1, p[1] if len(p) > 1 else 1)) - 1
        elif k == 'G': self.x = n - 1
        elif k == 'd': self.y = min(self.rows, n) - 1
        elif k == 'A': self.y = max(0, self.y - n)
        elif k == 'B': self.y = min(self.rows - 1, self.y + n)
        elif k == 'C': self.x = min(self.cols - 1, self.x + n)
        elif k == 'D': self.x = max(0, self.x - n)
        elif k == 'J' and p[0] == 2: self.grid = [[' '] * self.cols for _ in range(self.rows)]
        elif k in 'KX':
            for x in range(self.x, self.cols if k == 'K' else min(self.cols, self.x + n)): self.grid[self.y][x] = ' '
        elif k == 'b':
            for _ in range(n): self.put(self.last)

    def pump(self, seconds):
        end = time.perf_counter() + max(0, seconds)
        while True:
            r, w, _ = select.select([self.fd], [self.fd] if self.out else [], [], max(0, end - time.perf_counter()))
            try:
                if w: self.out = self.out[os.write(self.fd, self.out):]
                if r:
                    b = os.read(self.fd, 1 << 18)
                    self.at = time.perf_counter()
                    self.feed(b)
                    if b: return True
                    self.dead = True
            except BlockingIOError:
                time.sleep(.0005)
            except OSError:
                self.dead = True
            if self.dead or time.perf_counter() >= end:
                return False

    def until(self, wanted, limit=5):
        """Milliseconds from the last key, or the start, until `wanted` is on screen."""
        seen = wanted if callable(wanted) else lambda text: wanted in text
        end = time.perf_counter() + limit
        while time.perf_counter() < end and not self.dead:
            if self.pump(end - time.perf_counter()) and seen(self.text()):
                return (self.at - self.since) * 1000
        sys.exit(f'FAILED: never on screen: {wanted}\n' + self.text())

    def key(self, k, then=None):
        self.since = time.perf_counter()
        self.out += k.encode()
        return self.until(then) if then else None

    def rest(self, seconds):
        end = time.perf_counter() + seconds
        while time.perf_counter() < end and not self.dead:
            self.pump(end - time.perf_counter())

    def close(self):
        for sig in (signal.SIGTERM, signal.SIGKILL):
            if os.waitpid(self.pid, os.WNOHANG)[0]: break
            os.kill(self.pid, sig)
            for _ in range(30):
                self.rest(.01)
                if self.dead: break
        else:
            os.waitpid(self.pid, 0)
        os.close(self.fd)


def git(at, *args):
    subprocess.run(['git', '-C', at, '-c', 'user.name=x', '-c', 'user.email=x@x', '-c', 'commit.gpgsign=false', *args],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def lines(n):
    return ''.join(f'    let value{i} = "some text"; // {i}\n' for i in range(n))


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f: f.write(text)


def repositories(root):
    """Project 0 is large, with 250 changes; each has 4 worktrees. Answers their catalog."""
    now, projects = '2026-01-01T10:00:00.000Z', []
    for p in range(8):
        at = f'{root}/repos/p{p}'
        os.makedirs(at)
        git(at, 'init', '-q', '-b', 'main')
        for i in range(0 if p else 12000): write(f'{at}/src/m{i % 60}/s{i % 7}/f{i}.ts', lines(20))
        write(at + '/large.ts', lines(8000))
        git(at, 'add', '-A')
        git(at, 'commit', '-qm', 'one')
        for c in range(5 if p else 100): git(at, 'commit', '-q', '--allow-empty', '-m', f'commit {c}')
        spaces = [('root', at, 'primary', 'main')]
        for w in range(1, 5):
            git(at, 'worktree', 'add', '-q', '-b', f'b{w}', f'{at}-{w}')
            write(f'{at}-{w}/large.ts', lines(8000) + 'more\n' * 7)
            spaces.append((f'b{w}', f'{at}-{w}', 'external', f'b{w}'))
        for i in range(0 if p else 150): write(f'{at}/src/m{i % 60}/s{i % 7}/f{i}.ts', lines(50))
        for i in range(0 if p else 100): write(f'{at}/new{i}.md', lines(10))
        write(at + '/large.ts', lines(8000).replace('0 = ', '0 =  '))
        write(at + f'/seen{p}', 'new\n')
        projects.append(dict(
            id=f'p{p}', name=f'project{p}', projectPath=at, order=p, createdAt=now, updatedAt=now,
            lastOpenedAt=f'2026-01-01T1{8 - p}:00:00.000Z', activeWorkspaceId=f'w{p}-root',
            workspaces=[dict(id=f'w{p}-{n}', name=n, path=d, repoRoot=at, source=s, createdByAimux=False, branch=b,
                             createdAt=now, updatedAt=now, **({} if b == 'main' else dict(baseRef='main'))) for n, d, s, b in spaces]))
    return dict(version=2, projects=projects)


class Aimux:
    def __init__(self, binary, root, name, catalog):
        self.root, self.repo, self.times = f'{root}/{name}', root + '/repos/p0', {}
        # A copy of our own: its path tells our processes from those of any other aimux.
        self.binary = self.root + '/aimux'
        os.makedirs(self.root + '/run')
        shutil.copy(binary, self.binary)
        self.env = dict(
            PATH=os.environ['PATH'], HOME=self.root + '/home', XDG_RUNTIME_DIR=self.root + '/run', AIMUX_PROFILE='bench',
            SHELL='/bin/sh', PS1='$ ', TERM='xterm-256color', COLORTERM='truecolor', LANG='en_US.UTF-8',
            AIMUX_DISABLE_UPDATE_CHECK='1', AIMUX_NO_COMPLETION_INSTALL='1', AIMUX_NO_USAGE_ROLLUP='1')
        config = self.root + '/home/.config/aimux/bench'
        self.catalog = config + '/aimux-projects.json'
        write(self.catalog, json.dumps(catalog))
        write(config + '/aimux.toml', '[captures]\nshortcut = ""\noffer = false\n')
        for p in range(2):
            tab = json.loads(self.run('tab', 'create', '--project', f'project{p}', '--assistant', 'terminal', '--command', '/bin/sh'))
            self.run('tab', 'send', '--enter', '--project', f'project{p}', tab['tabId'], f'echo ready-$(({p}+40))')
        time.sleep(.5)
        # Making the tabs left project 1 the last one opened.
        with open(self.catalog) as f: kept = json.load(f)
        for p in kept['projects']: p['lastOpenedAt'] = f"2026-01-01T1{8 - int(p['id'][1:])}:00:00.000Z"
        self.first = json.dumps(kept)

    def run(self, *args, say=None):
        done = subprocess.run([self.binary, *args], env=self.env, cwd=self.repo, capture_output=True, text=True, input=say or '')
        if done.returncode: sys.exit(f'FAILED: aimux {" ".join(args)}\n{done.stdout}{done.stderr}')
        return done.stdout

    def note(self, what, ms):
        self.times.setdefault(what, []).append(ms)

    def command(self, what, *args, say=None):
        since = time.perf_counter()
        out = self.run(*args, say=say)
        self.note(what, (time.perf_counter() - since) * 1000)
        if '"Failed"' in out: sys.exit(f'FAILED: {what}: {out[:300]}')

    def commands(self):
        for _ in range(2):
            self.command('aimux version', 'version')
            self.command('aimux project list', 'project', 'list')
            self.command('aimux tab list', 'tab', 'list', '--project', 'project0')

    def git(self):
        def file(path, status='M', section='unstaged'):
            return dict(path=path, status=status, section=section, added=1, removed=1, renamed_from=None, repo='', counted=True)

        def ask(what, **request): self.command(what, 'git-task', say=json.dumps(request))
        now = dict(head_offset=0, compare_ref='')
        ask('changed files of a large repository', Status=dict(project=self.repo, repos=[], quick=True, **now))
        ask('the same with their lines counted', Status=dict(project=self.repo, repos=[], **now))
        ask('diff of a small file', Diff=dict(cwd=self.repo, file=file('src/m0/s0/f0.ts'), **now))
        ask('diff of 8000 lines', Diff=dict(cwd=self.repo, file=file('large.ts'), **now))
        ask('diff of a new file', Diff=dict(cwd=self.repo, file=file('new1.md', '?', 'untracked'), **now))
        ask('log', Log=dict(cwd=self.repo, count=300, merges=True))

    def screen(self):
        with open(self.catalog, 'w') as f: f.write(self.first)
        t = Term([self.binary], self.repo, self.env)
        try:
            self.note('start: first screen', t.until('project0'))
            self.note('start: the tab shown', t.until(lambda s: 'ready-40' in s) if 'ready-40' not in t.text() else (t.at - t.since) * 1000)
            self.note('start: lines changed in 6 workspaces', t.until(lambda s: s.count('+7') >= 6))
            t.rest(.3)
            for what in ('git log, first time', 'git log, again'):
                self.note(what, t.key('\x17o', 'commit 99'))
                t.rest(.15)
                t.key('\x1b')
                t.rest(.15)
            # Down to the next project, up again, and once more.
            for what in ('another project: its changes, first time', 'another project: its changes, again'):
                for _ in range(4):
                    t.key('j')
                    t.rest(.16)
                self.note(what, t.key('j', 'seen1'))
                t.rest(.2)
                for _ in range(5):
                    t.key('k')
                    t.rest(.16)
            t.key('i')
            t.rest(.2)
            for c in 'QZJXVQZJXV':
                n = t.text().count(c)
                self.note('a key typed, until shown', t.key(c, lambda s: s.count(c) > n))
                t.rest(.03)
            t.key('\x15')
            t.rest(.05)
        finally:
            t.close()

    def ours(self):
        found = subprocess.run(['ps', '-A', '-o', 'pid=,command='], capture_output=True, text=True).stdout
        return [int(l.split()[0]) for l in found.splitlines() if l.split(None, 1)[1:] and l.split(None, 1)[1].startswith(self.binary)]

    def stop(self):
        for sig in (signal.SIGTERM, signal.SIGKILL):
            for pid in self.ours(): os.kill(pid, sig)
            for _ in range(50):
                if not self.ours(): return
                time.sleep(.02)


def main():
    if len(sys.argv) not in (2, 3) or sys.argv[1].startswith('-'): sys.exit(__doc__)
    # Short, because a Unix socket path has about 100 bytes; resolved, because /tmp is a link on macOS.
    root, all = os.path.realpath(tempfile.mkdtemp(prefix='axb.', dir='/tmp')), []
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(143))
    try:
        catalog = repositories(root)
        for i, binary in enumerate(sys.argv[1:]): all.append(Aimux(binary, root, str(i), catalog))
        for n in range(ROUNDS):
            for a in all if n % 2 == 0 else all[::-1]:
                a.commands()
                a.git()
                a.screen()
    finally:
        for a in all: a.stop()
        shutil.rmtree(root, ignore_errors=True)
    slower = []
    for what in all[0].times:
        ms = [statistics.median(a.times[what]) for a in all]
        said = f'{what:42}' + ''.join(f'{m:8.1f} ms' for m in ms)
        if len(ms) == 2:
            said += f'   x{ms[0] / ms[1]:.1f}'
            if ms[1] > ms[0] * WORSE and ms[1] - ms[0] > LEAST: slower.append(what)
        print(said)
    if slower: sys.exit('SLOWER: ' + '; '.join(slower))


main()
