# aimux

A terminal multiplexer for AI CLIs. Run Claude, Codex, OpenCode and normal
shell tabs side by side in one TUI, across several projects at once, with
git worktrees per branch, an in-app diff and pull-request review, split panes,
snippets, themes, and fully configurable keymaps.

![MIT License](https://img.shields.io/badge/license-MIT-blue)

![aimux demo](assets/demo.gif)

## Features

- multi-project workflow with a dedicated project picker
- tabs for `claude`, `codex`, `opencode`, `grok`, `kimi`, `antigravity`, and
  `terminal`
- split panes with pane focus and resize shortcuts
- persistent projects with saved layout and tab state
- profile-isolated config, catalogs, daemon sockets, and runtime state
- one config file, `aimux.toml`, for keys and everything else
- snippets catalog and snippet picker
- configurable git pane (embedded in the sidebar or as a standalone pane) and a
  dedicated [git mode](docs/guide/git-mode.md) for review / stage / commit /
  push with a split or stacked, highlighted diff view
- the same pane's `github` tab (`g`) reads the branch's open pull request
  through `gh` — title, body, and every CI check with its state and duration
- [git worktrees](docs/guide/workspaces.md) for running agents on parallel
  branches — create per-branch workspaces, review each against its base, and
  squash-move a workspace's work into another
- the [git log](docs/guide/git-mode.md#git-log) of the repository you work in, full
  screen, one key from the diff of any commit
- a mark on the tab when a turn [changed files](docs/guide/ready-to-test.md), with the diff, the
  server and a reply one key away
- a Chrome extension to [point at an element](docs/guide/web-picker.md) of your app and hand it to the
  assistant working on it
- the [dev servers](docs/guide/servers.md) your tabs run, listed under their workspace, one click
  from the browser
- [sharing images](docs/guide/sharing-images.md): a screenshot, or the frames of a screen
  recording, in the prompt of the assistant with one key; also of an iOS simulator, an Android device,
  or a web page at three sizes
- built-in help generated from the resolved keymap
- theme picker with 34 built-in [themes](docs/guide/themes.md), each dark and light

## Install

```bash
curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
```

For macOS 15 or newer on Apple silicon, and Linux (glibc 2.34 or newer) on x64 and arm64. It installs
under `~/.local`, without root, and checks what it downloads. `aimux update` installs later versions.

Coming from 1.x, which needed Bun? Read [Moving from 1.x](docs/guide/moving-from-1x.md).

Shell completion (bash, zsh, fish) installs itself the first time you launch
the TUI: one file in your shell's completions directory, no dotfile edits.
Run `aimux doctor` to see where it landed, or
`aimux completion install --shell zsh` to place it yourself. Opt out with
`AIMUX_NO_COMPLETION_INSTALL=1`. See [docs/reference/cli.md](docs/reference/cli.md#aimux-completion).

## Quick Start

```bash
aimux
```

Create your first project in the picker, then open a tab with `Ctrl+N`.

No configuration is needed. To change something, use the settings screen (`Ctrl+W ,`) or write
`~/.config/aimux/default/aimux.toml`:

```toml
[project_bar]
initial_visible = true

[keymaps.navigation]
"<C-g>" = { action = "project-picker", desc = "Project picker" }
```

What is in `aimux.toml` is applied at every launch. `aimux doctor` checks it.

For the full setup path, see [`docs/getting-started.md`](docs/getting-started.md).

## Core Concepts

### Profiles

Profile-managed config and catalogs live under:

```text
~/.config/aimux/<profile>/
```

The active profile is chosen from:

1. `AIMUX_PROFILE`
2. `AIMUX_RUNTIME_PROFILE`
3. `default`

Runtime sockets live in a separate runtime directory that depends on the active
profile. See [`docs/concepts/profiles.md`](docs/concepts/profiles.md).

### Config vs Runtime State

`aimux` uses multiple files per profile:

- `aimux.toml` - your config
- `aimux.json` - app-managed preferences and runtime state
- `aimux-projects.json` - project catalog and project snapshots
- `aimux-snippets.json` - snippet catalog

Rule of thumb:

- `aimux.toml` says how aimux starts
- `aimux.json` stores app-managed runtime preferences
- aimux never writes `aimux.toml`

See [`docs/concepts/config-and-state.md`](docs/concepts/config-and-state.md).

### Projects

A project is a repository you add by picking a folder. Inside it live
workspaces (git worktrees), and inside those live tabs — one creation action
per level: `Ctrl+G` for a project, `Ctrl+P` for a workspace, `Ctrl+N` for a
tab. A project can have:

- a name
- an optional project directory
- a persisted project snapshot
- an order in the project bar and project picker

See [`docs/guide/projects.md`](docs/guide/projects.md).

### Keymaps

Your keys, under `[keymaps]` in `aimux.toml`, are merged with the shipped ones. The
shipped leader key is `Ctrl+W`.

See [`docs/guide/keymaps.md`](docs/guide/keymaps.md).

## Default Everyday Shortcuts

- `?` - open help
- `i` - focus terminal, `Ctrl+Z` - leave it
- `h` / `l` - previous / next tab, `j` / `k` - previous / next project
- `r` - rename tab, `d d` - close tab, `S` - flash jump
- `Ctrl+N` - new tab, `Ctrl+P` - new workspace, `Ctrl+G` - project picker
- `Ctrl+S` - snippet picker, `Ctrl+T` - theme picker
- `Ctrl+B` - toggle sidebar
- `Ctrl+D` - enter git mode, `G` - toggle the git pane, `g` - its diff /
  github tabs
- `Ctrl+W` is the leader: `Ctrl+W b` project bar, `Ctrl+W u` stats,
  `Ctrl+W ,` settings, `Ctrl+W 1` … `Ctrl+W 9` switch tab by index
- in a terminal: `Ctrl+W |` / `Ctrl+W -` split, `Ctrl+W h j k l` focus a pane

The help modal reflects the resolved keymap, so it includes your overrides.

## CLI

```bash
aimux
aimux worker doctor
aimux worker run --name investigate --assistant claude "inspect this repository"
aimux project list
aimux tab create --assistant claude --new-workspace
aimux profile list
aimux completion install --shell zsh
aimux version
aimux doctor
aimux update
aimux restart-daemon
aimux restart-terminal-manager
```

See [`docs/reference/cli.md`](docs/reference/cli.md) for behavior details.

For agent orchestration, prefer the named `aimux worker` commands. They combine
isolated workspace creation, prompt dispatch, authoritative turn waiting, fleet
inspection, and guarded cleanup without shell wrappers or `jq`. Pin the target
with `--project` (or `AIMUX_PROJECT`) for anything long-running: the default
follows whichever project the UI opened last.

## Runtime Model

`aimux` is split into:

- the UI app
- an IPC daemon
- a long-lived terminal manager

This split is what allows daemon restarts and some update paths without dropping
every live PTY immediately.

See [`docs/developer/architecture.md`](docs/developer/architecture.md).

## Documentation Map

- [`docs/getting-started.md`](docs/getting-started.md)
- [`docs/guide/moving-from-1x.md`](docs/guide/moving-from-1x.md)
- [`docs/concepts/config-and-state.md`](docs/concepts/config-and-state.md)
- [`docs/concepts/profiles.md`](docs/concepts/profiles.md)
- [`docs/guide/projects.md`](docs/guide/projects.md)
- [`docs/guide/workspaces.md`](docs/guide/workspaces.md)
- [`docs/guide/git-mode.md`](docs/guide/git-mode.md)
- [`docs/guide/sharing-images.md`](docs/guide/sharing-images.md)
- [`docs/guide/keymaps.md`](docs/guide/keymaps.md)
- [`docs/guide/themes.md`](docs/guide/themes.md)
- [`docs/guide/settings.md`](docs/guide/settings.md)
- [`docs/guide/snippets.md`](docs/guide/snippets.md)
- [`docs/guide/claude-integration.md`](docs/guide/claude-integration.md)
- [`docs/guide/ai-usage-indicator.md`](docs/guide/ai-usage-indicator.md)
- [`docs/guide/usage-history.md`](docs/guide/usage-history.md)
- [`docs/reference/cli.md`](docs/reference/cli.md)
- [`docs/reference/config-reference.md`](docs/reference/config-reference.md)
- [`docs/reference/runtime-paths.md`](docs/reference/runtime-paths.md)
- [`docs/developer/architecture.md`](docs/developer/architecture.md)

## Development

aimux is written in [Blood](https://blood.dev). `release/toolchain.sh` installs the version it is
built with into `~/.blood`, and checks it.

```bash
git clone https://github.com/BrimVeyn/aimux && cd aimux
sh release/toolchain.sh
export PATH="$HOME/.blood/bin:$PATH"

blood pkg fetch
blood check && blood lint && blood test
blood build aimux.main -o aimux
AIMUX_PROFILE=dev ./aimux
```

`AIMUX_PROFILE=dev` keeps what you try apart from the aimux you use. `sh release/smoke.sh ./aimux` runs the build in a throwaway home and checks that tabs start and survive a daemon restart.
`release/try.sh` builds and runs this checkout in a profile of its own, beside the aimux you use.

## References

- [Pierre — diffs.com](https://diffs.com) — inspiration for the git-mode diff
  review experience: the split / stacked layout, progressive context folding,
  and focusing on the first change rather than the top of the file.
- [herdr](https://github.com/ogulcancelik/herdr) by @ogulcancelik — the
  per-CLI assistant status heuristics (working / waiting-input / idle)
  used in the project bar are adapted from herdr's `detect.rs` rule tables.

## License

MIT © BrimVeyn
