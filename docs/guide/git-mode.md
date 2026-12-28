---
title: Git Mode
description: In-app review, diff view, stage, commit, and push workflow.
---

# Git Mode

Git mode is a dedicated in-app workflow for reviewing, staging, committing,
and pushing changes without leaving `aimux`.

![Git mode: the changed files, and the diff of one of them side by side](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/git-mode.png)

Enter it with `Ctrl+D` from navigation. Exit with `Esc`.

## Overview

Git mode splits the screen into two regions:

- **Panel (left)** — file tree of the working copy, grouped into _Staged
  Changes_, _Changes_, and _Untracked_.
- **Diff view (right)** — the diff of the currently selected file, with
  syntax highlighting.

The active file is selected in the panel; the diff view follows.

## The Panel

Each row is either a folder or a file. Files show a status letter (`M`,
`A`, `D`, `R`, `C`, `U`, `?`) and, when available, numstat counters
(`+N −N`).

Folder rows and file rows use distinct text colors so the hierarchy is
visible at a glance.

Two list layouts are available and the choice is persisted per profile:

- `tree` — folders are collapsible, indentation reflects depth
- `flat` — one row per file, with the directory shown dimmed after the
  basename

In a large repository the files are listed first, and their line counts (`…`
until then) follow. A folder git does not track with more than 1000 files is a
single row, `out/`, marked _folder_: `s` stages it whole, and `d` refuses to
delete it. If it is a build, add it to `.gitignore`.

A file over 1 MB is shown with 50 lines around each change rather than whole,
and of an immense diff only the first 2 MB, which a line at the top says. Files
over 32 MB are listed without counts or a diff.

Toggle between them with `t`.

## The Diff View

Two layouts:

- `stacked` (default) — classic unified diff with `+` / `−` gutters
- `split` — old on the left, new on the right, row-aligned

Toggle with `v`.

Unchanged context is progressively folded; the view auto-focuses on the
first change so reviewing a large file doesn't start from the top of an
unchanged prologue.

Syntax highlighting uses the colors of the active theme.

### Markdown

A changed `.md` / `.markdown` file is shown as the document it renders to:
headings, lists, tables, quotes and code blocks drawn in the theme's
Markdown colours, with the diff marked on top of them.

- an edited paragraph, heading or list item stays one block, with the
  words that changed highlighted (removed ones also struck through)
- added and removed blocks are tinted, and signed `+` / `-` in the gutter;
  an edited one is signed `~`
- code blocks are highlighted and diffed line by line; tables
  row by row
- `v` switches between one interleaved document (`stacked`) and the two
  versions side by side, aligned block by block (`split`)
- long runs of unchanged blocks fold away; click a fold to open it, or
  press `e` to open them all
- images that point at a file in the repo are drawn in a Kitty-compatible
  terminal (from the working tree, on both sides); others show as their
  alt text and link. One that is missing or cannot be drawn says so in its
  place, and so does a link that leads out of the repository

`r` switches to the plain line diff of the source, and back.

### Images

A changed image is drawn, the old one beside the new one, no larger than it
is, with its format, its size and its dimensions below. Photos are shown the
way they were held. Of an animation it is the first picture. The images above
and below in the list are made ahead, so that going through them does not wait.

| Kinds | Needs |
| ----- | ----- |
| PNG, APNG, JPEG, WebP, GIF, BMP, SVG | nothing |
| ICO, CUR, ICNS, PSD, PSB, TGA, QOI, Radiance HDR, PPM, PGM, PBM, PAM | nothing |
| Camera files: CR2, CR3, NEF, ARW, DNG, ORF, RW2, RAF, PEF, SRW… | nothing: the picture the camera put inside is shown |
| HEIC, HEIF, AVIF, JPEG XL, JPEG 2000, TIFF, DDS | nothing on macOS; ffmpeg or ImageMagick on Linux |
| OpenEXR | ffmpeg |

