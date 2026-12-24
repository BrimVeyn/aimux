---
title: Moving from 1.x
description: What stays, what changes and what is gone in aimux 2.0.
---

# Moving from 1.x

aimux 2.0 is one native program. It no longer needs Bun or Node, and no longer comes from npm.

## What stays

Everything aimux saved for you, in the same files:

- projects, workspaces, tabs and layouts
- preferences and the theme you picked
- snippets written in the picker, setup scripts, your sounds and sprites
- usage history

The keys, the commands and their JSON answers are the same. Workspaces stay where they are on disk.

## Install

```bash
bun remove -g @brimveyn/aimux
curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
aimux doctor
```

Remove the 1.x one first: if both are there, your shell may still find the old one. `aimux doctor`
says what is left to do.

If aimux is running, `aimux restart-daemon` moves its daemon to 2.0 and your tabs stay open. The
terminal manager, which runs your programs, keeps the old version until you run
`aimux restart-terminal-manager`. That one ends every program in every tab, so choose your moment.

There is no build for Macs with an Intel processor, for Alpine Linux, or for Windows. Stay on 1.x
there.

## The config file

`aimux.config.ts` is not read any more. Write `aimux.toml` in the same directory. Names are the same,
in `snake_case`:

| `aimux.config.ts`                                           | `aimux.toml`                                            |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| `projectBar: { initialVisible: true }`                      | `[project_bar]`<br>`initial_visible = true`             |
| `gitPane: { initialFileListMode: 'flat' }`                  | `[git_pane]`<br>`initial_file_list_mode = "flat"`       |
| `autoCommit: { enabled: true }`                             | `[auto_commit]`<br>`enabled = true`                     |
| `statusBar: { aiUsage: { enabled: true } }`                 | `[status_bar.ai_usage]`<br>`enabled = true`             |
| `snippetTriggerChar: ';'`                                   | `snippet_trigger_char = ";"`                            |
| `snippets: [{ name: 'Sig', text: 'Best' }]`                 | `[[snippets]]`<br>`name = "Sig"`<br>`text = "Best"`     |
| `k.leader('<C-a>')`                                         | `[keymaps]`<br>`leader = "<C-a>"`                       |
| `k.mode('navigation', (m) => m.map('x', actions.closeTab))` | `[keymaps.navigation]`<br>`"x" = "close-tab"`           |
| `m.unmap('r')`                                              | `"r" = false`                                           |
| `m.map('+', actions.resizeSidebar(4), 'Wider')`             | `"+" = { action = "resize-sidebar 4", desc = "Wider" }` |

Actions are the same names in `kebab-case`; the
[config reference](../reference/config-reference.md#actions) lists them. `aimux doctor` checks the
new file line by line, and reminds you of the old one until you delete it.

What was code has no equivalent: `pathFn`, `hooks`, actions written as functions, and
`theme.paletteOverrides`. For your own colors, write a [theme file](themes.md#your-own-theme).

## Plugins

2.0 has no plugins: it runs none, and `aimux plugin` only says so.

What aimux shipped as plugins is part of it, under its usual settings: `auto_commit`, `auto_rename`,
`status_bar.ai_usage` and `integrations.claude_hooks`. The git log, which was an example plugin, is
built in too: `<leader>o` opens it. Its `count`, `showMerges` and `maxLines` are `log_count`,
`log_merges` and `log_lines` of `[git_pane]`; see [Git log](git-mode.md#git-log).

Nothing of yours is deleted. `aimux-plugins.json`, the `plugins*` directories beside it and
`[[plugins]]` in `aimux.toml` are not read and not reported as mistakes; `aimux doctor` mentions them
once. Keys bound to a plugin's action do nothing. If you do not go back to 1.x, delete them.

To show or run something of your own, use a tab: `aimux tab create` starts one from a script, and
`aimux events follow` tells a script what happens in aimux.

## Gone

- the npm packages `@brimveyn/aimux`, `@brimveyn/aimux-config` and `@brimveyn/aimux-plugin`
- plugins, and every `aimux plugin` command
- the daemon replacing itself in place: `aimux update` restarts it, and your tabs stay
