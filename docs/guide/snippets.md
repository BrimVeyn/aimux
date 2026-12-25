---
title: Snippets
description: Reusable text fragments triggered inline or via a picker, with built-in variables, shell-backed variables, and cursor placement.
---

# Snippets

A snippet is a reusable text fragment. It can be:

- inserted manually via the **snippet picker** (`Ctrl+S`)
- expanded **inline** when you type its `trigger` (e.g. `:sig<space>`) — like
  Espanso macros
- enriched with **dynamic variables** (`{{date}}`, `{{cwd}}`, `{{branch}}`,
  `{{clipboard}}`, plus user-defined shell commands)
- placed precisely with a **cursor placeholder** (`$|`)

## Two Sources of Snippets

Snippets live in one of two places, with very different permissions:

| Source              | Where                                         | Editable from UI? | Can run shell commands? |
| ------------------- | --------------------------------------------- | ----------------- | ----------------------- |
| Config              | `aimux.toml` (each `[[snippets]]`)            | No (read-only)    | Yes                     |
| User catalog (JSON) | `aimux-snippets.json` (under the profile dir) | Yes (`Ctrl+S`)    | No (stripped on load)   |

Config-pinned snippets get a stable id prefix `config:` and a small `[config]`
badge in the picker. Their entries are reapplied at every launch — you cannot
delete or modify them from the picker, only in `aimux.toml`.

Your own snippets are kept in `aimux-snippets.json`, as plain text. In the picker, `[edit]` and `[del]` on
the selected line change or delete one, with the mouse.

No key creates one as shipped. Give the action one, in `aimux.toml`:

```toml
[keymaps.navigation]
"<leader>n" = { action = "open-snippet-editor", desc = "New snippet" }
```

The reason for the split is security: the snippet JSON file may be touched by
unrelated tools (backups, sync, restore). Shell execution is only authorized
when the snippet was written into `aimux.toml`, which requires intent.

## The Snippet Picker

`Ctrl+S` opens the picker. Type to filter, `Enter` to paste the highlighted
snippet into the active terminal. The shipped defaults are AI prompts:
_code review_, _explain_, _write tests_, _refactor_, _fix error_.

| Key                  | Action                                                |
| -------------------- | ----------------------------------------------------- |
| `Enter`              | Paste into active terminal                            |
| `Ctrl+A`             | Paste into every tab in the active group              |
| `Ctrl+O`             | Open the snippet's source file in `$EDITOR`/`$VISUAL` |
| `Ctrl+N` / `↓`       | Move selection down                                   |
| `Ctrl+P` / `↑`       | Move selection up                                     |
| `Esc`                | Close the picker                                      |

`Ctrl+O` routes by snippet origin:

- a `[config]` snippet opens `aimux.toml`
- a user snippet opens `aimux-snippets.json`

If `$EDITOR` and `$VISUAL` are both unset, a red status line appears at the
bottom of the picker. Configure `external_editor` in `aimux.toml` or
export `EDITOR=nvim` in your shell rc.

## Inline Macro Triggers

Give a snippet a `trigger` and it expands inline when you type
`<triggerChar><trigger><separator>` in any terminal:

```toml
[[snippets]]
name = "Signature"
trigger = "sig"
text = """
Best,
Nathan"""
```

In a shell, typing `:sig<space>` becomes:

```text
Best,
Nathan
```

The trigger character defaults to `:` (Espanso-style) and is configurable:

```toml
snippet_trigger_char = ";"
```

A separator must follow the trigger to commit the expansion. Separators are
space, tab, newline, and the punctuation set `. , ; : ! ? ) ] }`. This is what
distinguishes `:sig` from `:signed-off-by`.

Detection is **suppressed in alt-screen apps** (vim, less, htop, etc.) so the
`:` prefix stays available for editor commands.

### Undo with One Backspace

Right after an inline expansion, the next keystroke decides whether to keep
or revert it. If it is a single backspace, the entire injected text is
erased; any other key clears the pending-undo and is passed through normally.
Single-line expansions only.

## Built-in Variables

Reference these inside `text` with `{{name}}`:

| Variable          | Resolves to                                          |
| ----------------- | ---------------------------------------------------- |
| `{{date}}`        | ISO date `YYYY-MM-DD`                                |
| `{{date:FORMAT}}` | custom format with tokens `YYYY MM DD HH mm ss`      |
| `{{cwd}}`         | the directory aimux was started in                   |
| `{{branch}}`      | branch of the active workspace (empty if none)       |
| `{{clipboard}}`   | what is on the clipboard                             |

