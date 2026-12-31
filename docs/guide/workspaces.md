---
title: Workspaces
description: Per-project git worktrees — create, review against base, and squash-move work between them.
---

# Workspaces

A **workspace** is an extra checkout of the same repository on its own branch,
in its own directory, sharing one `.git`. aimux uses workspaces so you can run
several agents in parallel — each on its own branch in its own folder — without
them stepping on each other's files, lockfiles, or builds.

Workspaces belong to a [project](projects.md): each project has a set of
workspaces, and every tab runs in one of them.

## The workspace set

Each project tracks three kinds of workspace:

- **primary** — the project's original checkout. Always present; can't be
  deleted.
- **aimux-temp** — created by aimux under `AIMUX_WORKTREE_ROOT` (default
  `~/.local/share/aimux/worktrees`, see
  [runtime paths](../reference/runtime-paths.md)). These are
  the ones aimux fully manages: it can create, move, and delete them.
- **external** — worktrees you created outside aimux, which it found with
  `git worktree list`. They show as soon as they are made, by you or by an agent, and leave the list
  when they are removed, unless they still have tabs. aimux leaves their branch alone if you remove them.

## Creating a workspace

![The New workspace dialog, with a task typed in it](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/new-workspace.png)

Press `Ctrl+P` to open the **New workspace** modal. It asks one question —
_What do you want to work on?_ — and derives the rest from your answer:

1. Describe the work. The base defaults to the repository's default branch
   (`origin/HEAD`, falling back to `main` or `master`, or the one set for the project under
   **Settings → Workspaces**); `Tab` switches to it if
   you want to fork from somewhere else.
2. Press `Enter`. The workspace is created straight away.
3. The assistant picker opens on the new workspace. `Terminal` is not offered
   there — a shell cannot take your prompt.
4. Your prompt reaches the assistant on its own, so the workspace starts working
   without you typing anything. Where the CLI takes a prompt as an argument
   (Claude, Codex) it is handed over at launch; elsewhere it is pasted and
   submitted once the assistant is ready. A prompt passed as an argument is
   visible in `ps` to anything running as you — the price of a delivery path with
   no readiness guessing in it.

aimux confirms with a **Created workspace** toast.

### Naming

The workspace and its branch are both named after your prompt — but not with
the same name. The workspace name is yours to read, in the language you wrote
the prompt in. The branch is read by git, by reviewers and by CI, so it is
always English, kebab-case, and under a conventional-commit type:

```
Corriger le décalage du scroll     ← workspace
fix/scroll-drift-on-resize         ← branch
```

A name derived locally from the prompt appears immediately, so the sidebar
never reads `wt-myrepo`, on a throwaway `aimux/…` branch. In the background the
assistant you picked generates both real names in one call; when they land, the
workspace is renamed on screen **and** its branch is renamed with
`git branch -m`. The directory under `AIMUX_WORKTREE_ROOT` keeps its original
slug — git registers worktrees by absolute path, so renaming the directory
would orphan them.

If no headless CLI is available, or the model call fails or times out, the local
name simply stays. Nothing is retried and nothing is reported: it is already a
name derived from what you asked for. The branch is renamed only when the model
answers with one of `feat` `fix` `refactor` `perf` `docs` `test` `chore` `ci`
`style` `build` followed by `/` and a subject — keeping the `aimux/`
placeholder beats inventing a convention.

Your repo has its own convention? Write it down under **Settings → Automation →
Branch naming rules**, or in `aimux.toml`:

```toml
[auto_rename]
branch_instructions = "Prefix with the Jira ticket from the prompt: ABC-123/short-subject"
```

The rules are added to the naming prompt and take precedence over the built-in
`<type>/<subject>` shape; the answer is then only checked for being a valid git
branch name. An edit applies to the next workspace, no restart needed.

Deleting a temp workspace deletes its branch with it, whatever it ended up
called.

`Ctrl+N` never creates a workspace — it only opens a tab in the workspace you
are already in.

## Working in the repo checkout

The **primary** workspace is the repository checkout, and it hosts tabs like
any other. `Ctrl+N` there opens an assistant in the repo directory itself.

That is deliberate, because a worktree is not free. `git worktree add` checks
out the _tracked_ files and nothing else: no `node_modules`, no `.venv`, no build
cache, no local database. aimux copies `.env` over, and the other files you name under
**Settings → Git → Seed new workspaces with**; a setup step can regenerate some of the rest. On plenty of repos the isolation buys
less than it costs, and those repos should not have to pay for it.

So `Ctrl+P` is an offer, not a toll gate: it is the short path to an isolated
branch when you want one — one keystroke, worktree created, assistant started
on your prompt — and the default that keeps parallel agents from colliding.
It is not the only way in.

