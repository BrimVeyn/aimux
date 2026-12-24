---
title: Config and State
description: Which file holds what - aimux.toml, aimux.json, aimux-projects.json and aimux-snippets.json.
---

# Config and State

`aimux` uses more than one file under the active profile. They do not all serve
the same purpose.

This page is the canonical explanation of that split.

## Profile Root

All paths below are relative to the active profile directory:

```text
~/.config/aimux/<profile>/
```

See `profiles.md` for how `<profile>` is chosen.

## The Files

| File                    | Written by | Purpose                                             |
| ----------------------- | ---------- | --------------------------------------------------- |
| `aimux.toml`            | You        | Configuration, read at every start                  |
| `aimux.json`            | The app    | Preferences and state of the interface              |
| `aimux-projects.json`   | The app    | Projects, their workspaces and their saved tabs     |
| `aimux-snippets.json`   | The app    | Snippets written in the app                         |
| `aimux-plugins.json`    | The app    | Linked and installed plugins, and their settings    |

aimux never writes `aimux.toml`. The others you can read, but change them only
while aimux is not running.

## `aimux.toml`

Keys, startup choices, pinned snippets and plugin settings. It is optional: without
it aimux uses its defaults. Every key is in the
[config reference](../reference/config-reference.md), and `aimux doctor` checks the
file.

Versions 1.x read `aimux.config.ts` instead. It is not read any more; see
[Moving from 1.x](../guide/moving-from-1x.md).

## `aimux.json`

`aimux.json` is state the app keeps, not your configuration.

Today it is used for values such as:

- `customCommands` — what starts each assistant, when you changed it
- `themeId`
- `bars` (`{ left, right }`, each `{ visible, width, widgets }`) — the left/right
  widget bars
- `gitPane` (`{ diffModeRatio, fileListMode, treeCompaction }`) — git content prefs
- `projectBarVisible`
- `projectSnapshot` for legacy migration
- `skippedUpdateVersion`
- `settings` — what the in-app settings screen has written, keyed by row id. Only
  the rows the user actually touched appear; a key this build does not recognise
  is preserved on write, so a downgrade does not erase what a newer one wrote.
  See `guide/settings.md`.

Legacy top-level keys `gitPanelVisible` / `gitPanelRatio` are still read on
load for backward compatibility. A file with no `bars` key is upgraded from the
old `sidebar` + `gitPane.mode`/`position` placement fields on load, and `bars`
is written on the next save.

This file is created and updated by the app.

You should think of it as persisted UI/runtime state, not as the primary place
to author behavior.

A key you set in `aimux.toml` comes back at every start. Changing the same thing in
the app works until then, and is never written back to `aimux.toml`.

The settings screen follows that rule: it writes to `aimux.json`, its change
applies immediately, and a key that `aimux.toml` sets comes back from there at the
next start. The row says so while you are on it. The one exception is `themeId`:
the theme you last picked wins over `theme.initial_id`.

## `aimux-projects.json`

This file stores the project catalog.

Each project record can contain:

- `id`
- `name`
- `projectPath`
- timestamps
- `order`
- a `projectSnapshot`

The project snapshot stores tab and layout state for that project.

## `aimux-snippets.json`

This file stores the user-edited snippet catalog used by the snippet picker.

If it does not exist, `aimux` seeds it with built-in default snippets such as:

- code review
- explain
- write tests
- refactor
- fix error

Snippets declared in `aimux.toml` are not stored here. They are merged
into the runtime catalog at every launch with id prefix `config:` and are
read-only in the picker. See `../guide/snippets.md`.

Shell-execution `vars` are stripped from any entry in this file at load time —
only `aimux.toml` may declare them. This is a defensive boundary so a
tool that writes into `aimux-snippets.json` cannot inject shell commands.

## Runtime Precedence and Interaction

For the project bar and the git pane, aimux takes the first of:

1. what `aimux.toml` says (`project_bar.initial_visible`, `git_pane.initial_*`)
2. what `aimux.json` remembers
3. its own defaults

Where the git pane sits is not in `aimux.toml`: it belongs to the bars, which the
app arranges and keeps.

### Theme

`Ctrl+T` writes the theme you confirm to `aimux.json`, and that one wins at the next
start. The same goes for light or dark, and for transparency. `theme.initial_id` and
`theme.initial_mode` are for a profile where nothing was picked yet.

### Projects

Projects are not written in `aimux.toml`.

They are created, renamed, deleted, reordered, and persisted by the runtime in
`aimux-projects.json`.

### Snippets

Snippets have two sources, merged at startup:

1. `[[snippets]]` in `aimux.toml`: read-only in the picker, and the only ones that
   may run shell commands
2. `aimux-snippets.json`: those you write in the picker (`Ctrl+S`)

See [Snippets](../guide/snippets.md).

## Legacy Migration

### `aimux-sessions.json` -> `aimux-projects.json`

Before the project/workspace rename the catalog lived in `aimux-sessions.json`
(version 1). On first launch after upgrading, `aimux` reads that file, renames
its keys (`worktrees` -> `workspaces`, `activeWorktreeId` ->
`activeWorkspaceId`, `workspaceSnapshot` -> `projectSnapshot`, each tab's
`worktreeId` -> `workspaceId`) and writes `aimux-projects.json` (version 2).

Record ids are left alone, so a migrated project keeps its `session-*` id. The
old file is **not** deleted.

### `aimux.json` `projectSnapshot`

If neither catalog exists but `aimux.json` still contains a legacy
`projectSnapshot`, `aimux` migrates that snapshot into a new project called
`Last project`, writes it to the project catalog, and clears the legacy field
from `aimux.json`.

## A File That Does Not Parse

A state file aimux cannot read is set aside next to the original, never
overwritten. For `aimux.json`, `aimux doctor` says so. Keys it does not know are kept when it
writes the file again, so another version's data survives.
