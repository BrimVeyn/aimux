---
title: Sharing images
description: Take a picture of the screen, offer new screenshots and recordings, and put them in an assistant's prompt.
---

# Sharing images

What you see on the screen goes to the assistant in front with a key or two. aimux puts the pictures in
its prompt and stops there: you write what you want about them, and you press `Enter`.

| Key        | Does                                                                           |
| ---------- | ------------------------------------------------------------------------------ |
| `Leader+s` | Draw an area of the screen, and attach it                                      |
| `Leader+a` | Attach the screenshot or recording that was just saved                         |
| `Leader+g` | Open the captures: yours, aimux's and the assistants', newest first            |
| `Leader+v` | Look at the picture an assistant's tool answered, and comment on it            |
| `Leader+d` | Take the screen of a [simulator or an Android device](#simulators-and-android) |
| `Leader+D` | Record it; the same key stops                                                  |
| `Leader+p` | Take a [web page at three sizes](#a-web-page-at-three-sizes)                   |

On macOS, `Control+Option+S` does what `Leader+s` does from [any application](#from-any-application).

The keys in the table work in `navigation` and in `terminal-input`, and you can [change them](keymaps.md#sharing-images).

## Take a picture

`Leader+s` opens the tool of macOS: drag an area, or press `Space` to pick a window. `Esc` gives up, and
nothing happens. The picture is for the tab that was in front when you pressed the key.

macOS lets a terminal see the screen only if you allow it, in **System Settings › Privacy & Security ›
Screen & System Audio Recording**. Allow the terminal aimux runs in, then restart it. aimux says so when
that is what is missing.

On Linux it uses `grim` with `slurp` on Wayland, `maim` on X11, else `gnome-screenshot` or `spectacle`.

## From any application

On macOS, press `Control+Option+S` in your browser, or wherever you are, while aimux is open somewhere.
Draw the area, or press `Space` for a window. You stay where you are: the picture waits in the prompt of
the assistant that was last in front in aimux, and a sound and a notification say which one. When it
cannot go there, they say why, and the picture is among the [captures](#the-captures).

The notifications come from Script Editor, as macOS calls it. If you see none, allow them in **System
Settings › Notifications**. The sound follows the volume of aimux's own, and is off when that is.

To change the combination, set **Capture shortcut** in the [settings](settings.md) or in `aimux.toml`:

```toml
[captures]
shortcut = "Control+Command+P"   # "" for none
```

It takes `Control`, `Option`, `Shift` and `Command`, with a letter, a digit, a sign, `Space`, or `F1` to
`F20`. One of them has to be `Control` or `Command`, except with an F key. The letter is the one printed on
your key, whatever the layout. It needs no permission of macOS beyond the one above.

- Closing aimux gives the combination back.
- With several aimux open, the one opened first has it. The next one says so, and takes over when the first
  is closed.
- aimux tells you when macOS uses the combination itself. It cannot see other applications: if one of them
  reacts too, choose another combination.

### On Linux, and from other tools

`aimux capture` does the same, on both systems. On Linux aimux cannot take a shortcut by itself, so give this
command one in the settings of your desktop:

- **GNOME**: Settings › Keyboard › View and Customize Shortcuts › Custom Shortcuts
- **KDE Plasma**: System Settings › Shortcuts › Add New › Command
- **Sway**: `bindsym Ctrl+Mod1+s exec aimux capture`; **Hyprland**: `bind = CTRL ALT, S, exec, aimux capture`

Raycast, Shortcuts and the like can run it too. They may not know your `PATH`: give them what
`command -v aimux` prints. With a [profile](../reference/cli.md), add `--profile NAME`. What
became of the capture is notified with `notify-send` on Linux.

## Simulators and Android

`Leader+d` attaches the screen of the booted iOS simulator, or of the Android device or emulator that is
connected. With several, it asks which. `Leader+D` records it, and the same key stops, after 60 seconds at
the latest; you then choose among [the frames](#recordings). aimux boots nothing and changes nothing on
the device.

- iOS needs Xcode. Only simulators: a real iPhone has no such tool.
- Android needs `adb`, from `PATH`, `ANDROID_HOME`, or where Android Studio puts the SDK. A phone has to
  allow USB debugging.
- Recordings need `ffmpeg`, as all recordings do.

## A web page at three sizes

`Leader+p` asks for an address, and offers the [servers](servers.md) of the workspace: `Enter` alone
takes the first. The page is opened at the size of a phone, a tablet and a desktop, and the three
pictures are attached. Each shows what fits in the window, from the top.

The pictures are taken by the Chrome you have, without a window and with an empty profile. So **a page you
are logged in to appears logged out**, and nothing of your own Chrome is touched.

```toml
[page_captures]
sizes = "390x844, 820x1180, 1440x900"
browser = "/Applications/Chromium.app/Contents/MacOS/Chromium"  # when it is not found by itself
```

Up to six sizes, from 200 to 4000 pixels. Under 600 wide, a page is shown as a phone would, at twice the
pixels.

## New screenshots and recordings

When macOS saves a screenshot or a recording, a small message offers it for 15 seconds. `Leader+a`, or a
click on the message, attaches it. Several taken in a row are offered together. Leave the message alone
and it goes away.

aimux looks where macOS saves them: the folder chosen in the options of the Screenshot app, else your
desktop. There it only takes files named like a capture, in any of the common languages. To have it look
elsewhere, name the folder in the [settings](settings.md); all the pictures and recordings in that folder
then count. On Linux it is `$XDG_SCREENSHOTS_DIR`, else `Screenshots` in your pictures folder.

macOS may ask whether your terminal may read the desktop. If you refuse, aimux tells you once and offers
nothing; the captures it takes itself still work.

## The captures

`Leader+g` shows them as pictures, in a terminal that can draw them (Ghostty, kitty, WezTerm), else as a
list of names.

| Key             | Does                                                             |
| --------------- | ---------------------------------------------------------------- |
| `h` `j` `k` `l` | Move; the arrow keys too                                         |
| `Space`         | Choose it, or not any more                                       |
| `Enter`         | Attach the chosen ones, in the order you chose them, or this one |
| `v`             | Look at it large, and [comment on it](#comment-on-a-picture)     |
| `Tab`           | Show all, only yours, or only those of assistants                |
| `o`             | Open it in the application of the system                         |
| `y`             | Copy its path                                                    |
| `Esc`           | Close                                                            |

With the mouse, a click chooses and the **Attach** button attaches.

aimux never moves, changes or deletes your files. The captures it took are its own: it keeps the last 100
of them, for 7 days at most, in `~/.local/state/aimux-<profile>/captures`, which only you can read. The
frames of recordings are kept there too.

## What the assistant sees

Claude Code takes pictures too: a screenshot of the browser through an MCP server, an image it reads. aimux
shows them where they belong, in the conversation.

- In Claude's **full screen**, Claude draws them small itself. Click one to see it as large as it was.
- In its **classic screen** it draws none, so aimux does, between the lines. This needs the
  [Claude Code hooks](claude-integration.md), which are off until you turn them on in **Settings ›
  Integrations**. aimux says so once, and never turns them on itself.

`Leader+v` opens the picture nearest the prompt, or the last one when none is in view. It works without the
hooks, for the conversations aimux started. The gallery (`Leader+g`) has them as well.

Pictures between the lines need a terminal that draws them (Ghostty, kitty, WezTerm). Turn them off with
**Pictures in the conversation** in the [settings](settings.md); lines Claude already left free stay empty.

aimux finds the original of a small picture by comparing it with those you gave the tab, your latest captures and
those of the conversation. When two are too much alike to tell, or when the original is in none of these (a picture
you pasted from the clipboard and have not sent yet), it shows the small one and says so, rather than a wrong one.

The originals come from Claude's own record of the conversation. aimux keeps copies in
`~/.local/state/aimux-<profile>/agent-pictures`, which only you can read: 200 at most, for 7 days, and no more
than 300 MB.

## Comment on a picture

Open any picture, the assistant's or yours: click it, press `Leader+v`, or `v` among the captures. Click where
something is to be said, or drag to frame an area, and type the remark. Each gets a number. Click a number, or
inside a frame, to remove it; `u` brings it back. To change a remark, click it in the list.

| Key                     | Does                                                        |
| ----------------------- | ----------------------------------------------------------- |
| `h` `j` `k` `l`, arrows | Move; with `Shift` the letters go further                   |
| `Space` or `i`          | Put a mark and type its remark, or change the one here      |
| `Tab` `Shift+Tab`       | Go to the next mark, or the one before                      |
| `v`                     | Begin a frame here; move, then `Space` ends it              |
| `x`                     | Remove the mark                                             |
| `u`                     | Bring back the last one removed                             |
| `n` `p`                 | The next picture, or the one before                         |
| `Enter`                 | Attach                                                      |
| `o` `y`                 | Open the picture in the system's application, copy its path |
| `Esc`                   | Give up the frame, else close; the marks are there when you come back               |

The assistant gets a copy with the numbers and frames drawn on it, and the remarks by their numbers. If you marked
several pictures they go together. The picture itself is never changed, and as always nothing is sent until
you press `Enter` in the prompt. A picture goes back to the assistant it came from.

When the picture still waits in Claude Code's prompt, the copy takes its place there and the remarks go to the end of
what you typed. Should aimux not be able to tell where it stands, it leaves the prompt as it is and says so.

![What the assistant gets: a page with a numbered frame and a numbered mark on it](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/marked-picture.png)

## Recordings

Assistants do not watch videos, so a recording is turned into frames: the first, the last, and the
moments where the picture changed and came to rest, 12 at most and never closer than half a second. You see
them with their times before anything is attached.

| Key             | Does                                      |
| --------------- | ----------------------------------------- |
| `h` `j` `k` `l` | Move                                      |
| `Space`         | Drop the frame, or keep it after all      |
| `i` or `Tab`    | Write a line of text to go with them      |
| `Enter`         | Attach the frames, then the text          |
| `Esc`           | Give up, also while the recording is read |

The assistant gets the frames in order and a sentence with the name of the recording, its length, the time
of each frame, and your text.

This takes `ffmpeg`: `brew install ffmpeg` on macOS, or the package manager of your system.

## Who gets what

| In front                                 | What happens                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| Claude Code, Codex, OpenCode             | The images are in the prompt, as if you had dropped the files there           |
| Another assistant                        | The path of each file is in the prompt                                        |
| A plain terminal                         | The path, escaped for the shell                                               |
| An assistant asking a question           | Nothing is attached, as a path would be taken for the answer. Answer it first |
| One started through `ssh` or a container | Nothing is attached: the file is not on that machine                          |
| One that has ended, or none at all       | Nothing is attached. What you took with `Leader+s` is among the captures      |

Pictures in a format assistants do not read, such as HEIC or TIFF, are attached as a PNG copy. Your
clipboard is not touched. aimux sends the files nowhere: the assistant reads them from your disk, and what
it then does with them is up to it.
