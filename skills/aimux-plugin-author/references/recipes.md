# Recipes

Each is a part of `aimux-plugin.json` and a program. Scripts are `sh` with `jq` where JSON is read;
any language does.

## A command on a key

```json
"commands": [{ "id": "standup", "title": "Copy what was done today", "command": ["./bin/standup"] }],
"contributes": {
  "keymaps": [{ "id": "standup", "mode": "navigation", "key": "<leader>y", "action": "standup",
                "description": "Copy what was done today" }]
}
```

The user changes the key with `aimux plugin bind <plugin> standup '<leader>Y'`.

## A program in a pane

```json
"panes": [{ "id": "lazygit", "title": "Lazygit", "command": ["lazygit"], "cwd": "workspace" }]
```

Give it a key as above, with `"action": "lazygit"`.

## Notify when an agent has finished

```json
"config": { "topic": { "type": "string", "label": "ntfy topic", "required": true, "secret": true } },
"hooks": [{ "event": "tab:turnComplete", "command": ["./bin/notify"] }]
```

```sh
#!/bin/sh
topic=$(printf '%s' "$AIMUX_PLUGIN_CONFIG" | jq -r '.topic // empty')
[ -n "$topic" ] || { echo "no topic set" >&2; exit 1; }
event=$(cat)
project=$(printf '%s' "$event" | jq -r .payload.projectId)
tab=$(printf '%s' "$event" | jq -r .payload.tabId)
title=$("$AIMUX_BIN_PATH" tab list --project "$project" | jq -r --arg t "$tab" '.tabs[] | select(.id == $t) | .title')
curl -fsS --max-time 20 --data-binary "${title:-A tab} has finished" "https://ntfy.sh/$topic" >/dev/null
```

This sends the tab's title to another service: tell the user.

## Answer an agent

```sh
"$AIMUX_BIN_PATH" tab send "$tab" --project "$project" --enter "Run the tests, then stop."
```

From a hook on `tab:turnComplete` this causes the next `tab:turnComplete`. Do it once per tab:

```sh
mark="$AIMUX_PLUGIN_STATE_DIR/$tab"
[ -e "$mark" ] && exit 0
: > "$mark"
```

## A figure in the status bar

```json
"readouts": [{ "id": "load", "command": ["./bin/load"], "every": 30 }]
```

```sh
#!/bin/sh
uptime | sed 's/.*averages*: *//; s/[ ,].*//'
```

One short line. Print nothing to show nothing.

## A panel that follows events

```json
"readouts": [{ "id": "turns", "place": "panel", "title": "Last turns", "command": ["./bin/turns"],
               "events": ["tab:turnComplete"] }],
"hooks": [{ "event": "tab:turnComplete", "command": ["./bin/keep"] }]
```

`bin/keep` appends the event to a file of the state directory, `bin/turns` prints its last lines. The two
run side by side: write a line in one go, and do not count on the hook being first.

## Build on installation

```json
"build": [["go", "build", "-o", "bin/tool", "."]],
"commands": [{ "id": "run", "title": "Run it", "command": ["./bin/tool"] }]
```

People see the build commands and agree to them before they run. Installed copies are rebuilt by
`aimux plugin update` when `version` goes up.
