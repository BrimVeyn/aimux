---
title: Architecture
description: The processes aimux is made of, what each owns, and where the code is.
---

# Architecture

aimux is one program that runs as three processes:

```text
UI ─────────┐
            ├── daemon ── terminal manager ── claude, codex, sh, …
aimux tab … ┘
```

| Process          | Started as               | Owns                                                             | When it stops                       |
| ---------------- | ------------------------ | ---------------------------------------------------------------- | ----------------------------------- |
| UI               | `aimux`                  | The screen, the keyboard, layouts, `aimux.json`                  | Tabs go on running                  |
| Daemon           | `aimux daemon`           | The list of tabs, projects and workspaces, assistant status, hooks | Tabs go on running; the next one finds them |
| Terminal manager | `aimux terminal-manager` | Every pseudo-terminal, its program and its screen                | Every program ends                  |

The UI and the commands start the daemon when there is none, and the daemon the terminal manager. The
terminal manager does as little as possible, so that it rarely needs replacing: this is why
`aimux update` can restart the daemon without touching your tabs.

They talk over Unix sockets in the [runtime directory](../reference/runtime-paths.md), which belongs to
one profile and one user. Two profiles share nothing.

## The code

Everything is under `blood/`:

| Directory                                   | What is in it                                                                      |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `main.blood`                                | The entry: which process or command to be. The version.                             |
| `ui/`, `state/`, `input/`, `theme/`         | The interface: drawing, what it knows, keys and mouse, colors                       |
| `git/`, `diff/`                             | Git and `gh`; patches, side-by-side rows, rendered Markdown                         |
| `settings/`, `usage/`                       | The settings screen; quotas and usage history                                       |
| `daemon/`                                   | The daemon                                                                          |
| `status/`                                   | Tells from a screen what an assistant is doing                                      |
| `hooks/`                                    | Claude Code's hooks, naming tabs and branches                                       |
| `plugins/`                                  | Runs plugins' programs                                                              |
| `tm/`                                       | The terminal manager                                                                |
| `ipc/`                                      | The messages between UI and daemon, and starting a daemon                            |
| `cli/`                                      | Every command, completion, `doctor`, `update`                                       |
| `config/`                                   | `aimux.toml`, keys, and the actions there are                                       |
| `catalog/`                                  | The files aimux writes: projects, preferences, snippets, plugins                    |
| `core/`                                     | Paths, processes, files, JSON                                                       |
| `release/`                                  | Archives, `install.sh`, the toolchain, workflows                                    |

Tests are in `*_tests.blood` beside what they test.

## A key press

1. The UI reads it from the terminal and looks it up in the keymap of the current mode.
2. In a terminal, a key that is not bound is encoded as the program expects and sent through the daemon
   to the terminal manager, which writes it to the pseudo-terminal.
3. The program answers. The terminal manager feeds the output to its emulator and sends the screen to
   the daemon.
4. The daemon passes it to every UI that shows this tab, and the UI draws what changed.

## Assistant status

The daemon reads the last lines of each assistant's screen and says whether it is working, waiting for
an answer, or idle. The rules, one set per assistant, are adapted from
[herdr](https://github.com/ogulcancelik/herdr). For Claude, the
[hooks](../guide/claude-integration.md) are more exact, and win while they speak.

## Protocol versions

Each side opens with the version it speaks, declared in `ipc/` for the UI and in `tm/protocol.blood` for
the terminal manager. Version 2.0 speaks those of the last 1.x, which is how a 2.0 daemon takes over the
tabs of a 1.x terminal manager.

A message that gains an optional member keeps the version. One that changes its meaning needs a new one,
and a terminal manager that is left behind then has to be restarted, which ends its tabs.

## Files

- `aimux.toml` is yours. aimux reads it at start and never writes it.
- `aimux.json`, `aimux-projects.json`, `aimux-snippets.json` and `plugins.json` are aimux's. They are
  replaced whole, through a temporary file, so that a crash leaves the old or the new one.

See [Config and state](../concepts/config-and-state.md).
