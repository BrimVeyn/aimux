---
title: Links
description: Open the web addresses and files a program prints, with the mouse or the keyboard.
---

# Links

Click a web address or a file in a pane and it opens. The link under the pointer is underlined when
a click would open it.

## What is a link

- Web and mail addresses (`http`, `https`, `mailto`), also when they are folded over several lines.
- What a program marks as a link itself, as Claude Code does for the files it names.
- Paths that exist: absolute, from `~`, or relative. Relative ones are looked for where the tab's
  program is working, then in the workspace, then at the root of the repository. A line may follow:
  `src/app.ts:12:5`, `src/app.ts(12,5)`, `notes.md#L12`.
- Paths with spaces, when they start with `/` or `~/`, stand between quotes or backticks, are shown in a
  colour of their own, or are in a Markdown link. They may be folded over several lines.

## With the mouse

| Click              | Does                                                      |
| ------------------ | --------------------------------------------------------- |
| Click              | Opens the link                                            |
| Ctrl+click         | Opens it at once, whichever program has the mouse         |
| Alt+click          | Goes to the program, when it has the mouse                |
| Right click        | Offers to open the link, show it in the Finder or copy it |
| Drag, double click | Selects, as anywhere else                                 |

Some programs take the mouse. In an assistant's tab a click on a link still opens it. In a terminal
tab, programs such as `vim` or `lazygit` keep the clicks on plain paths, and Ctrl+click opens those.
Terminals do not tell programs about the Cmd key, so Cmd+click is the same as a click.

A plain click waits a moment, in case a second one follows.

## With the keyboard

`f` in navigation mode, or `Leader+f` from the terminal, puts a label on every link in the active
pane. Type the label to open the link. The action is `follow-link`; see [Keymaps](keymaps.md) to
give it other keys.

## What opens where

- Documents (PDF, images, office files, sound, video, HTML): their usual app.
- Source code and other text: the editor set in `external_editor`, at the line. Without one, the
  Mac's default text editor.
- Folders: the Finder.
- Anything that may run code is shown in the Finder and not opened: apps, scripts and other
  executables, installers, disk images, `.terminal` and `.webloc` files, archives, and every file
  aimux does not know.

A program can print any link it likes, so other kinds of address, and files on another machine, are
refused.
