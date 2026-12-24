---
title: Profiles
description: Profile selection, env vars, directory layout, and runtime isolation.
---

# Profiles

Profiles isolate `aimux` environments on the same machine.

Each profile has its own:

- `aimux.toml`
- preferences and plugins
- project catalog
- snippet catalog
- daemon socket
- terminal-manager socket

## Selecting the Active Profile

`aimux` resolves the active profile from environment variables in this order:

1. `AIMUX_PROFILE`
2. `AIMUX_RUNTIME_PROFILE`
3. `default`

Examples:

```bash
aimux
```

Uses the `default` profile unless one of the environment variables is set.

```bash
AIMUX_PROFILE=work aimux
```

Uses the `work` profile.

## Profile Name Sanitization

Profile names are normalized before use.

The runtime:

- trims whitespace
- lowercases the name
- replaces non `[a-z0-9._-]` characters with `-`
- collapses repeated `-`
- falls back to `default` if the result is empty

Example:

- `Dev Sandbox` becomes `dev-sandbox`

## Config Directory Layout

The config profiles root is:

```text
~/.config/aimux/
```

The active profile directory is:

```text
~/.config/aimux/<profile>/
```

Typical contents:

```text
~/.config/aimux/default/
|- aimux.toml
|- aimux.json
|- aimux-projects.json
`- aimux-snippets.json
```

## Runtime Directory Layout

The daemon and terminal manager do not use the config directory for their socket
files.

Runtime base directory:

- if `XDG_RUNTIME_DIR` is set: `XDG_RUNTIME_DIR/aimux-<profile>`
- otherwise: `~/.local/state/aimux-<profile>`

Socket files inside that directory:

- `daemon.sock`
- `terminal-manager.sock`

See `../reference/runtime-paths.md` for the exact paths.

## Why Profiles Matter

Profiles are the safest way to keep environments isolated.

Common uses:

- a normal `default` profile for daily use
- a `dev` profile for source builds
- a `work` profile for a separate project catalog and snippet set
- a temporary profile for testing a risky config change

## Trying Another Build

Give a build you are trying its own profile, and it leaves your running aimux
alone:

```bash
AIMUX_PROFILE=dev ./aimux
```

Commands take `--profile <name>` as well. `aimux profile list` shows the profiles
on this machine and which are running.
