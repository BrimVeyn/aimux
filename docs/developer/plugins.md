---
title: Writing a Plugin
description: The aimux-plugin.json manifest, and what aimux gives the programs it runs.
---

# Writing a Plugin

A plugin is a directory with an `aimux-plugin.json` and the programs it names. They can be in any
language: aimux starts them, gives them their context in environment variables and on stdin, and reads
what they print. There is no library to link and nothing to compile unless you want to.

## A first plugin

`pulse/aimux-plugin.json`:

```json
{
  "id": "acme.pulse",
  "name": "Pulse",
  "version": "0.1.0",
  "apiVersion": 1,
  "minAimuxVersion": "2.0.0",
  "description": "The load average in the status bar, and a log of finished turns.",
  "config": {
    "file": { "type": "string", "label": "Log file", "default": "turns.log" }
  },
  "commands": [{ "id": "last", "title": "Show the last turns", "command": ["./bin/last"] }],
  "hooks": [{ "event": "tab:turnComplete", "command": ["./bin/on-turn"] }],
  "readouts": [{ "id": "load", "title": "Load", "command": ["./bin/load"], "every": 30 }],
  "contributes": {
    "keymaps": [
      {
        "id": "last",
        "mode": "navigation",
        "key": "<leader>p",
        "action": "last",
        "description": "Show the last turns"
      }
    ]
  }
}
```

`pulse/bin/load`:

```sh
#!/bin/sh
uptime | sed 's/.*averages*: *//; s/[ ,].*//'
```

`pulse/bin/on-turn`:

```sh
#!/bin/sh
# The event is one line of JSON on stdin.
cat >> "$AIMUX_PLUGIN_STATE_DIR/turns.log"
```

`pulse/bin/last`:

```sh
#!/bin/sh
tail -n 5 "$AIMUX_PLUGIN_STATE_DIR/turns.log" 2>/dev/null || echo "nothing yet"
```

Then:

```bash
chmod +x pulse/bin/*
aimux plugin link ./pulse
aimux plugin exec acme.pulse last
```

