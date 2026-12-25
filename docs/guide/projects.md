---
title: Projects
description: Project picker, project creation, persistence, reorder, and reconnect behavior.
---

# Projects

Projects are the top-level concept in `aimux`. A project is a repository you
add by picking a folder; inside it live [workspaces](workspaces.md) (git
worktrees), and inside those live tabs.

Each level has exactly one creation action:

| Level     | Action                           |
| --------- | -------------------------------- |
| project   | `Ctrl+G` -> "Create new project" |
| workspace | `Ctrl+P`                         |
| tab       | `Ctrl+N`                         |

Each project can have:

- a name
- an optional `projectPath`
- an order in the projects list
- a persisted project snapshot
- a set of [workspaces](workspaces.md) for running agents on parallel branches

That snapshot contains the project's tabs, layout, some sidebar state, and the
last known terminal viewport / scroll anchor for each tab.

## Startup Flow

aimux opens the project you had open last. With none yet, it opens the project picker.

## Project Picker

`Ctrl+G` opens it. Type to filter by name or path.

| Key                            | Does                                |
| ------------------------------ | ----------------------------------- |
| `↓` / `↑`, `Ctrl+N` / `Ctrl+P` | Move                                |
| `Enter`                        | Open the project, or create a new one on the last line |
| `Esc`                          | Close                               |

`[del]` on the selected line, with the mouse, deletes the project from aimux; the folder stays. To rename one,
right-click it in the projects list. The actions `open-rename-selected-project` and
`delete-selected-project` do the same from the picker, once you [give them keys](keymaps.md) in
`modal.project-picker.filtering`.

## Creating a Project

Type part of a path, and aimux lists the repositories, worktrees and folders of repositories under your home
directory, four levels deep. A path that starts with `/` can be typed whole.

- `↓` / `↑` choose; `Enter` takes the folder and goes to the name, which it proposes
- `Enter` in the name creates the project; `Tab` goes from one field to the other

A folder is optional.

## The projects list

It stands in the left bar, with the [workspaces](workspaces.md) of each project under it.

- `j` / `k` move between workspaces, `J` / `K` move the project down and up
- a click opens; dragging a project moves it; `+` creates a workspace in it
- a right click renames or deletes

`Ctrl+B` hides the bar.

## The tab bar

The tabs of the workspace on screen, above the terminal. `[project_bar]` in `aimux.toml` and the action
`toggle-project-bar` are about this bar: they kept their name.

- `h` / `l` go to the previous and next tab, `H` / `L` move the tab
- `Leader+1` through `Leader+9` go to a tab by its number
- `Leader+b` shows or hides the bar
- a click opens, a drag moves, a right click renames, closes or moves

## Persistence Model

Project records live in:

```text
~/.config/aimux/<profile>/aimux-projects.json
```

Each project can store a `projectSnapshot`, which includes:

- active tab
- tabs and their metadata
- the last screen of each tab
- the splits
- visibility and width of the left bar

## Restore Behavior

Closing aimux ends nothing: when you open it again, or come back to a project, the tabs whose programs still run
are as you left them.

A tab whose program is gone, after a reboot for instance, shows its last screen and starts again when you open
it. Claude resumes its conversation; the others start anew.

## Automatic Tab Names

New Claude, Codex, OpenCode, Grok, and Kimi tabs are renamed in the background
from their opening prompt. The title uses the same provider as the tab, stays
within six words and 48 characters, and follows the prompt's language.

Only prompts that describe work are used. Slash commands, `!` shell escapes,
confirmations (`y`, `1`, `continue`) and answers to startup dialogs such as the
trust-folder prompt are ignored, and ignoring one costs nothing — the tab stays
armed for the next prompt. Once a usable prompt arrives, aimux waits out a short
settle window (`auto_rename.settle_ms`, 2.5s by default) so a burst of opening
messages produces a single title covering all of them.

With the [Claude Code hooks](claude-integration.md) on, a Claude tab is named after exactly what was
submitted. Otherwise the prompt is put together from what you typed.

A failed generation is not the end: the tab stays armed and retries on the next
prompt, up to `auto_rename.max_attempts`. After that — or immediately if the
provider CLI is not installed — aimux derives a title from the prompt text
itself, so a tab does not stay on its assistant label.

Aimux never replaces a title supplied with `aimux tab create --title`, a manual
rename, or a historical tab restored from an older snapshot. Configure or
disable the feature through `auto_rename` in `aimux.toml`. Because the
prompt is submitted as an additional model request, review the privacy and
model settings in the [config reference](../reference/config-reference.md#auto_rename).

## Restart Behavior

### `aimux restart-daemon`

Restarts only the IPC daemon.

The design goal is to let the app reconnect to the long-lived terminal manager
without killing live tabs.

### `aimux restart-terminal-manager`

Restarts the long-lived terminal manager and ends every program in every tab. The tabs start again
when you open them.

## Related Docs

- `../concepts/config-and-state.md`
- `../concepts/profiles.md`
- `../reference/runtime-paths.md`
