---
title: Dev servers
description: The ports the programs in your tabs listen on, by workspace, and how to open them.
---

# Dev servers

When a program in a tab starts a web server, its port shows under the tab's workspace in the
projects list, with the name of the tab it runs in:

```
 feat/dark
  :5173 Dev server
  :6006 Storybook
```

So with several agents at work you can tell which port is which branch.

![A workspace with its server, :4173, in the projects list](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/overview.png)

- Click a line to open the server in your browser.
- Right-click it to open it, show it beside the panes, copy its address, or go to its tab.
- `w` in navigation mode, or `Leader+w` from the terminal, opens the server of the workspace on
  screen. With several, it asks which. The action is `open-server`; see [Keymaps](keymaps.md) to
  give it other keys.
- `W`, or `Leader+W` from the terminal, shows it beside the panes instead, and `Ctrl+N`, **Browser** in a tab: see
  [Live page](live-page.md).

The servers started with the [Run tab](workspaces.md#run-script) of the setup widget also have a button there.

Four lines show at most; the last then counts the others, and a click on it lists them all.

## What is found

A server belongs to the tab it was started from, even once it runs in the background. The address
is `http://localhost:PORT`. When two servers have the same port, one on `127.0.0.1` and the other on
`[::1]`, each shows its exact address, since `localhost` would open either.

To tell web servers from others, aimux sends each new one a single request with a method that does
not exist (`AIMUX`). Servers refuse it without building a page; some write that refusal in their log.
Databases, debuggers and the like are left out of the list, and `aimux server list` has them.

aimux looks for servers at most every two seconds while the tabs print, every 15 seconds while they
are quiet, and not at all while no aimux is open.

## What is not found

- The ports of the assistants themselves, and of aimux: Claude Code opens one for editors.
- Servers in a container or on another machine: they are not processes of your tabs.
- On macOS, a server of which every process, up to the tab's shell, is a program of the system
  (such as `/usr/bin/nc` started from `/bin/zsh`) once it has left the tab: macOS hides where these
  come from.

## From an agent

```bash
aimux server list
```

prints the same as JSON; see the [CLI reference](../reference/cli.md#aimux-server).
