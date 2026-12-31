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

| Process          | Started as               | Owns                                                               | When it stops                               |
| ---------------- | ------------------------ | ------------------------------------------------------------------ | ------------------------------------------- |
| UI               | `aimux`                  | The screen, the keyboard, layouts, `aimux.json`                    | Tabs go on running                          |
| Daemon           | `aimux daemon`           | The list of tabs, projects and workspaces, assistant status, hooks | Tabs go on running; the next one finds them |
| Terminal manager | `aimux terminal-manager` | Every pseudo-terminal, its program and its screen                  | Every program ends                          |

The UI and the commands start the daemon when there is none, and the daemon the terminal manager. The
terminal manager does as little as possible, so that it rarely needs replacing: this is why
`aimux update` can restart the daemon without touching your tabs.

On macOS the UI has a small helper, `aimux shortcut-helper`, for the capture shortcut that works in every
application. Being registered takes Carbon and the main thread, so it is a process of its own: the UI loads
nothing and waits for nothing. It writes a line per press to its stdout, and ends when its stdin does, which is
when the UI is gone for whatever reason. macOS lets any number of programs register one combination, so a locked
file in `~/.local/state/aimux/` settles which aimux has it. What follows a press is what `aimux capture` starts.

The [live page](../guide/live-page.md) has a helper of the same kind, `aimux live-helper`. It has the browser and
does all that takes time with what they send, so that neither drawing nor a key ever waits for it:

- It is the UI's child and not the daemon's: a page is only drawn for whoever looks, its pictures would pass
  through one process more, and the daemon has one thread and outlives the UI, where a browser must not.
- It speaks DevTools (`src/cdp`, shared with the pictures of pages) over a pipe, so there is no port and no token, and
  a browser ends with its pipe even when everything else was killed.
- The browser sends a picture when something changed (`Page.startScreencast`) and none otherwise. While a page moves that
  is a JPEG, which it makes 60 times a second where a PNG takes it longer; 110 ms after the last change one PNG takes its
  place, so that what holds still is exact.
- The helper decodes it on a thread of its own and puts the pixels in shared memory, of which the terminal gets the name (`t=s`):
  a few hundred bytes a frame, and nothing left to decode. A terminal that cannot read that gets a file (`t=t`), and one that reads neither,
  as over ssh, the PNG itself. The UI asks it when the helper starts.
- The terminal says when it has read a picture. With two on their way the newest waits: a slow terminal gets fewer,
  never a queue.
- The wheel is turned once for each picture, 8 ms after the browser began the last one, which is what has every
  picture move by an even share. Rows from the terminal are spread over a few turns; what the fingers do is not eased.
- `aimux scroll-helper` says what they do, on macOS, while a page is on screen (`src/shortcut/scroll.blood`). It hears of
  every scroll there is, so `src/live/fingers.blood` takes them only once the terminal has sent rows over the page as
  well, or the pointer has not left it since. One window over another, a split, another application: the terminal says.
- A picture shows where the page was some 20 ms ago, and a screen may show 120 a second. `src/live/moved.blood` finds
  which part went how far between two pictures, and what floats over it; the browser says how far the page itself went.
  `src/live/scrolling.blood` then has that part slid by placing it again, 1.5 ms before each refresh of the screen: to
  where the fingers are, or on at its own pace for a page that eases the wheel itself. Nothing is redrawn for it.
- A whole picture of a tab is 17 MB, and a terminal that reads one misses a refresh. `src/live/sheet.blood` keeps what
  the terminal has of the page, compares, and sends only the rows that are new or different, the cards that float and
  what changed around them. The UI places these parts by one offset, in one synchronized update (mode 2026), or the
  terminal may show some moved and others not. There are never more than 28; past that, or when most of it changed, and
  always at rest, a whole picture takes their place.
- Parts can arrive when their page has just left the screen. They go by where the page was drawn last, and each frame
  removes those of every page that is not drawn, whatever took it away.
- `src/live/early.blood` holds back the pictures of a document that has painted nothing yet, and those of a window that
  just came back and is still too small. The UI keeps the last picture until another comes, from a new helper as well.
- The page is sent on to where the fingers will be once its picture is there, by their speed, so that the rows
  that come in are there in time. It never goes past the end of the page, nor back. Where a slide is ahead of the pictures
  all the same, the outermost row is drawn out.
- `extension/live.js` runs in a world of its own too, and says the shape of the pointer (`OSC 22`) and how far there is
  to scroll, each only when it changed.
- What a terminal answers may come in pieces. `Reader` in `src/input/keys.blood` never takes the start of a sequence for
  a key, and drops it when the rest does not come in two seconds. If the end comes after that, it is no text either.
- The pointer is in pixels (mode 1016) from the first page on, where the terminal says it can, and stays so: `in_cells`
  turns it into cells for the rest of aimux. Never switch a mouse mode off while aimux runs. Ghostty and others keep one
  value for the form of the reports, and one for which events they send: leaving one form (`?1016l`) does not bring back
  the one before (1006) but the oldest, three raw bytes, and leaving one event mode silences the mouse. The reader takes
  such reports for what they are, types nothing, and `mend_mouse` asks for the right form again.
