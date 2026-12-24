# Plugins

A plugin is a directory with an `aimux-plugin.json` and programs in any language. aimux runs the
programs with their arguments as they are, never through a shell, from the plugin's directory. They
answer by what they print, and act on aimux by calling its command line.

`../examples/plugins/turns` is a whole one in a single shell script:

```sh
aimux plugin link blood/examples/plugins/turns
```

## The manifest

```json
{
  "id": "acme.build-watch",
  "name": "Build watch",
  "version": "1.0.0",
  "description": "Says when the build is red",
  "apiVersion": 1,
  "build": [["make"]],
  "commands": [{ "id": "retry", "title": "Retry the build", "command": ["./bw", "retry"] }],
  "panes": [{ "id": "log", "title": "Build log", "command": ["./bw", "log"], "cwd": "workspace" }],
  "hooks": [{ "event": "tab:turnComplete", "command": ["./bw", "check"] }],
  "readouts": [
    { "id": "state", "command": ["./bw", "state"], "every": 30, "events": ["tab:turnComplete"] },
    { "id": "errors", "place": "panel", "title": "Build errors", "command": ["./bw", "errors"] }
  ],
  "config": { "url": { "type": "string", "label": "Server", "default": "http://localhost:8080" } },
  "contributes": { "keymaps": [{ "mode": "navigation", "key": "<leader>b", "action": "retry" }] }
}
```

| Field                         | What it does                                                                                                     |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `id`, `version`, `apiVersion` | Required. The id is lowercase with at least one dot; the API version is 1.                                       |
| `minAimuxVersion`             | The oldest aimux it works with.                                                                                  |
| `build`                       | Programs run once, in order, by `plugin install` and `plugin update`.                                            |
| `commands`                    | Run by the user: `aimux plugin exec <plugin> <command> [arguments]`.                                             |
| `panes`                       | A program with a terminal. `cwd` is `workspace`, `project`, `plugin` or an absolute path.                        |
| `hooks`                       | Run by the daemon on an event.                                                                                   |
| `readouts`                    | Text kept in the status bar or a panel.                                                                          |
| `config`                      | Settings of type `string`, `number` or `boolean`, shown on the settings screen. A `secret` one is never printed. |
| `contributes.keymaps`         | Keys, which the user can change.                                                                                 |

At least one of `commands`, `panes`, `hooks` and `readouts` is needed. A manifest that is wrong is
refused with every field at fault.

## Hooks

`event` is one of the names below, or the start of some with a star: `tab:*`, `*`.

`tab:status`, `tab:turnComplete`, `tab:question`, `tab:prompt`, `tab:added`, `tab:renamed`, `tab:closed`,
`project:status`, `project:created`, `project:switched`, `project:closed`, `workspace:added`,
`workspace:removed`. `aimux events follow` prints them as they come.

The program gets the event on stdin, as one line:

```json
{
  "at": "2026-12-24T17:39:18.000Z",
  "event": "tab:turnComplete",
  "payload": { "projectId": "…", "tabId": "…", "idleMs": 1500 }
}
```

- One hook handles one event at a time, in order. Different hooks run side by side, six programs at most.
- It has 60 seconds, then it is killed with everything it started. What an ended hook left in the
  background goes on.
- An event is missed, and the log says so, when 64 runs are waiting already or when the hook has run 120
  times within a minute. The second stops a hook that causes its own event.

## Readouts

The program runs when a UI attaches, then every `every` seconds (at least 1; without it, not by the clock)
and after each of its `events`. It does not run while no UI is there. It has 30 seconds.

- `"place": "status"`, the default, shows the first line that is not empty, up to 80 cells.
- `"place": "panel"` shows up to 200 lines under `title`, as a widget at the bottom of the left bar until the user moves it.

Colours and other terminal codes are taken out. Printing nothing shows nothing. A program that fails shows
nothing either, and its reason goes to the log.

## What a program is told

| Variable                  | Value                                                                                                                                                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AIMUX_BIN_PATH`          | This aimux: `"$AIMUX_BIN_PATH" tab list`                                                                                                                                                                                    |
| `AIMUX_SOCKET_PATH`       | The daemon's socket                                                                                                                                                                                                         |
| `AIMUX_PLUGIN_ID`         | The plugin's id                                                                                                                                                                                                             |
| `AIMUX_PLUGIN_ROOT`       | Its directory                                                                                                                                                                                                               |
| `AIMUX_PLUGIN_CONFIG`     | Its settings in force, as a JSON object, secrets included                                                                                                                                                                   |
| `AIMUX_PLUGIN_STATE_DIR`  | Where to keep things. It exists, and is left when the plugin is uninstalled                                                                                                                                                 |
| `AIMUX_PLUGIN_CONFIG_DIR` | For files the user writes by hand                                                                                                                                                                                           |
| `AIMUX_CONTEXT_JSON`      | A hook's event, without `payload` when that is over 16 KB; a readout's `{"place", "readout"}`; `{"projectId", "tabId", "workspaceId", "workspacePath"}` for a command run by a key, `{}` for one run by `aimux plugin exec` |
| `AIMUX_ENV`               | `1`                                                                                                                                                                                                                         |

Of each output stream 256 KB are kept. What a hook prints, what a readout writes to stderr and every
failure go to the plugin's log: `aimux plugin log <id>`.

## Changing one

The daemon reads the plugins again after `link`, `unlink`, `install`, `update`, `uninstall`, `enable`,
`disable`, `set`, `unset`, `bind` and `unbind`. While an interface is
open, an edit by hand of a manifest or of `aimux.toml` is noticed within seconds. The programs themselves
are read at each run.

## What is not run

`entries` (JavaScript that ran inside aimux), `services` and `contributes.bars` are read and not run.
`plugin link`, `list` and `show` say so under `unsupported`; the rest of such a plugin works.

## For the UI

The daemon sends `Event.Readouts` (`../ipc/messages.blood`) after an attach and at every change, always
with all of them. `Request.ReloadPlugins` has the daemon read the plugins again, as after a change on the
settings screen. `Runner` in `runner.blood` is the daemon's side of it.
