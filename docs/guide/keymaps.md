---
title: Keymaps
description: Key notation, modes, the leader, multi-key sequences, and how to change the shipped keys.
---

# Keymaps

Keys are bound in the `[keymaps]` tables of `aimux.toml`, over the ones aimux ships with.

## The Shipped Defaults

- the leader is `<C-w>`, that is `Ctrl+W`
- the timeout is `300` milliseconds
- every mode has its keys: press `?` to see those in force

## Key Notation

Supported notation includes:

| Notation                           | Meaning                     |
| ---------------------------------- | --------------------------- |
| `j`                                | bare character              |
| `J`                                | shifted letter              |
| `<C-n>`                            | Ctrl+N                      |
| `<M-x>` or `<A-x>`                 | Meta or Alt + X             |
| `<C-M-a>`                          | Ctrl+Alt+A                  |
| `<CR>`                             | Enter                       |
| `<Esc>`                            | Escape                      |
| `<Tab>`                            | Tab                         |
| `<BS>`                             | Backspace                   |
| `<Space>`                          | Space                       |
| `<Up>` `<Down>` `<Left>` `<Right>` | arrow keys                  |
| `<leader>`                         | the configured leader chord |
| `dd`                               | multi-key sequence          |
| `<leader>tn`                       | leader, then `t`, then `n`  |

## Modes

The keymap system works per mode.

The most important modes are:

- `navigation`
- `terminal-input`
- `git-mode`
- `git-log`
- `settings`
- `restart-prompt` (over a pane whose session failed)

Windows that open over the interface have modes of their own:

- `modal.new-tab.command-edit`, `modal.new-tab.editing-command`, `modal.new-tab.launching`
- `modal.project-picker.filtering`, `modal.project-name`, `modal.create-project`
- `modal.create-workspace`, `modal.rename-workspace`, `modal.workspace-move`,
  `modal.workspace-move-confirm`, `modal.workspace-delete-confirm`
- `modal.turn-review`, `modal.rename-tab`, `modal.split-picker`, `modal.flash-jump`
- `modal.snippet-picker.filtering`, `modal.snippet-editor`
- `modal.theme-picker.filtering`, `modal.help.filtering`, `modal.quotas`
- `modal.page-sizes`, `modal.captures`, `modal.recording`, `modal.recording.note`, `modal.picture`, `modal.picture.note`
- `modal.settings-search.filtering`, `modal.setting-text`
- `modal.git-file-filter`, `modal.git-commit`, `modal.git-commit.confirm`,
  `modal.git-commit.generating`
- `modal.update-available`

`stats` and `restart-prompt` are modes too.

## Binding Keys

One table per mode. On the left the keys, on the right the action:

```toml
[keymaps]
leader = "<C-a>"
timeout = 300

[keymaps.navigation]
"<C-g>" = "project-picker"
"<leader>tn" = { action = "new-tab", desc = "New tab", group = "tabs" }
"<C-Right>" = "resize-sidebar 4"
"r" = false

[keymaps.terminal-input]
"<leader>o" = "snippet-picker"

[keymaps.modal.rename-tab]
"<C-s>" = "confirm-rename-tab"
```