- However the UI ends, a crash included, the terminal is told to silence the mouse and count it in cells again, to show
  its own pointer and to drop the pictures (`clean_up_after` in `ui/loop.blood`). The terminal package undoes the other
  modes.
- Each page has a window, minimized while nobody looks: of two pages in one window only the front one is drawn.
  Chrome is told (`--disable-backgrounding-occluded-windows`) not to stop one that lies under another: such a page still
  hears clicks and keys, but neither scrolls nor changes.
- `extension/pick.js` and `extension/source.js` do the pointing, the first in a JavaScript world apart from the page's.
- `tend_live` in `ui/live.blood` compares what is on screen with what the helper was told, and tells it the difference.

They talk over Unix sockets in the [runtime directory](../reference/runtime-paths.md), which belongs to
one profile and one user. Two profiles share nothing.

## The code

The code is under `src/`:

| Directory                           | What is in it                                                 |
| ----------------------------------- | ------------------------------------------------------------- |
| `main.blood`                        | The entry: which process or command to be. The version.       |
| `ui/`, `state/`, `input/`, `theme/` | The interface: drawing, what it knows, keys and mouse, colors |
| `git/`, `diff/`                     | Git and `gh`; patches, side-by-side rows, rendered Markdown   |
| `settings/`, `usage/`               | The settings screen; quotas and usage history                 |
| `daemon/`                           | The daemon                                                    |
| `status/`                           | Tells from a screen what an assistant is doing                |
| `hooks/`                            | Claude Code's hooks, naming tabs and branches                 |
| `picker/`                            | The browser extension's door, and what a page may say         |
| `ready/`                            | What each turn of an assistant changed                        |
| `cdp/`                              | The DevTools protocol, for whatever drives a browser          |
| `live/`                             | The live page's helper: browser, pictures, pointing, scrolling |
| `servers/`                          | The ports the tabs' programs listen on, and what they speak   |
| `shortcut/`                         | The capture shortcut of macOS: its notation, and the helper   |
| `tm/`                               | The terminal manager                                          |
| `ipc/`                              | The messages between UI and daemon, and starting a daemon     |
| `cli/`                              | Every command, completion, `doctor`, `update`                 |
| `config/`                           | `aimux.toml`, keys, and the actions there are                 |
| `catalog/`                          | The files aimux writes: projects, preferences, snippets       |
| `core/`                             | Paths, processes, files, JSON                                 |

Tests are in `*_tests.blood` beside what they test. `release/` holds what builds, installs and tries a
release, `extension/` the Chrome extension, and `assets/` the sounds and sprites it ships.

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
the terminal manager. Version 2.0 speaks those of 1.28 and 1.29, which is how a 2.0 daemon takes over the
tabs of their terminal manager; one of an earlier version has to be restarted, and the UI offers to.

A message that gains an optional member keeps the version. One that changes its meaning needs a new one,
and a terminal manager that is left behind then has to be restarted, which ends its tabs.

## Files

- `aimux.toml` is yours. aimux reads it at start and never writes it.
- `aimux.json`, `aimux-projects.json` and `aimux-snippets.json` are aimux's. They are
  replaced whole, through a temporary file, so that a crash leaves the old or the new one.

See [Config and state](../concepts/config-and-state.md).

## The terminal emulator

Panes are emulated by Blood's `vt`. Versions 1.x used xterm.js, and `vt` differs from it on a few points.
`vt` follows xterm and Ghostty where xterm.js does not:

- `CSI S` keeps the lines it scrolls off in the history, and `CSI T` fills with the current background.
- A saved cursor is restored to its place on the screen, not to a line of the history.
- Erasing while a wrap is pending clears the last cell; a tab there does not keep the wrap pending.
- The line being typed reflows on a resize like any other.
- History is counted in bytes: a tab keeps at least 1000 lines, and often more.
- After part of a wrapped line is erased, the two may disagree on whether it is still one line.

`vt` also implements the Kitty keyboard protocol, sixel and in-band resize. A pane does
not offer them, because the UI cannot deliver them yet: `replies.blood` keeps `vt` from saying yes.

## Pictures in panes

What Claude Code 2.1.358 does, observed in a PTY with `src/tools/outer.blood` and transcripts opened by
`claude --resume FILE`:

- It draws thumbnails of the images the user attached **and** of those its tools return: what `Read` reads, and
  what an MCP tool such as a browser screenshot answers. Only fullscreen (`tui: fullscreen`); in the classic
  screen there is none of either kind.
- It asks the terminal with a graphics query (`a=q`) and `CSI > q`. A terminal qualifies when it answers `OK` to the
  first and calls itself `ghostty …` or `kitty…` to the second. `TERM` and `TERM_PROGRAM` do not matter.
- `CLAUDE_CODE_FORCE_TERMINAL_IMAGES=1` stands in for both answers, even inside tmux.
  `CLAUDE_CODE_IMAGE_THUMBNAILS=0` turns thumbnails off, and so does `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC`.
