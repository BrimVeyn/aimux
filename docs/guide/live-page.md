---
title: Live page
description: The site you work on beside the assistant that changes it — use it, point at an element, and the remark is in the prompt.
---

# Live page

The site your [dev server](servers.md) serves, in a pane beside the assistant. It changes as the assistant saves
files. Point at an element, say what about it, and that is in the assistant's prompt, with a picture, the
component and the file. You read it there and send it.

```text
 › [1] Claude   ×  +                  ‹  ↻  localhost:5173    Use  Point  pane  Chrome  ↗  ✕
                                      ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐
 > make the header smaller                 the page, as a browser draws it
                                      └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘
```

It needs a terminal that draws pictures (Ghostty, Kitty or WezTerm, not inside tmux), and Chrome or
[Blood Browser](#which-browser). It needs no extension.

## Opening it

- `W` in navigation mode, or `Leader+W` from the terminal; again to close it.
- **◨** in the [Run tab](workspaces.md#run-script) of the setup widget.
- Right-click a server in the projects list, **Show beside the panes**.

It shows the server of the workspace's run, or else any that aimux found in the workspace. With several it
asks which. When none runs it says so, and opens the page as soon as one does. A server that stops answering is tried
again until it is back. Click the address to type another.

Each workspace has a page of its own, and aimux remembers its address and its width. Drag the edge between the page
and the panes to share the room differently.

## Using the page

Click it, or press `Leader+l` in the last pane. Clicks, the wheel, keys and pastes then go to the page, and
the badge in the status bar says `PAGE`. The keys below are aimux's; all others are the page's.

| Key            | Does                                                      |
| -------------- | --------------------------------------------------------- |
| `Ctrl+Z`       | Leaves the page, for navigation mode                      |
| `Leader+h`     | Goes back to the pane                                     |
| `Leader+e`     | Points at an element                                      |
| `Leader+r`     | Reloads                                                   |
| `Leader+[`     | Goes back                                                 |
| `Leader+a`     | Edits the address                                         |
| `Leader+m`     | Chooses the width: the pane's, or one of the page sizes   |
| `Leader+o`     | Opens the page in your own browser                        |
| `Leader+n`     | Shows the page in the other of the two browsers           |
| `Leader+W`     | Closes it                                                 |

The controls above the page do the same with the mouse. The widths are those of
[`page_captures.sizes`](../reference/config-reference.md#page_captures). A page wider than the pane is drawn smaller,
never larger.

## Pointing at an element

1. Press `Leader+e`, or **Point** above the page. The badge says `POINT`.
2. Move to the element: it is outlined. `↑` takes the one around it, `Esc` gives up.
3. Click it, or press `Enter`. The page does not get that click.
4. Type your remark. `Shift+Enter` starts a new line. `Enter` puts it in the prompt; nothing is sent.

It goes to the assistant of the page's workspace; with several, you choose. An assistant that is asking a question
gets nothing, since a paste could answer it. Your remark is still there when you try again.

The prompt is that of the [web element picker](web-picker.md): what the page says of itself is cleaned, shortened, and
marked `page>` as data. [Its limits](web-picker.md#limits) on frames and on what the source line means are the same.

## Which browser

```toml
[live_page]
engine = "auto"
```

- `auto`: [Blood Browser](https://github.com/context-dot-dev/blood-browser) when `blood-browser` is installed, and
  Chrome when it is not. Blood Browser is light, and young: some pages come out blank. aimux then says so, shows the page
  in Chrome, and remembers it for that server of the project.
- `blood` or `chrome`: that one, always.

A click on the browser's name above the page changes over to the other for this server, and that is remembered too.
aimux installs neither; `aimux doctor` says whether Blood Browser is there. Chrome is the one that
[`page_captures.browser`](../reference/config-reference.md#page_captures) names, or the one aimux finds.

## Signing in

Each browser has a profile for the live page alone, in `~/.local/state/aimux-<profile>/live-page/`, readable by you only.
It is never your own Chrome's. Sign in on the page as you would anywhere: it stays signed in the next time, if the site
means it to outlive the browser. The two browsers do not share it. To forget everything, close aimux and delete that
folder.

## What a page may do

- aimux talks to the browser over a pipe of its own. There is no port that another program could use.
- Downloads, notifications, the camera, the position and the like are refused, without asking you. A dialog of the page
  (`alert`, `confirm`, `prompt`) is answered with no at once, and aimux tells you what it said.
- A window that you open by a click opens in the pane; others are closed.

## What it costs

A page that does not move sends nothing, and one that is out of sight is not drawn. The browser runs from when you open
a page until the last one is closed, or aimux is. Chrome takes about 1 GB of memory for it, Blood Browser 70 to 220 MB.

## Limits

- Pages that move are shown about 18 times a second. There is no sound.
- Blood Browser does not advance CSS animations, and runs a hidden page's scripts at full pace.
- Signing in with a passkey or in a window of its own may not work: use your browser for that.