Opening a project selects one of its workspaces, falling back to the primary
only when the project has none.

## Setup script

The setup step above is a real thing, one script per project:

```text
~/.config/aimux/<profile>/projects/<projectId>/setup.sh
```

It lives outside the repository on purpose. A file at the repo root would only
reach a worktree if it were committed, and a setup script is usually the kind of
thing you do not want to commit. Living in aimux's own directory, one script
serves every workspace of the project — and it runs with the working directory
set to the workspace, so it must use relative paths.

It runs automatically when a workspace is **created**, and never otherwise. Not
when a workspace is merely selected: `j`/`k` cycles workspaces, and a rule keyed
on selection would fire an install in every workspace you scrolled past. The
primary workspace is also excluded — it is your real checkout, and a script that
does `cp .env.example .env` has no business running over it.

Both creation paths are covered, the TUI's `Ctrl+P` and `aimux workspace create`.
A workspace created by the CLI while aimux is closed is the one gap; run it by
hand from the widget.

Write it so it can be run twice in a row, and so it never blocks on a human. A
non-zero exit is reported as a toast and recorded on the workspace.

Two ways to write one. The **Setup** section of the settings screen
(`<Leader>,`) lists every project and lets you type the command straight in,
which is enough when setup is one command; a script that grows past that opens in
your editor. From the widget below, **Create**/**Edit** always goes to the editor,
and **Agent** hands the job to an assistant.

### The setup widget

The **Setup** widget is where the script lives in the UI. It ships hidden —
right-click any widget already in a bar and pick "Show Setup" to place it. Its
top line has two tabs: **Setup**, and **Run** for the
[dev servers](#run-script). Beside them is the state of the one you are on; a
dot after **Run** says that servers run while you look at the setup.

**Create** writes an executable stub and opens it in your `$EDITOR` (the same
editor path the git pane and snippet picker use). **Agent** opens the assistant
picker with a prompt describing what the script has to do; the assistant you pick
inspects the repo and writes it. Both stay available once a script exists — as
**Edit** and **Agent** — so a stub you closed without touching is never a dead
end.

With a script in place the widget shows the run state for the current
workspace — `running`, `✓ ok`, or `✗ exit N` — with the live output
underneath, plus **Run** / **Re-run** and **↗**.

That last one matters. The setup PTY is a real tab, but a hidden one: it is not
in the tab bar, `h` and `l` skip it, and it is never restored from a snapshot.
**↗** promotes it into a normal tab in the main pane, because reading a stack
trace in a bar thirty columns wide is not reading. A promoted tab keeps its last
frame when the script exits instead of closing like an ordinary tab would —
otherwise promoting a failing setup would destroy the output you promoted it to
read.

A `Ctrl+P` workspace runs its setup and its assistant at the same time. The
assistant's prompt is prefixed with a note saying so, so it knows to wait before
running builds or tests.

## Run script

The **Run** tab of the setup widget starts the dev servers of the workspace you
are in, and stops them, with one button. What it starts is a second script, one
per project, beside the setup's:

```text
~/.config/aimux/<profile>/projects/<projectId>/run.sh
```

**Create**/**Edit** and **Agent** write it as they do the setup script, and the
**Run** section of the settings screen takes it as one command. It never starts by
itself: not in a new workspace, not when aimux opens, and not after a restart of
the terminal manager. It runs in the workspace's directory, the primary
workspace included.

```text
 Setup  Run  ● running

 ■ Stop   :20430   ◨   ✎   ↗
```

- **Start** and **Stop** are the same button, and the action `toggle-run`:
  `Leader+r`.
- `:20430` is there once aimux [finds a web server](servers.md) in the run, and
  opens it in your browser. With several it reads `:20430+`, and asks which.
- **◨** shows its page beside the panes, or puts it away: see [Live page](live-page.md).
- **↗** puts the output in a normal tab. Closing that tab stops the servers.
- The state is `running`, `stopping`, `stopped`, or `✗ exit N` when the script
  ended by itself, with its last output kept below. A stop is not a failure.

Each workspace has a run of its own: starting one leaves the others alone, and
they go on while you are in another workspace or project, and once aimux is
closed. The widget finds them again. Deleting a workspace stops its servers
first.

### Writing it

Stay in the foreground: the run lasts as long as the script. With several
servers, start each with `&` and end with `wait`:

```bash
#!/usr/bin/env bash
set -euo pipefail

(cd web && exec npm run dev -- --port "$AIMUX_PORT") &
(cd api && exec npm run dev -- --port "$((AIMUX_PORT + 1))") &
wait
```

