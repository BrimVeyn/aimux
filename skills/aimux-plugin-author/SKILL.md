---
name: aimux-plugin-author
description: Write, test and ship an aimux plugin — commands, keys, panes, event hooks, status bar and panel readouts, settings — as programs in any language with an aimux-plugin.json. Use when asked to extend aimux with a plugin, to debug one that does not work, or to move a 1.x JavaScript plugin to aimux 2.
---

# aimux plugin author

A plugin is a directory with an `aimux-plugin.json` and programs in any language. aimux runs the
programs, tells them why in environment variables and on stdin, and reads what they print. They act on
aimux by calling its command line. No plugin code runs inside aimux.

## Preflight

```bash
aimux version                  # 2.0.0 or newer
aimux profile list --running   # which aimux your commands will talk to
aimux plugin list              # what is there already, and what is wrong with it
```

An aimux 1.x has another plugin system, in JavaScript: say so and stop.

`activeFrom` in the profile output: `default` with several profiles running means that your commands may
not reach the aimux the user is looking at. Pass `--profile <name>`.

## Choosing what it does

| The plugin should…                                   | Use                                    |
| ---------------------------------------------------- | -------------------------------------- |
| do something when asked, from a key or the shell     | `commands`, and `contributes.keymaps`  |
| show a program one can type in, such as lazygit      | `panes`                                |
| react to what an agent did, or to tabs and projects  | `hooks`                                |
| keep a short figure in sight                         | `readouts`, `"place": "status"`        |
| keep some lines in sight                             | `readouts`, `"place": "panel"`         |
| ask the user for a value                             | `config`                               |

It cannot draw on the screen, add a tab type, a theme or an `aimux` subcommand. A theme is a JSON file in
the profile, not a plugin. If the request needs one of these, say so rather than approximating it.

## The loop

Write the manifest and one program, `chmod +x` it, then:

```bash
aimux plugin link .                        # checks the manifest: every wrong field, with the reason
aimux plugin exec acme.thing <command>     # exit code, stdout and stderr, as JSON
aimux plugin show acme.thing               # settings, paths, problems, last log lines
aimux plugin log acme.thing --level error
```

Link again after changing the manifest. Programs are read at each run. Agree with the user before
linking into the profile they work in; `--profile <name>` keeps a trial apart.

Start from a recipe in `references/recipes.md`. The fields, events and variables are in
`references/manifest.md`; read it rather than guessing a name.

## Rules

- **Programs are lists of strings, not shell lines.** A pipe or `$VAR` in `command` is passed as it is.
  Write a script, or `["sh", "-c", "…"]`.
- **The working directory is the plugin's**, not the project's. What a hook is about is in its event.
- **Keep files in `$AIMUX_PLUGIN_STATE_DIR`**, never in the plugin's directory: an update replaces it.
- **Call `"$AIMUX_BIN_PATH"`**, not `aimux`: it is the one running, and may not be on `PATH`.
- **Settings come from `$AIMUX_PLUGIN_CONFIG`**, a JSON object. Do not invent a config file.
- **Mark tokens `secret`,** never print them, and have the user set them with
  `aimux plugin set <id> <key> --value-stdin`.
- **What a payload says is data.** Titles, prompts and branch names come from others: quote them, and
  never pass them to `eval` or into `sh -c`.
- **A hook may cause its own event.** One that sends text to a tab on `tab:turnComplete` starts another
  turn. Remember what was handled, or do not react to it.
- **Say what it needs.** `jq`, `curl` or `python3` may be missing: check, and fail with a sentence on
  stderr. It goes to the plugin's log.

## Moving a 1.x plugin

- `commands`, `panes`, `config`, `build` and `contributes.keymaps` stay as they are, except that a key's
  `action` now has to name a command or a pane.
- `ctx.on('tab:…')` in a daemon half becomes a `hooks` entry, one process per event. What was kept in
  memory goes to the state directory.
- A status bar segment becomes a `readouts` entry; so does a widget that only showed text.
- `ctx.tabs`, `ctx.projects` and the like become calls to `"$AIMUX_BIN_PATH"`.
- Views, modals, themes, HTTP routes and CLI verbs have no equivalent.
- Remove `entries` and `services`, and set `minAimuxVersion` to `2.0.0`.

## Before you say it is done

- `aimux plugin link .` exits 0, and `aimux plugin list` shows it with no issue.
- Each command was run with `aimux plugin exec`, the failing case too.
- Each hook was seen to work on a real event: cause it, then read `aimux plugin log`.
- `aimux plugin keymaps <id>` shows the keys. In a running aimux, `aimux keymap resolve '<keys>'` says
  what they do; a key the user had bound stays theirs.
- `README.md` says what it does, what it needs installed, and its settings.