Unknown `{{...}}` tokens are left literal — they do not raise an error.

## Cursor Placement: `$|`

The first occurrence of `$|` in `text` becomes the cursor position after
expansion. Further occurrences are stripped. If absent, the cursor lands at
the end of the expanded text.

```toml
[[snippets]]
name = "Checkout"
trigger = "gco"
text = "git checkout $|"
```

Typing `:gco<space>` leaves the cursor right after `checkout ` so you can
type the branch name immediately.

## Shell-Backed Variables (`vars`)

A snippet defined in `aimux.toml` can declare named variables resolved
by running a shell command. Use them in `text` like any other variable.

Each one is a table named after the variable, with the command in `sh`:

```toml
[[snippets]]
name = "Pull request"
trigger = "pr"
text = """
PR: {{pr}}
Ticket: {{ticket}}"""

[snippets.vars]
pr = { sh = "gh pr view --json url --jq .url" }
ticket = { sh = "git branch --show-current | grep -oE '[A-Z]+-[0-9]+'", timeout = 10000 }
```

### How They Run

- Each runs as `sh -c <command>`, in the environment aimux was started in. Your shell's startup files are
  not read, so give the full path of a tool that only they put on `PATH`.
- They run one after the other, and the snippet waits for all of them.
- What a command prints replaces `{{name}}` in `text`, without the white space around it.

### Options per Var

| Field     | Default | Behavior                              |
| --------- | ------- | ------------------------------------- |
| `sh`      | —       | The shell command. Required.          |
| `timeout` | `5000`  | Give up after this many ms, 30000 at most. |
| `trim`    | `true`  | Trim trailing whitespace from stdout. |

### Failure Modes

A var that times out, exits non-zero, or fails to spawn produces an empty
string — the snippet still expands, just without that value. Run the command in a
shell to see what it says.

### Name Collisions

If a snippet declares a var named `date`, `cwd`, `branch`, or `clipboard`,
the snippet's value shadows the built-in. This is intentional — your var
declaration is explicit, the built-in is a fallback.

### Async vs Sync Path

A snippet without `vars`, `{{clipboard}}` and `{{date}}` resolves synchronously
in a single PTY write: erase the trigger, inject the body, position the
cursor.

A snippet with one of these takes the async path:

1. **Eager erase** — `:pr ` disappears from the terminal immediately,
   before any command runs. You don't stare at the typed trigger while
   `gh` resolves.
2. The commands run, one after the other.
3. The body is injected when all resolve.

Any keystrokes you type during the await land at the insertion point and the
body appends after them. This matches Espanso's behavior.

## Examples

```toml
[[snippets]]
name = "Current branch"
trigger = "br"
text = "I'm on the {{branch}} branch."

[[snippets]]
name = "Commit, with the cursor in the message"
trigger = "gc"
text = 'git commit -m "$|"'

[[snippets]]
name = "Dated note"
trigger = "note"
text = "[{{date:YYYY-MM-DD HH:mm}}] $|"

[[snippets]]
name = "Clipboard with a label"
trigger = "ref"
text = "See: {{clipboard}}"
```

Every field is in the
[config reference](../reference/config-reference.md#snippet_trigger_char-and-snippets).

## Limitations and Gotchas

- **Keep a `sh` command on one line.** In a `"""` string every line break is sent to
  the shell.
- **`bash` vi-mode and other apps that own `:`.** Apps that consume `:` without an alt-screen
  transition (bash vi-mode, certain TUIs in normal screen) will still see
  expansion if you type the trigger there. Workaround: change
  `snippet_trigger_char` or avoid the trigger in those contexts.
- **Changes to `aimux.toml` need a restart** of the interface.
- **Single-character trigger char.** Multi-byte / emoji trigger chars are
  not supported.
- **The clipboard on Linux** is read with `wl-paste`, `xclip` or `xsel`, whichever is there.
- **Bash vi-mode workaround.** If `:` clashes with another keymap you use
  often, pick a different character such as `;` or `,`.

## Where Things Live

| Path                                            | What                             |
| ----------------------------------------------- | -------------------------------- |
| `~/.config/aimux/<profile>/aimux.toml`          | Your snippets, trigger character |
| `~/.config/aimux/<profile>/aimux-snippets.json` | Snippets written in the picker   |
