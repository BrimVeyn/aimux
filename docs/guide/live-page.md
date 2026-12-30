---
title: Live page
description: The site you work on beside the assistant that changes it — use it, point at an element, and the remark is in the prompt.
---

# Live page

The site your [dev server](servers.md) serves, in a pane beside the assistant or in a [tab of its own](#a-browser-tab).
It changes as the assistant saves files. Point at an element, say what about it, and that is in the assistant's prompt,
with a picture, the component and the file. You read it there and send it.

```text
 › [1] Claude   ×  +                          ‹  ↻  localhost:5173    Use  Point  pane  ↗  ✕
                                              ┌┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┐
 > make the header smaller                         the page, as Chrome draws it
                                              └┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┘
```

It needs a terminal that draws pictures (Ghostty, Kitty or WezTerm, not inside tmux) and Chrome, the one that
[`page_captures.browser`](../reference/config-reference.md#page_captures) names or the one aimux finds. It needs no
extension.

## Opening it

- `W` in navigation mode, or `Leader+W` from the terminal; again to close it.
- **◨** in the [Run tab](workspaces.md#run-script) of the setup widget.
- Right-click a server in the projects list, **Show beside the panes**.

It shows the server of the workspace's run, or else any that aimux found in the workspace. With several it
asks which. When none runs it says so, and opens the page as soon as one does. A server that stops answering is tried
again until it is back. Click the address to type another.

While a page loads, the last one stays on screen until the new one has something to show, or for three seconds at most.

Each workspace has a page of its own, and aimux remembers its address and its width. Drag the edge between the page
and the panes to share the room differently.

## A browser tab

`Ctrl+N`, then **Browser**. Choose a server that runs, those of this workspace first, or type an address:
`localhost:5173`, `5173` and `example.com/page` will do. What you type also narrows the list down.

The page has the whole pane, with the same controls and the same keys as beside the panes. It is a tab like the others:
switch to it, name it, move it, split it, close it. Until you name it, it is called what the page is. Several can be
open, each on a page of its own, and they are back where they were when aimux starts again.

- **Browser** is in the list for a split as well, and splitting a browser tab opens its page a second time.
- Right-click a server in the projects list, **Show in a tab**.
- A [key](keymaps.md) of your own can go straight to the choice of an address: bind it to `new-browser-tab`.

A tab stays on its address, whatever servers come and go. The page beside the panes follows its workspace's server.

## Using the page

Click it, press `Leader+l` in the last pane for the one beside it, or `i` for a browser tab. Clicks, the wheel, keys
and pastes then go to the page, and the badge in the status bar says `PAGE`. The pointer has the shape the page gives
it: a hand on a link, a caret over text, a crosshair while you point at an element. The keys below are aimux's; all others are
the page's.

| Key            | Does                                                      |
| -------------- | --------------------------------------------------------- |
| `Ctrl+Z`       | Leaves the page, for navigation mode                      |
| `Leader+h`     | Goes back to the pane; in a browser tab, `h` `j` `k` `l`  |
| `Leader+e`     | Points at an element                                      |
| `Leader+r`     | Reloads                                                   |
| `Leader+[`     | Goes back                                                 |
| `Leader+a`     | Edits the address                                         |
| `Leader+m`     | Chooses the width: the pane's, or one of the page sizes   |
| `Leader+o`     | Opens the page in your own browser                        |
| `Leader+q`     | Closes it                                                 |
| `Leader+W`     | Opens or closes the page beside the panes                 |
| `Leader+1`…`9` | Goes to that tab                                          |

The controls above the page do the same with the mouse. The widths are those of
[`page_captures.sizes`](../reference/config-reference.md#page_captures). A page wider than the pane is drawn smaller,
never larger.

### Scrolling with a trackpad

A terminal passes a scroll on in whole rows. On macOS aimux also reads the movement itself, to the pixel and with the
run-out of a flick, so that the page goes with your fingers. It listens to scrolls only, never to keys, while a page is
on screen, and uses them when the terminal says that they are over the page.

aimux never asks for a permission for this. macOS files it under **Privacy & Security → Input Monitoring**, so aimux
does it only if your terminal is already on in that list. Turn it on there yourself if you want it, and open aimux
again. Without it, with a mouse that has a wheel, over SSH and on Linux, the terminal's rows are smoothed instead.

## Pointing at an element

1. Press `Leader+e`, or **Point** above the page. The badge says `POINT`.
2. Move to the element: it is outlined. `↑` takes the one around it, `Esc` gives up.
3. Click it, or press `Enter`. The page does not get that click.
4. Type your remark. `Shift+Enter` starts a new line. `Enter` puts it in the prompt; nothing is sent.

It goes to the assistant of the page's workspace; with several, you choose. An assistant that is asking a question
gets nothing, since a paste could answer it. Your remark is still there when you try again. When the workspace has no
assistant, aimux says so and keeps the remark: open one, and the field is back on the page.

The prompt is that of the [web element picker](web-picker.md): what the page says of itself is cleaned, shortened, and
marked `page>` as data. [Its limits](web-picker.md#limits) on frames and on what the source line means are the same.

## Signing in

The pages have a browser profile of their own, in `~/.local/state/aimux-<profile>/live-page/`, readable by you only.
It is never your own Chrome's. Sign in on the page as you would anywhere: it stays signed in the next time, if the site
means it to outlive the browser. To forget everything, close aimux and delete that folder.

## What a page may do

- aimux talks to the browser over a pipe of its own. There is no port that another program could use.
- Downloads, notifications, the camera, the position and the like are refused, without asking you. A dialog of the page
  (`alert`, `confirm`, `prompt`) is answered with no at once, and aimux tells you what it said.
- A window that you open by a click opens in the pane; others are closed.

## What it costs

Chrome draws a page that moves up to 60 times a second, and one that holds still sends nothing. Between two pictures,
aimux slides the part that scrolls, up to as often as your screen shows it. It is drawn a little
quicker while it moves, and exactly once it stops. A page out of sight, behind another tab or in another workspace, is
not drawn at all; it stays open, so that its state is there when you come back.

Chrome runs from when you open a page until the last one is closed, or aimux is. It takes about 1 GB of memory, and a
tab more adds what its page takes.

## Limits

- There is no sound.
- Chrome without a window draws no more than 60 pictures a second. Scrolling up or down goes beyond that, as above;
  scrolling sideways, animations and videos do not.
- Signing in with a passkey or in a window of its own may not work: use your browser for that.
- An older aimux does not know browser tabs: it leaves them out, and they are gone once it has saved the project.
- `aimux tab` lists the tabs that run a program, and so no browser tabs.
