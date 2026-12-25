---
title: Claude Code Integration
description: How aimux drives per-tab activity state from Claude Code's lifecycle hooks.
---

# Claude Code Integration

When the active assistant in a tab is Claude Code, aimux can drive the tab's
activity indicator (`working` / `waiting-input` / `idle`) from Claude's own
lifecycle hooks, instead of scraping the terminal. Hooks fire deterministically
on prompt submit, tool calls, completion, and notifications, which avoids the
false-`idle` flicker the visual classifier produces when an overlay (e.g.
**Ctrl+T** todo list) blanks the viewport.

The integration is **opt-in** and **off by default**: aimux will not touch
your `~/.claude/settings.json` until you enable it. A small visual classifier
keeps running as a fallback either way — it owns the `waiting-input` verdict
(permission prompts, `tab to amend`, yes/no dialogs) even when a Claude hook
says `working`.

## Enabling It

In `aimux.toml`:

```toml
[integrations]
claude_hooks = true
```

Or flip **Claude Code hooks** on the settings screen. Turning it off stops aimux
from _re-installing_ the entries; those already installed stay until you remove
them (see [Opting Out](#opting-out)).

The hooks also tell aimux which files Claude edits, which
[Ready to test](ready-to-test.md) uses when several assistants share a workspace.

## What aimux Installs

On first launch the app idempotently patches `~/.claude/settings.json`,
appending six hook entries — one per event aimux needs:

```json
{
  "hooks": {
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "'/home/me/.local/bin/aimux' aimux-agent-state",
            "__aimux": true
          }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "*",
        "hooks": [{ "type": "command", "command": "<...>", "__aimux": true }]
      }
    ],
    "PostToolUse": [
      { "matcher": "*", "hooks": [{ "type": "command", "command": "<...>", "__aimux": true }] }
    ],
    "Stop": [{ "hooks": [{ "type": "command", "command": "<...>", "__aimux": true }] }],
    "SubagentStop": [{ "hooks": [{ "type": "command", "command": "<...>", "__aimux": true }] }],
    "Notification": [{ "hooks": [{ "type": "command", "command": "<...>", "__aimux": true }] }]
  }
}
```

Entries carry the marker `__aimux: true`. On every aimux startup the installer
removes its own entries, those of 1.x included, and writes them again with the
path of the program that is running. Hooks you added manually (without the marker) are
preserved untouched.

## The Hook Command

`aimux aimux-agent-state` is what Claude Code runs, once per event. It:

1. Finds the daemon's address in the file `$AIMUX_HOOK_URL_FILE` names.
2. Reads Claude's event from stdin and adds `aimuxPaneId`, from `$AIMUX_PANE_ID`.
3. Sends it to `http://127.0.0.1:<port>/hook/claude`, for two seconds at most.
4. Keeps the pictures a tool answered, and in the classic screen has Claude leave
   lines free for them. See [Pictures in the conversation](sharing-images.md#what-the-assistant-sees).
   What tools answer is not sent to the daemon when there is a picture in it.
5. Always exits 0: a failure here must never break Claude. Outside aimux it does
   nothing and prints nothing.

## How It Finds the Daemon

The daemon listens on `127.0.0.1`, on a port the system picks, and writes the
address to a file of the profile:

```text
<runtime-dir>/aimux-<profile>/claude-hook.url
```

(See [Runtime Paths](../reference/runtime-paths.md).)

Every program started in a tab gets two variables:

| Variable              | Value                                                        |
| --------------------- | ------------------------------------------------------------ |
| `AIMUX_PANE_ID`       | The tab it runs in.                                          |
| `AIMUX_HOOK_URL_FILE` | Absolute path to the file above. **Not** the address itself. |

A tab outlives a daemon restart, and the new daemon has another port. Reading the
file at each event is what makes the hooks find it.

## Subagent Filter

Claude Code emits the standard hook events from inside a Task subagent too.
Routing those to the parent pane would flip it to `idle` while the parent is
still mid-turn. aimux ignores:

- `SubagentStop` (always).
- Any event whose payload carries a non-empty `parent_tool_use_id`.

This keeps the parent pane's activity correct while subagents run.

## Arbitration Between Hook and Visual Classifier

For 10 seconds after a hook event lands, the hook verdict overrides the
visual classifier — except when the visual sees a `waiting-input` prompt, in
which case the visual wins (it catches permission prompts that don't trigger
a `Notification` hook). After 10 s with no hook, the visual classifier takes
over.

| Hook event                          | Mapped activity |
| ----------------------------------- | --------------- |
| `UserPromptSubmit`                  | `working`       |
| `PreToolUse`                        | `working`       |
| `PostToolUse`                       | `working`       |
| `Stop`                              | `idle`          |
| `Notification`                      | `waiting-input` |
| `SubagentStop`                      | _ignored_       |
| any event with `parent_tool_use_id` | _ignored_       |

## Opting Out

1. In `aimux.toml`, set `integrations.claude_hooks` to `false` (or remove the
   key). aimux will stop _re-installing_ on subsequent launches.
2. Open `~/.claude/settings.json` and delete the entries carrying
   `"__aimux": true`. Other entries you may have added stay untouched.

The flag gates _the installer_, not the hook server itself: removing the
entries in `settings.json` is what actually silences the callbacks.

## Verifying the Integration

After starting aimux with the integration on:

```sh
# 1. The daemon should have published its hook URL.
cat ~/.local/state/aimux-default/claude-hook.url
#   => http://127.0.0.1:NNNNN/hook/claude

# 2. settings.json should contain six __aimux entries.
jq '.hooks' ~/.claude/settings.json

# 3. End-to-end probe (replace TAB_ID with a real tab id from the sidebar).
URL=$(cat ~/.local/state/aimux-default/claude-hook.url)
curl -s -X POST -H 'Content-Type: application/json' \
  --data '{"aimuxPaneId":"TAB_ID","hook_event_name":"PreToolUse"}' \
  "$URL"
# Expected: ok
# The tab should flip to `working` within a tick (500 ms).
```

Replace `aimux-default` with `aimux-dev` (or whatever your profile is) if you
run aimux under a non-default `AIMUX_PROFILE`.

## Troubleshooting

The Claude session that's already running won't see new hooks until Claude is
restarted — Claude Code reads `settings.json` at session start. If you just
installed aimux or just enabled the integration, close and reopen the Claude
tab.

If `claude-hook.url` is missing under the runtime directory, the daemon is not
running or could not open a port. `aimux restart-daemon` starts it again; your
tabs stay.

## Related Docs

- [Runtime Paths](../reference/runtime-paths.md) — where `claude-hook.url`
  lives per profile.
- [Architecture](../developer/architecture.md) — the daemon / terminal-manager
  / app split that the hook server bolts onto.