The first kinds are read up to 32 MB, the others up to 256 MB. What cannot be
drawn says why: a file cut short, a program that is missing, an SVG that takes
longer than 5 seconds.

A symbolic link to an image is followed inside the repository. One that leads
out of it is shown as git has it, as the path it holds.

### Videos and sounds

A changed video (MP4, MOV, WebM, MKV, AVI, MPEG, WMV, FLV, 3GP, OGV, MXF…, up
to 1 GB) shows both versions at the same moment, with their length, dimensions,
frames a second and codecs below.

- `↑` / `↓`, `Ctrl+U` / `Ctrl+D`, the mouse wheel — previous / next moment, up
  to 24 of them evenly apart

A changed sound (MP3, WAV, FLAC, OGG, Opus, M4A, AAC, AIFF, WMA…) shows how
loud it is from beginning to end, on both sides.

Both take [ffmpeg](https://ffmpeg.org) (`brew install ffmpeg`,
`apt install ffmpeg`). The version git holds is written for it to
`~/.local/state/aimux-<profile>/captures-of-git`, and removed after an hour.

`.ts` and `.mts` files are taken for TypeScript, not for video.

### Documents, archives, databases

What these hold is told as text, and compared line by line like any other
file. Nothing has to be installed.

| Kinds | Shown as |
| ----- | -------- |
| Word, OpenDocument text, RTF, EPUB | paragraphs, headings, lists and tables |
| Excel, OpenDocument spreadsheets | a line for each row, with cells, values and formulas |
| PowerPoint, OpenDocument presentations | slides, with their notes |
| ZIP and its kin (JAR, APK, IPA, WHL, VSIX…), TAR, TGZ | what is inside, with sizes and checksums |
| GZ, ZST | the text inside, or its size and checksum |
| SQLite | the schema, and the first 2000 rows of each table |
| Binary property lists, `.mo` translations | their keys and values |

They are read up to 128 MB, and told up to 2 MB of text. A change of
formatting alone does not show: then it says that what the file holds is the
same. Older `.doc`, `.xls` and `.ppt`, and XZ, BZ2, 7z and RAR, stay binary.

### Fonts

A TTF, OTF, TTC, WOFF or WOFF2 shows a sheet of its letters, digits and a
sentence, the old one beside the new one.

### PDFs

A changed `.pdf`, or an Illustrator `.ai` that has a PDF inside (up to 15 MB),
is shown as pages, not as a binary placeholder: the old page on the left, the
new one on the right, scaled to fit. Pages are compared by how they render, so
the header lists the pages that actually look different, and the view opens on
the first of them.

- `↑` / `↓`, `Ctrl+U` / `Ctrl+D`, the mouse wheel — previous / next page,
  changed or not

