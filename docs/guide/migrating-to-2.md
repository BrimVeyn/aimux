---
title: Migrating to 2.0
description: Installing aimux 2.0 over 1.x, what is kept, what happens to open tabs, and how to go back.
---

# Migrating to 2.0

aimux 2.0 is one native program. It needs neither Bun nor Node, and it is not on npm: the `aimux update` of
1.x looks there, so it does not bring 2.0.

There is no build for Macs with an Intel processor, for Alpine Linux, or for Windows. Stay on 1.x there.

## Install

```bash
curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
bun remove -g @brimveyn/aimux    # or: npm uninstall -g @brimveyn/aimux
hash -r                          # your shell remembers where the old one was
aimux version
```

If this still says 1.x, `command -v aimux` shows which one your shell finds. 2.0 is in `~/.local/bin`, which
has to be on your `PATH`; the installer says so when it is not.

Removing the 1.x package does not end the tabs that are open.

## Open tabs

Your programs run in the terminal manager, a process that goes on when you close aimux. What becomes of
them depends on which version *started* it:

| Terminal manager started by | Open tabs                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------- |
| 1.28 or 1.29                | They survive, programs and all                                                         |
| 1.27 or older               | Their programs end. The tabs are still there, and start again when you open them       |

It may be older than the 1.x you had installed: updates never replace it. So let aimux tell you, and
start 2.0:

- **It opens as usual.** Your tabs are there. Run `aimux restart-daemon` when you like, to move the
  daemon to 2.0 as well; the tabs stay. The old terminal manager goes on until you run
  `aimux restart-terminal-manager`, which ends every program in every tab. Until then programs cannot draw
  pictures in their pane.
- **It says "Breaking update".** Pressing `Enter` restarts the terminal manager and ends every program.
  Finish what is running first; `Ctrl+C` leaves without touching anything. Afterwards a Claude tab resumes
  its conversation; other assistants and terminals start anew.

If you ran `aimux restart-daemon` in the second case, it fails and aimux says it cannot reach the daemon.
`aimux restart-terminal-manager` puts that right, and ends the programs likewise.

## What is kept

2.0 reads the files of 1.x where they are, in `~/.config/aimux/<profile>/`:

- `aimux-projects.json`: projects, workspaces, tabs and layouts
- `aimux.json`: the theme, the bars, the commands of your assistants, and all you set in the settings screen,
  the AI usage indicator included
- `aimux-snippets.json`: snippets written in the picker
- `projects/`, `sounds/`, `sprites/` and `themes/`: setup scripts and files of your own

Usage history is kept too, workspaces stay where they are on disk, and the default keys are those of 1.x.

## The config file

`aimux.config.ts` is not read any more. Write `aimux.toml` in the same directory. Names are the same,
in `snake_case`:

| `aimux.config.ts`                                           | `aimux.toml`                                            |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| `projectBar: { initialVisible: true }`                      | `[project_bar]`<br>`initial_visible = true`             |
| `gitPane: { initialFileListMode: 'flat' }`                  | `[git_pane]`<br>`initial_file_list_mode = "flat"`       |
| `autoCommit: { enabled: true }`                             | `[auto_commit]`<br>`enabled = true`                     |
| `statusBar: { aiUsage: { enabled: true } }`                 | `[status_bar.ai_usage]`<br>`enabled = true`             |
| `integrations: { claudeHooks: true }`                       | `[integrations]`<br>`claude_hooks = true`               |
| `snippetTriggerChar: ';'`                                   | `snippet_trigger_char = ";"`                            |
| `snippets: [{ name: 'Sig', text: 'Best' }]`                 | `[[snippets]]`<br>`name = "Sig"`<br>`text = "Best"`     |
| `k.leader('<C-a>')`                                         | `[keymaps]`<br>`leader = "<C-a>"`                       |
| `k.mode('navigation', (m) => m.map('x', actions.closeTab))` | `[keymaps.navigation]`<br>`"x" = "close-tab"`           |
| `m.unmap('r')`                                              | `"r" = false`                                           |
| `m.map('+', actions.resizeSidebar(4), 'Wider')`             | `"+" = { action = "resize-sidebar 4", desc = "Wider" }` |

Actions are the same names in `kebab-case`; the
[config reference](../reference/config-reference.md#actions) lists them. `aimux doctor` names each wrong
line of the new file, and reminds you of the old one until you delete it.

What was code has no equivalent: `pathFn`, `hooks`, actions written as functions, and
`theme.paletteOverrides`. For your own colors, write a [theme file](themes.md#your-own-theme).

**If `aimux.config.ts` turned the Claude Code hooks on**, turn them on again as in the table. The entries 1.x
left in `~/.claude/settings.json` name a script of the package you removed; 2.0 replaces them only when
`claude_hooks` is on. Otherwise [delete them](claude-integration.md#opting-out).

## What is gone

- **Plugins**, and every `aimux plugin` command. What aimux shipped as plugins is part of it, under
  the same settings: `auto_commit`, `auto_rename`, `status_bar.ai_usage` and `integrations.claude_hooks`.
- **The gitlog plugin**, as the [git log](git-mode.md#git-log) is built in: `Leader+o`. Its `count`,
  `showMerges` and `maxLines` are `log_count`, `log_merges` and `log_lines` of `[git_pane]`.
- **The npm packages** `@brimveyn/aimux`, `@brimveyn/aimux-config` and `@brimveyn/aimux-plugin`.

Nothing of yours is deleted. `aimux-plugins.json` and the `plugins*` directories beside it stay, and
`[[plugins]]` in `aimux.toml` is no mistake; `aimux doctor` mentions them. A key bound to a plugin's action
says that nothing answers it. If you do not go back to 1.x, delete them.

To show or run something of your own, use a tab: `aimux tab create` starts one from a script, and
`aimux events follow` tells a script what happens in aimux.

## Going back to 1.x

```bash
rm ~/.local/bin/aimux
rm -r ~/.local/share/aimux/{skills,sounds,sprites,extension}
bun add -g @brimveyn/aimux@1.29.0
hash -r
aimux restart-daemon
```

Your open tabs stay, and 1.29 reads the files 2.0 wrote. It reads `aimux.config.ts` again, not
`aimux.toml`. Leave the rest of `~/.local/share/aimux` alone: your workspaces are in `worktrees`.