- It sends a PNG already scaled down to the cells it takes (`a=T,U=1,q=2,f=100,p=1`), drawn by Unicode placeholders,
  so a thumbnail is no source for a full-size view: that is in the transcript (`~/.claude/projects`).

### How aimux draws them

- The UI asks its terminal, once at start, whether it draws Kitty graphics, and tells the daemon
  (`setPictures`), which tells the terminal manager. Until then, and with `panes.pictures = false`,
  programs get no answer to their question. Inside tmux and the like it is not asked.
- The terminal manager keeps the pictures: 32 MiB a tab (and as much of one still arriving), 192 MiB in
  all, oldest dropped first. Its screens list them under names never used twice; the UI fetches each once,
  in parts (`getPicture`). Older UIs and managers ignore all this and show blanks.
- Files are read only when absolute, regular and not reached by a link in a temporary directory, or a PNG
  elsewhere. Only files in a temporary directory named `tty-graphics-protocol` are deleted. Shared memory
  is refused.
- Pictures drawn by placeholders are drawn so again. Others are placed in the pieces nothing covers.
- Sixel works too, as `vt` turns it into the same pictures. iTerm2's images do not, and of an animation
  only the first frame shows.
- For the UI, in `ui/pictures.blood`: `picture_at(u, x, y)`, and `hold_picture`, `pin_picture`,
  `unpin_pictures`, `release_picture`. A pin counts lines as `Screen.viewport_y` does, which stops growing
  once the scrollback is full: pin again when the screen changes.

### The pictures of an assistant's tools

- Classic screen: the `PostToolUse` hook keeps the picture (`captures/agent.blood`) and asks the daemon
  whether there is room for it (`has_room`). If so it answers with a `systemMessage` of 8 lines a picture.
  Each line carries a tag of 9 braille characters: which picture, which line of it, a checksum.
  `ui/inline.blood` finds the tags on the screen at every frame, blanks them and pins the picture there, so
  nothing has to be remembered when Claude scrolls, redraws or resumes.
- Fullscreen: no lines are asked for. A click on Claude's thumbnail looks for its original (`original_of`):
  both are averaged over the same grid, and where two originals differ the thumbnail has to side with one.
  When it does not, the thumbnail itself is opened.
- Without the hooks, the same pictures are read from the transcript when asked for.

`sh release/pictures.sh AIMUX OUTER` checks it in a simulated terminal.

`sh release/shortcut.sh AIMUX OUTER` checks captures from outside, and that no helper outlives its UI.

## Speed

`python3 release/bench.py BEFORE AFTER` times two builds by turns in a throwaway home: the start, a key, a change of
project, git's views, the command line. It fails when the second is slower. What keeps them short:

- Starting git costs more than most of its answers. `list_worktrees` reads the repository's files and asks git only
  about what is unusual (a bare or submodule repository, reftable, `GIT_DIR`…).
- `look`, `ask` and `begin` are for questions. On macOS they call the git Xcode selected rather than
  `/usr/bin/git`, which looks for it each time. What changes something or runs a hook goes through `run` or `must`.
- The first output after a key is sent and drawn at once, when it is small; the rest is gathered for 8 ms.
- The list of changed files comes first and their lines are counted after it. Each file has a stamp (what git says of
  it, its time, its size): asked again with the last answer in `known`, a state counts only the files whose stamp moved.
- Nothing about git is unbounded: `MAX_OPEN` files of a folder it does not track, `MAX_TEXT_BYTES` a file,
  `MAX_SHOWN` of a diff, a minute a question. Questions take no lock, so they are never in the way of a commit.
- A picture is made in a worker, as large as the room it is shown in (`draw_bytes`), and again when the room grows. Of a
  photo only the eighths needed are decoded; three pictures at most are made at a time, and one scrolled past is not
  made. A diff carries where its images are (`git.Side`), and never what is in them.
- The terminal gets pictures in parts of 128 KB between two looks at the keyboard (`Media.next_part`). Nothing else about
  pictures may come between the parts of one, so `Media.changes` waits, and pictures of panes send the rest first.
- What was drawn is known by its contents (the object in git, or the file's inode and times) and stays in the terminal up
  to `MOST_THERE`, so coming back to a file costs nothing.
- Pages of a PDF come from `pdftoppm` through a pipe, at the size shown; the pages around the one shown are made ahead.
  Two versions are compared in runs of pages, side by side.
- `src/formats` reads small kinds of pictures itself, as starting a program takes longer than reading them. The rest go
  through `sips`, `ffmpeg` or ImageMagick, with a time limit, and `ffmpeg` may open neither the network nor other files.
- `src/readers` tells documents, archives, databases and fonts as text or as an SVG. It has no effects: bytes in, text out.
- A video that git holds is written to a file first, by git itself; `ffmpeg` goes back and forth in it. The moments and
  the images next to the one shown are made ahead.
- An SVG is drawn by `aimux svg-task` in a process of its own: nothing else can stop one made to take for ever.
- What was read of the last 8 workspaces (changed files, diffs, log) is shown at once on coming back, and read again.