Rendering needs [poppler](https://poppler.freedesktop.org)
(`brew install poppler`, `apt install poppler-utils`).

### Git LFS

What [Git LFS](https://git-lfs.com) keeps is shown like any other file. When
one side was not downloaded, it says so: `git lfs pull` gets it.

Pictures of any kind need a Kitty-compatible terminal (Kitty, Ghostty,
WezTerm). In another one, sizes, lengths and dimensions are still told.

## Keybindings

Actions on the selected file:

| Key   | Action                                           |
| ----- | ------------------------------------------------ |
| `a`   | Stage                                            |
| `A`   | Stage everything                                 |
| `d`   | Unstage / delete (two-press for destructive ops) |
| `D`   | Unstage everything                               |
| `c`   | Open the commit modal                            |
| `o`   | Open the file in your editor                     |
| `p`   | Push                                             |
| `b`   | Toggle review vs base (workspaces)               |
| `m`   | Move this workspace's changes into another       |
| `v`   | Toggle split / stacked diff                      |
| `r`   | Toggle rendered / source diff for Markdown       |
| `e`   | Expand / collapse all folds                      |
| `x`   | Mark / unmark the file reviewed                  |
| `H`   | Hide / show reviewed files                       |
| `J`   | Next change in the diff                          |
| `K`   | Previous change in the diff                      |
| `y`   | Copy the change with its location                |
| `Y`   | Add the change to the agent's prompt             |
| `t`   | Toggle flat / tree list                          |
| `T`   | Join folders that hold a single folder, or not   |
| `[`   | Older commit (HEAD~N → N+1)                      |
| `]`   | Newer commit (HEAD~N → N-1)                      |
| `?`   | Help (scoped to git mode)                        |
| `/`   | Filter the file list                             |
| `Esc` | Clear the file filter, then exit git mode        |

Navigation in the panel:

- `j` / `k` — next / prev entry (files and folders)
- `Ctrl+N` / `Ctrl+P` — next / prev file (skips folders)
- `h` / `l` — toggle the selected folder
- `Left` / `Right` — collapse / expand the selected folder

Filtering the file list:

- `/` — open the filter bar at the top of the file list; the list narrows as
  you type (case-insensitive match on the path) and the diff follows the
  first match
- `Enter` — keep the filter; the bar stays up showing it and the match count
- `Esc` — cancel, putting back the filter you had before
- `Ctrl+N` / `Ctrl+P` (or `Down` / `Up`) — next / prev match while typing

The filter is dropped when you leave git mode.

Diff view scroll and layout:

- `Down` / `Up` — scroll one line
- `Ctrl+D` / `Ctrl+U` — page down / page up
- `Ctrl+L` — widen the file-bar pane
- `Backspace` / `Ctrl+H` — narrow the file-bar pane

## Reviewing an Agent's Changes

Three habits for going through a large change set, file by file:

- **Reviewed marks.** `x` marks the selected file reviewed: its status letter
  becomes `✓`. A mark remembers the file's line counts, so when the agent
  edits the file again it reads as unreviewed by itself. Staging keeps the
  mark. `H` hides reviewed files from the list, and with them hidden, marking
  a file moves the selection to the next one. Marks last for the session and
  are dropped when you switch workspace.
- **Change navigation.** `J` / `K` scroll to the next / previous change —
  a run of added and removed lines — in split and stacked layouts alike.
- **Feedback with context.** `y` copies the change at the top of the view
  with its location, ready to paste:

  ````text
  src/server.ts:42-48
  ```diff
  -const port = 3000
  +const port = Number(process.env.PORT ?? 3000)
  ```
  ````

  `Y` pastes the same text into the prompt of the agent the git view was
  opened over (or the workspace's first running agent) without sending it,
  so you can gather several changes, add a sentence, and send them as one
  message.

The destructive `d` requires two presses on unstaged or untracked files
(the first arms the action, the second confirms) to prevent accidental
data loss.

## Walking History

`[` and `]` shift a `HEAD~N` offset, to older and to newer commits. At `N=0` (default) the panel shows the
usual Staged / Changes / Untracked split against `HEAD`. At `N>0` the panel
collapses into a single **HEAD~N** section listing every file that differs
between `HEAD~N` and the working tree; the diff view and binary
detection use `HEAD~N` as the baseline, and untracked files still appear
since they aren't in any commit.

While the offset is non-zero:

- `a` / `d` / `c` / `p` are disabled and surface a one-line message; the
  status-bar footer drops them from its hint list so you see only the keys
  that actually do something.
- The current offset is shown above the panel and in the status bar.
- Pressing `[` past the oldest available commit clamps the offset and shows
  `no older commit — clamped to HEAD~N`.

Leaving git mode (`Esc`) resets the offset back to `0`.

## Git Log

`Leader+o`, from `navigation` or while typing in a terminal, opens the history of the active
workspace's repository over the whole screen: its commits on the left, and on the right what the
selected one says and the files it touched, each with git's own `+`/`-` bar.

![The git log: commits on the left, the selected one on the right](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/git-log.png)

| Key               | Action                                |
| ----------------- | ------------------------------------- |
| `j` / `k`         | Next / previous commit                |
| `Ctrl+D` `Ctrl+U` | Scroll the files by half their height |
| `Enter`           | Open git mode on this commit          |
| `r`               | Read the log again                    |
| `q` / `Esc`       | Close                                 |
| `?`               | Help                                  |

The mouse works too: pointing at a commit selects it, and the wheel scrolls the side it is over.

There is no diff here, because git mode is the screen for one. `Enter` parks it on the commit before
the selected one, as `[` would: on the newest commit that shows exactly its changes, further back
everything since. A commit that came in with a merge opens at that merge.

The log is read when you open it and when you press `r`. **Commits in the log**, **Merge commits in the
log** and **Files kept per commit**, in the Git section of the [settings](settings.md), say how much of
it is read; in `aimux.toml` they are:

```toml
[git_pane]
log_count = 200
log_merges = true
log_lines = 500
```

The keys are the `git-log` mode, which you can [change](keymaps.md) like any other.

## Workspace review & move

Two git-mode bindings act on [workspaces](workspaces.md):

- `b` toggles **review vs base** — the diff against the workspace's fork point
  (everything it changed since branching) instead of vs `HEAD`.
- `m` opens the **move picker** to squash this workspace's changes into another.

See the [Workspaces guide](workspaces.md) for the full flow.

## The Git Pane: diff / github

Full-screen git mode is one of two faces on the repo. The sidebar git pane
(`G` toggles it) carries the same file tree plus a second tab:

- **diff** — the working-copy panel, same as git mode
- **github** — the open pull request for the current branch: title, body,
  and every CI check with its state and duration

Press `g` in navigation mode to switch between them, or click either tab
label. The github tab reads `gh pr view`, so it needs the
[GitHub CLI](https://cli.github.com) authenticated for the repo; without a
PR it says so rather than staying blank. Clicking a check row opens that
run in the browser, and clicking the PR row opens the PR.

When a PR exists, the row above the tabs replaces the branch line — it
already carries the branch identity — and offers a merge confirmation
inline.

## Help Modal

Press `?` inside git mode to open a help modal scoped to git-mode
bindings. The modal renders as an overlay on top of the git view: the
selection, scroll position, split / stacked toggle, and fold state all
stay intact behind it, and closing with `Esc` returns you to exactly
where you left off.

The same `?` in navigation mode opens the full help modal with every
mode listed.

## Commit Flow

`c` opens a two-field commit modal:

- `title` — subject line
- `body` — optional longer description

`Tab` switches fields, and `Enter` goes from the title to the body, where it is a new line. `Ctrl+Enter`
commits what is staged; `Esc` returns to git mode.

`p` pushes the current branch.

## Multi-repo Projects

When a project's folder contains nested git repositories — for
example a project folder holding several sibling repos — aimux discovers
them automatically and aggregates their status into a single git panel.

### What you see

- Every changed file from every discovered repo is listed inside the same
  Staged / Changes / Untracked sections.
- Within each section, files are grouped by repo first and by path second,
  so all of `api/`'s changes stay together before `web/`'s.
- In **flat** list mode (`t`), each file gets a short disambiguating prefix
  between the status letter and the path. Prefixes use just the first
  letter of the sub-repo name, extended to 2 or 3 letters only when needed
  to stay unique:

  ```text
  M a src/server.ts          ← from `api/`
  M a src/middleware.ts      ← from `api/`
  M w src/app.tsx            ← from `web/`
  ```

  If the project's own folder is itself a repo, its files have no
  prefix and appear first.

- **Tree** mode keeps the normal path hierarchy — the sub-repo folders
  naturally group their files, so no extra prefix is shown.

### What it changes

- Stage / unstage / discard / commit / diff all route to the right repo
  for the selected file — no manual `cd` required.
- The branch label above the panel reflects the root repo's branch (or the
  first discovered sub-repo when the root isn't a repo).
- Walking history with `[` / `]` targets the root/fallback repo: `HEAD~N`
  across disparate repos doesn't compose cleanly, so history view reverts
  to a single-repo view while the offset is non-zero.

### Configuration

Multi-repo is **enabled by default** with a depth of 1. To change the depth
or turn it off, in `aimux.toml`:

```toml
[multi_repo]
enabled = true
max_depth = 1
```

- `max_depth = 1` scans the direct children of the project's folder. Use `2` (up
  to `5`) to descend further for deeply nested layouts.
- Discovery is performed **once per session** (cached by folder and depth) so opening a project with many repos remains cheap.
- Directory names starting with `.` and common build directories
  (`node_modules`, `target`, `dist`, `build`) are skipped.

Set `enabled = false` to fall back to the single-repo behaviour: only
the project's own folder is looked at, no prefix is shown, no discovery runs.

## Auto-commit

Auto-commit is an **opt-in** feature that uses an AI assistant (Claude
Haiku by default) to write commit messages for you in the background.
It is **disabled by default** — enable it in your config (see below).

### What it does

While auto-commit is enabled, the commit modal grows an extra
**`[ Auto-commit ]`** button (also bound to `Ctrl+A` inside the modal).

In parallel, a background driver watches your working tree and
pre-generates a suggestion whenever the tree has been stable for ~2 s and
there are changes to summarise. Reading the current `git diff`, the last
five commits (for style), the branch name, and a tail of your assistant's
terminal session, it asks the configured model for a structured
`TITLE:` + `BODY:`. The result is cached for the current hash of your
working tree.

Clicking `[ Auto-commit ]` (or pressing `Ctrl+A`) in the commit modal:

- with an **empty** title, **uses the cached suggestion** if one is
  ready — no new request. If generation is still running, the loading
  overlay takes over until it completes, then flips to confirmation with
  the fields filled in.
- with a title you've **typed yourself**, just jumps to the confirmation
  step with your text.

A small braille spinner (`⠋⠙⠹…`) appears next to the button label while
a background generation is in flight.

### Manual staging is respected

If you have **already staged files** (via `git add` or `a` in git mode),
auto-commit only looks at — and only commits — that staged set. The
confirm step shows _"Commit will include the N staged file(s) only."_
If **nothing is staged**, auto-commit runs `git add -A` before
committing, matching the "just write a message for everything" intent.

### Invalidation & re-generation

The cached suggestion is keyed on a hash of your working tree that
includes each file's path, status, line counts, **and** staged/unstaged
section. Any of these changing (including `git add` / `git reset HEAD`)
invalidates the suggestion and schedules a new generation after ~2 s of
stability.

### Enabling it

In `aimux.toml`:

```toml
[auto_commit]
enabled = true
# optional: how long the assistant may take, in milliseconds
timeout_ms = 60000
# optional: another model, by assistant
models = { claude = "claude-haiku-4-5", codex = "gpt-5-mini" }
```

When `enabled` is `false` (the default), the `[ Auto-commit ]` button is
hidden, `Ctrl+A` surfaces a one-line status message pointing you to the
config, no background requests run, and the regular commit flow
(`Ctrl+Enter` to commit staged) still works as normal.

### Supported providers

`claude` and `codex`. The assistant of the active tab writes the message; with another one in front,
auto-commit says that it cannot.

### Your own prompt

`auto-commit-prompt.md` in the profile directory replaces the prompt aimux sends. `{recentCommits}`,
`{branch}`, `{sessionTail}` and `{diff}` in it are filled in. The answer has to begin with `TITLE:` and may
go on with `BODY:`.

## Status Bar

While in git mode, the status bar shows the main action keys on the left
and `? Help` right-aligned (next to the version), so the two surfaces
you need during review stay one glance apart.

## References

The review ergonomics in git mode — the side-by-side diff, progressive
context folding, and the focus on the first change — were directly
inspired by [Pierre — diffs.com](https://diffs.com).
