---
title: Getting Started
description: Installing aimux, configuring it, and your first project.
---

# Getting Started

## Prerequisites

- macOS 15 or newer on Apple silicon, or Linux on x64 or arm64 with glibc 2.34 or newer (Debian 12,
  Ubuntu 22.04, Fedora 35 and later)
- `git`
- at least one assistant on your `PATH`, such as `claude` or `codex`
- optional: `gh`, for pull requests; `fzf`, for the directory search of the project picker

## 1. Install

```bash
curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
```

This puts the program in `~/.local/bin` and its skills and sounds in `~/.local/share/aimux`, after
checking the download against the SHA-256 of the release. It needs no root. `AIMUX_PREFIX` installs
under another directory, `AIMUX_VERSION=2.0.0` a given version.

Then look at what aimux makes of your machine:

```bash
aimux doctor
```

`aimux update` installs later versions.

## 2. Configure, if you want to

aimux works without any configuration, and most settings are on a screen in the app (`Ctrl+W ,`). To
write some down, create `~/.config/aimux/default/aimux.toml`:

```toml
[project_bar]
initial_visible = true

[keymaps.navigation]
"<C-g>" = { action = "project-picker", desc = "Project picker" }
```

What you write there is applied at every start. `aimux doctor` says when a line is wrong. Every key is
in the [config reference](reference/config-reference.md).

`default` is the profile. `AIMUX_PROFILE=work aimux` uses another one, with files, projects and tabs
of its own: see [Profiles](concepts/profiles.md).

## 3. Start

```bash
aimux
```

The first launch also installs shell completion. With no project yet, you start in the project picker.

## 4. Create Your First Project

The project picker is the main entrypoint for project management.

Typical first-run flow:

1. Open `aimux`
2. Create a project from the picker
3. Optionally attach a project directory
4. Open a tab for `claude`, `codex`, `opencode`, `grok`, `kimi`, or `terminal`
5. Use `i` to focus the terminal and `Ctrl+Z` to return to navigation mode

See [Projects](guide/projects.md) for the full project model.

## 5. Learn the Default Keys

Important defaults:

- `?` opens the help modal
- `i` enters terminal-input mode
- `Ctrl+G` opens the project picker
- `Ctrl+N` opens the new-tab modal
- `Ctrl+S` opens the snippet picker — see [Snippets](guide/snippets.md)
  for inline triggers (`:sig<space>`), built-in variables, and shell-backed
  variables
- `Ctrl+T` opens the theme picker
- `Ctrl+D` enters git mode — see [Git mode](guide/git-mode.md)
- the shipped leader key is `Ctrl+W`

See [Keymaps](guide/keymaps.md) for the full notation and merge rules.

## Files Created by the App

After you start using `aimux`, the profile directory may contain:

- `aimux.toml` - your config, if you wrote one
- `aimux.json` - app-managed runtime preferences
- `aimux-projects.json` - project catalog and per-project snapshots
- `aimux-snippets.json` - snippet catalog

See [Config and state](concepts/config-and-state.md) for the exact ownership of each file.