- An action may take arguments, after a space: `"resize-sidebar 4"`, `"focus-pane left"`. All of them
  are in the [config reference](../reference/config-reference.md#actions).
- `false` unbinds the keys.
- The table form adds `desc` and `group`, for the help, and `repeat = true`: the key then works again
  without the leader for as long as the timeout runs.
- Quote the keys when they hold anything but letters, digits, `-` and `_`.
- `passthrough = true` in a mode's table sends a key nobody bound to the field being edited.

`aimux doctor` reports an unknown mode, action, key or argument, with its line.

## Merge Rules

- a binding replaces the shipped one with the same keys, however either is spelt: `<leader>b` and
  `<Leader>b` are one
- everything you do not mention stays as shipped
- to bind the same keys in two modes, write them in both tables

## Prefixes and Timeout

The resolver supports multi-key sequences and prefix ambiguity.

Example:

- `d` is a valid binding
- `dd` is also a valid binding

In that case the resolver waits for the configured timeout before deciding
whether the shorter prefix should fire.

Default timeout: `300ms`

## Groups and Descriptions

Descriptions and groups are not cosmetic only.

They power:

- the help modal
- formatted keybinding display
- grouping in the help UI

If a binding has no description, it may be intentionally absent from filtered
help views.

## Default Everyday Keys

### `navigation`

- `h` / `l` - previous and next tab
- `j` / `k` - next and previous project or workspace
- `H` / `L` - move the tab left and right
- `J` / `K` - move the project down and up
- `i` - focus terminal
- `r` - rename tab
- `dd` - close tab
- `S` - flash jump
- `f` - follow a link: every link in the active pane gets a label to type
- `Ctrl+N` - new tab (in the active workspace, the repo checkout included)
- `Ctrl+P` - create workspace (asks what you want to work on, then names it)
- `Ctrl+R` - restart tab
- `Ctrl+G` - project picker
- `Ctrl+B` - toggle left bar
- `Ctrl+S` - snippet picker
- `Ctrl+T` - theme picker
- `G` - toggle git pane, `g` - its diff / github tabs
- `Ctrl+D` - enter git mode
- `?` - help
- `Ctrl+C` - quit

### `terminal-input`

- `Ctrl+Z` - leave terminal-input mode
- `Ctrl+B` - toggle left bar
- `Leader+h/j/k/l` - focus panes
- `Leader+H/J/K/L` - resize panes
- `Leader+|` - split vertical
- `Leader+-` - split horizontal
- `Leader+q` - close pane
- `Leader+f` - follow a link
- `Leader+t` - review what the last [turn](ready-to-test.md) changed
- `Leader+w` - open the workspace's [server](servers.md)

### Shared between `navigation` and `terminal-input`

- `Leader+b` - toggle project bar
- `Leader+B` - toggle right bar
- `Leader+,` - open the settings screen
- `Leader+o` - open the git log
- `Leader+u` - open the stats screen
- `Leader+s` - take a picture of the screen for the assistant
- `Leader+d`, `Leader+D` - capture or record a simulator or an Android device
- `Leader+p` - capture a web page at three sizes
- `Leader+a` - attach the screenshot or recording that was just saved
- `Leader+g` - open the captures
- `Leader+1` through `Leader+9` - switch tabs by index

### `git-mode`

Enter with `Ctrl+D` from `navigation`. Leading action keys:

- `a` - stage the selected entry
- `d` - unstage / delete (two-press confirm on destructive ops)
- `c` - open the commit modal
- `p` - push the current branch
- `v` - toggle split / stacked diff
- `t` - toggle flat / tree list
- `x` / `H` - mark the selected file reviewed / hide reviewed files
- `J` / `K` - next / previous change in the diff
- `y` / `Y` - copy the change with its location / add it to the agent's prompt
- `]` / `[` - walk to an older / newer commit baseline (HEAD~N)
- `?` - help (scoped to git-mode, rendered as an overlay)

Navigation and diff scroll keys (`j`/`k`, `Ctrl+N`/`Ctrl+P`, `h`/`l`, arrows,
`Ctrl+D`/`Ctrl+U`, `Backspace`/`Ctrl+H`/`Ctrl+L`) are documented in
[`git-mode.md`](git-mode.md).

### Sharing images

`Leader+s`, `Leader+a`, `Leader+g` and `Leader+v` are the actions `take-capture`, `attach-capture`,
`open-captures` and `comment-picture`, in `navigation` and `terminal-input`. The captures have the mode `modal.captures`, the frames of a
recording `modal.recording`, and its line of text `modal.recording.note`. A picture seen large has the mode
`modal.picture`, and a remark being typed `modal.picture.note`. See
[Sharing images](sharing-images.md).

### `git-log`

Enter with `Leader+o`. See [Git log](git-mode.md#git-log).

- `j` / `k` - next / previous commit
- `Ctrl+D` / `Ctrl+U` - scroll the files
- `Enter` - open git mode on the commit
- `r` - read the log again
- `q` / `Esc` - close

### `settings`

Enter with `Leader+,` from `navigation` or `terminal-input`.

- `j` / `k` - move down and up
- `{` / `}` - previous and next section
- `h` / `l`, `-` / `+` - previous and next value
- `Space` / `Enter` - change the setting under the cursor
- `/` - search every setting
- `r` - put the setting back to its default
- `Esc` - close

Fully documented in [`settings.md`](settings.md).

## Help Modal

Press `?` in `navigation` mode to open the help modal.

It lists every keybinding with a description, grouped by the mode it applies
to. The view reflects the resolved keymap, so user overrides and removals are
visible there.

Inside the modal:

- `j` / `k`, arrow `Up` / `Down`, or `Ctrl+N` / `Ctrl+P` move the selection
  (selection wraps around at the top and bottom).
- `/` opens a filter field; type to narrow the list by description, mode, keys,
  or group. In filter mode, `Ctrl+N` / `Ctrl+P` and arrow keys still navigate,
  `Esc` returns to the list, and all other keys edit the filter buffer.
- `Esc` closes the modal.

The list is capped at 60% of the terminal height and scrolls only when the
selection leaves the visible window — navigation across mode groups stays
in place visually.

Pressing `?` inside `git-mode` opens a scoped variant of the same modal that
only lists git-mode bindings. It renders as an overlay above the git view
rather than taking over focus, so panel selection, diff scroll, and the
split / stacked toggle stay intact while the modal is visible.

### `modal.snippet-picker.filtering`

The snippet picker is always in filter mode. Plain characters go to the
filter; the special keys below are intercepted:

- `Enter` - paste highlighted snippet into the active terminal
- `Ctrl+A` - paste into every tab in the active group
- `Ctrl+O` - open the snippet's source file in `$EDITOR` (config snippets →
  `aimux.toml`; user snippets → `aimux-snippets.json`)
- `Esc` - close the picker

See `snippets.md` for the full picker UX.

### Universal selection alternates

Every picker / modal that supports a selection (new tab, project picker,
snippet picker, theme picker, split picker, update-available, help, and their
filter sub-modes) accepts **all** of the following as equivalent prev / next
shortcuts: `j` / `k` (where the mode isn't already bound), arrow `Up` /
`Down`, and `Ctrl+N` / `Ctrl+P`. Use whichever fits your flow — including
inside filter fields that otherwise pass keystrokes through to the buffer.
