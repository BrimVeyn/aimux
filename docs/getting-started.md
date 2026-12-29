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
- for pictures: [Ghostty](https://ghostty.org) or [Kitty](https://sw.kovidgoyal.net/kitty/), and no tmux around aimux
- a [Nerd Font](https://www.nerdfonts.com) for the icons
- optional: `gh`, for pull requests; `ffmpeg`, for recordings, videos and sounds; `poppler`, for changed PDFs; Chrome, to capture web
  pages; Xcode or `adb`, to capture simulators and Android devices

## 1. Install

```bash
curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
```

This puts the program in `~/.local/bin` and its skills, sounds, sprites and browser extension in `~/.local/share/aimux`, after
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

The first launch also installs shell completion. With no project yet, you start in the project picker;
later, in the project you had open last.

## 4. Create Your First Project

1. In the picker, press `Enter` on **Create new project**.
2. Type part of the name of a repository. aimux looks for them under your home directory. `Enter` takes the one
   selected and proposes its name; `Enter` again creates the project.
3. Press `Ctrl+N` and choose what to start: Claude, Codex, OpenCode, Grok, Kimi, Antigravity, a terminal or a
   [browser tab](guide/live-page.md#a-browser-tab).
4. You are typing in it now. `Ctrl+Z` goes back to navigation, and `i` into the terminal again.
5. `Ctrl+P` starts a second task beside it, in a [workspace](guide/workspaces.md) of its own.

![Two projects with their workspaces, an assistant that has finished, and what it changed](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/overview.png)

See [Projects](guide/projects.md) for the full project model.

## 5. Learn the Default Keys

Important defaults:

- `?` opens the help modal
- `i` enters terminal-input mode
- `Ctrl+G` opens the project picker
- `Ctrl+N` opens the new-tab modal
- `Ctrl+P` creates a workspace
- `Ctrl+S` opens the snippet picker — see [Snippets](guide/snippets.md)
  for inline triggers (`:sig<space>`), built-in variables, and shell-backed
  variables
- `Ctrl+T` opens the theme picker
- `Ctrl+D` enters git mode — see [Git mode](guide/git-mode.md)
- the leader key is `Ctrl+W`: `Ctrl+W s` captures an area of the screen for the assistant, `Ctrl+W ,` opens
  the settings

See [Keymaps](guide/keymaps.md) for the full notation and merge rules.

## Files Created by the App

After you start using `aimux`, the profile directory may contain:

- `aimux.toml` - your config, if you wrote one
- `aimux.json` - app-managed runtime preferences
- `aimux-projects.json` - project catalog and per-project snapshots
- `aimux-snippets.json` - snippet catalog

See [Config and state](concepts/config-and-state.md) for the exact ownership of each file.
