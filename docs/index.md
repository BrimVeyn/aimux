---
title: aimux
description: Terminal multiplexer for AI CLIs — Claude, Codex, OpenCode, and shells in one TUI.
---

# aimux Documentation

New here? Start with [Getting started](getting-started.md). Coming from 1.x? Read
[Migrating to 2.0](guide/migrating-to-2.md).

## Concepts

- [Config and state](concepts/config-and-state.md): what you write in `aimux.toml`, and what aimux
  saves itself
- [Profiles](concepts/profiles.md): several aimux side by side, and where each keeps its files

## Guides

- [Migrating to 2.0](guide/migrating-to-2.md): from 1.x, and back
- [Settings](guide/settings.md): the settings screen, and which file each one lands in
- [Projects](guide/projects.md): the picker, the tab bar, what is saved
- [Workspaces](guide/workspaces.md): a git worktree per task, reviewed against its base
- [Sharing images](guide/sharing-images.md): screenshots, recordings, simulators and web pages into
  the prompt, and remarks on pictures
- [Git mode](guide/git-mode.md): review, stage, commit, push, and the git log
- [Links](guide/links.md): open the addresses and files a program prints
- [Ready to test](guide/ready-to-test.md): what an assistant's last turn changed, and your answer
- [Web element picker](guide/web-picker.md): point at an element in Chrome, for an assistant
- [Live page](guide/live-page.md): your site beside the assistant or in a tab, and remarks on its elements
- [Dev servers](guide/servers.md): the ports your tabs listen on, by workspace
- [Keymaps](guide/keymaps.md): key notation, modes, your own keys
- [Themes](guide/themes.md): the picker, and a theme of your own
- [Snippets](guide/snippets.md): reusable text, triggers, variables
- [Claude integration](guide/claude-integration.md): the hooks aimux adds to Claude Code
- [AI usage indicator](guide/ai-usage-indicator.md): your quotas in the status bar
- [Usage history](guide/usage-history.md): tokens per day, model and branch

## Reference

- [CLI](reference/cli.md): every command and what it answers
- [Config](reference/config-reference.md): every key of `aimux.toml`, and every action
- [Runtime paths](reference/runtime-paths.md): config, state, and socket files

## Developer notes

- [Architecture](developer/architecture.md): the processes, and where the code is