**Stop** asks the script and everything it started to end (`SIGTERM`), children
of children and those that left the terminal included, and kills what is left
after three seconds. The button says `stopping` until nothing is left, so the
ports are free when it says `stopped`. What does not run as a process of yours,
such as a container, needs a `trap` in the script.

### `$AIMUX_PORT`

The script gets a port in `$AIMUX_PORT`, and decides whether to use it. Each
workspace has its own, between 20000 and 29990, and keeps it from one run to the
next, so a bookmark goes on working. The nine ports after it are given to no
other workspace, for the other servers of the same run. When another program
already answers on the port, that run gets the next free one; only the first of
the ten is checked.

### Its button

A light passes over the button while the servers come up or go down, and each
press has a short sound, at the volume of the
[notifications](settings.md#notification-sound). **Settings → Run** turns either
off, and so do `run.animation` and `run.sound` in
[`aimux.toml`](../reference/config-reference.md#run). The button is still while
the servers run.

## In the sidebar

Each project is a heading, and every one of its workspaces gets a row beneath
it — the repo checkout included, listed as **root**. A row is two lines: the
workspace's name, with its branch under it, and the churn since its fork point
on the right.

```
• aimux                                    +
  root
    main
? scroll drift fix                   +142 -37
    fix/scroll-drift-on-resize
```

The heading is not a place the cursor stops. `j` / `k` move between workspace
rows; clicking a heading takes you to that project's **root**.

The column on the left of each row says what that workspace's assistants are
doing, for every project rather than only the one you are in:

| Glyph   | Meaning                                                 |
| ------- | ------------------------------------------------------- |
| `?`     | an assistant is waiting on an answer                    |
| spinner | an assistant is working                                 |
| `●`     | an assistant finished a turn and you haven't looked yet |

The `●` clears when you enter the workspace, open one of its tabs, or its
assistants go back to work. A sound plays on the first two — see **Settings →
Notifications**, where `off` turns it off.

The project heading stays out of it: it could only ever say "somewhere below",
and the rows underneath say which one. It falls back to `?` / spinner for its
whole project in the one case where the rows cannot speak: a daemon older than the
interface. Restart it with `aimux restart-daemon`.

The tab that rang carries the same `●` in the tab bar, next to its name, so the
sound points at one tab rather than just happening; it clears when you open that
tab or when it goes back to work. A tab that is merely idle shows nothing —
every tab you are not watching is idle, so a dot that is always on could not
also mean "this one wants you".

The churn counts come from a fork point, which only aimux-created workspaces
record — **root** and externally-discovered workspaces show none.

## Reviewing a workspace against its base

In [git mode](git-mode.md), press **`b`** to toggle **review vs base**. Instead
of the working-tree-vs-`HEAD` view, the pane shows everything the workspace has
changed since it branched off — its merge-base with the base ref through the
current working tree, i.e. commits **plus** staged and unstaged changes. The
file section and status bar read `vs <base>`.

This is exactly the set of changes a **move** will bring over, so reviewing here
matches what you'll land.

## Moving a workspace's changes

Move squashes everything a workspace changed since its fork point — commits,
staged, unstaged, and untracked — into another workspace's working tree, **staged
and uncommitted**. You then test it with a single dev server, review, and commit.

Two ways to start a move:

- **Git mode → `m`** — opens the move picker as an overlay on the git view.
- **Tab right-click → "Move workspace"** — moves that tab's workspace; opens the
  picker over the normal view (no git mode). Offered only when the tab's
  workspace has a branch and there's another workspace to land in.

In the picker:

| Key                  | Action                              |
| -------------------- | ----------------------------------- |
| `j` / `k`, `↑` / `↓` | Choose the target workspace         |
| `d`                  | Toggle **delete source after move** |
| `Enter`              | Run the move                        |
| `Esc`                | Cancel                              |

When the move succeeds, aimux switches you to the **target** workspace with the
changes staged, ready to review and commit, and shows a success toast. If
**delete source** was on, the source's terminals are closed and the workspace is
removed.

Safety:

- The **target must be clean** — a move into a dirty workspace is refused (so two
  change sets are never silently fused).
- On **conflict** the move aborts and leaves both workspaces untouched; nothing
  is lost. Resolve and retry.

## Removing a workspace

Right-click the workspace in the projects list and choose **Remove workspace**. It asks first.

Removing deletes the folder **with everything not committed in it**, for a worktree you made yourself as
well, and closes the tabs running there. The branch goes too when aimux created the workspace. The primary
cannot be removed.

Moving with **delete source** is the other way a workspace gets removed — once
its work has landed in the target.