`link` answers with every field that is wrong and why. An open aimux notices a change to the manifest within seconds.
Programs are started anew each time, so a change to one needs nothing. A whole plugin in one shell
script is in [`blood/examples/plugins/turns`](https://github.com/BrimVeyn/aimux/tree/main/blood/examples/plugins/turns).

## The manifest

| Field                                    |          |                                                                                   |
| ---------------------------------------- | -------- | --------------------------------------------------------------------------------- |
| `id`                                     | required | `<vendor>.<name>`: lower-case letters, digits and dashes, in two parts or more.   |
| `version`                                | required | Yours. `aimux plugin update` replaces a copy when it goes up.                     |
| `apiVersion`                             | required | `1`.                                                                              |
| `minAimuxVersion`                        |          | The oldest aimux it works with.                                                   |
| `name`, `description`                    |          | For people.                                                                       |
| `build`                                  |          | Commands to run once after an installation: `[["make"], ["./setup", "--quiet"]]`. |
| `config`                                 |          | Settings.                                                                         |
| `commands`, `panes`, `hooks`, `readouts` |          | What it does. At least one entry among them.                                      |
| `contributes.keymaps`                    |          | Keys it proposes.                                                                 |

Every `command` is a list of strings, a program and its arguments, never a shell line. For a pipe or
a variable, write a script or use `["sh", "-c", "…"]`. Programs start in the plugin's directory, so
`./bin/load` is a path in it. A pane's working directory is the exception, see below.

### `config`

An object, one entry per setting:

| Member        |                                                           |
| ------------- | --------------------------------------------------------- |
| `type`        | Required: `"string"`, `"number"` or `"boolean"`.          |
| `default`     | Of that type.                                             |
| `label`       | What the settings screen calls it. The key when left out. |
| `description` | A sentence about it.                                      |
| `required`    | Marks it as needed.                                       |
| `secret`      | Never shown, on screen or in an answer.                   |

Your programs find all values in `AIMUX_PLUGIN_CONFIG`, as one JSON object.

### `commands`

A program run to its end by `aimux plugin exec <plugin> <id> [arguments…]` or by a key.

`id` and `command` are required, `title` is for people. It may run for ten minutes. What it prints
and its exit code are the answer. In `aimux.toml` a key can call it by its full name:
`"<leader>p" = "acme.pulse/last"`.

### `panes`

A program shown in a pane, with the keyboard, for as long as it runs: lazygit, a log viewer.

`id` and `command` are required. `cwd` is `"workspace"`, `"project"`, `"plugin"` or an absolute path.

### `hooks`

A program run each time something happens. `event` is a name below, or a prefix with a star: `tab:*`.

| Event                                                   | When                                           |
| ------------------------------------------------------- | ---------------------------------------------- |
| `tab:status`                                            | An assistant starts or stops working, or waits |
| `tab:turnComplete`                                      | An assistant has finished its turn             |
| `tab:question`                                          | An assistant asks something                    |
| `tab:prompt`                                            | A prompt was sent                              |
| `tab:added`, `tab:renamed`, `tab:closed`                | A tab comes, changes its name, goes            |
| `project:status`                                        | What the assistants of a project are doing     |
| `project:created`, `project:switched`, `project:closed` | A project comes, is opened, goes               |
| `workspace:added`, `workspace:removed`                  | A workspace comes, goes                        |

The program gets one line on stdin, and the same in `AIMUX_CONTEXT_JSON` unless it is very long:

```json
{
  "at": "2026-01-31T09:30:00.000Z",
  "event": "tab:closed",
  "payload": { "projectId": "…", "tabId": "…" }
}
```

To see what a payload holds, watch the same events go by: `aimux events follow --filter 'tab:*'`.

It may run for a minute. A hook runs once at a time, the next event waiting for it, and 120 times a
minute at most. When 64 runs are waiting, further events are missed, and the log says so. What it
prints goes to the plugin's log.

### `readouts`

A program whose output aimux keeps on screen.

| Member    |                                                                                           |
| --------- | ----------------------------------------------------------------------------------------- |
| `id`      | Required.                                                                                 |
| `command` | Required. It may run for 30 seconds.                                                      |
| `place`   | `"status"`, one short line in the status bar, or `"panel"`, up to 200 lines in a panel.   |
| `title`   | Of the panel. It appears at the bottom of the left bar, and moves like any widget.        |
| `every`   | Seconds between two runs. Left out, it runs when an interface starts, and after `events`. |
| `events`  | Names as in `hooks`: run again when one of them happens.                                  |

It runs only while an interface is there to show it. Colors are taken out. Printing nothing shows
nothing, and so does failing, with the reason in the log.

### `contributes.keymaps`

`mode`, `key` and `action` are required; `action` is the id of one of the plugin's commands or panes.
`id` is what a person rebinds it by, and is the action when left out. `description` goes in the help. A
key the user has bound already is not taken.

## What a program finds

| Variable                  |                                                                                                                                                                                                                     |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AIMUX_PLUGIN_ID`         | The plugin's id.                                                                                                                                                                                                    |
| `AIMUX_PLUGIN_ROOT`       | Its directory.                                                                                                                                                                                                      |
| `AIMUX_PLUGIN_CONFIG`     | Its settings, as JSON.                                                                                                                                                                                              |
| `AIMUX_PLUGIN_STATE_DIR`  | Where to keep things. It exists, and outlives updates.                                                                                                                                                              |
| `AIMUX_PLUGIN_CONFIG_DIR` | For files you ask the user to edit. Yours to create.                                                                                                                                                                |
| `AIMUX_CONTEXT_JSON`      | Why it runs: the event of a hook, `place` and `readout` of a readout, where the user is for a command run by a key (`projectId`, `tabId`, `workspaceId`, `workspacePath`), `{}` for one run by `aimux plugin exec`. |
| `AIMUX_BIN_PATH`          | This aimux. Use it to act on aimux.                                                                                                                                                                                 |
| `AIMUX_SOCKET_PATH`       | The daemon's socket.                                                                                                                                                                                                |
| `AIMUX_ENV`               | `1`: aimux started it.                                                                                                                                                                                              |

To act on aimux, call it: `"$AIMUX_BIN_PATH" tab list`, `… tab send <tab> --enter "go on"`,
`… project list`. Every command answers in JSON; see the [CLI reference](../reference/cli.md).

## Publishing

Put it in a public repository, give the repository the topic `aimux-plugin`, and people install it with
`aimux plugin install <owner>/<repo>`, or `<owner>/<repo>/<directory>` for one that is not at the top.
Commit what it needs to run, or make it in `build`.
