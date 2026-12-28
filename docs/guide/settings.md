---
title: Settings
description: The in-app settings screen — how to open it, how to move around it, and which file each setting ends up in.
---

# Settings

`<Leader>,` opens the settings screen — or the `⚙ Settings` button at the bottom
of the Projects list. It replaces the whole centre of the window, the way git mode
does: the tab bar and the status bar stay where they are, and `Esc` (or the
`Close` button) puts you back where you were.

![The settings screen, on Appearance](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/settings.png)

Nothing here needs `aimux.toml`. That file wins over this screen at every start,
and is the only way to set a few things (see [What is not
here](#what-is-not-here)).

## Moving around

The section rail stays on the left while the settings form one continuous list.

| Key               | Does                                                                           |
| ----------------- | ------------------------------------------------------------------------------ |
| `/`               | Search every setting, whatever section it is in                                |
| `h` / `←` / `-`   | Decrease or choose the previous value                                          |
| `l` / `→` / `+`   | Increase or choose the next value                                              |
| `j` / `k`         | Move down / up, in whichever column has the cursor                             |
| `Space` / `Enter` | Change it: flip a checkbox, take the next option, ask for a number or a string |
| `{` / `}`         | Jump to the previous / next section                                            |
| `r`               | Put the setting back to its default                                            |
| `Esc`             | Close the screen                                                               |
| `?`               | The keybindings for this screen                                                |

Each setting is one line: its label, and its value right beside it. What the
selected setting does, and what it can be set to, is shown in a fixed-height box
at the foot of the screen — fixed so the list never moves under the cursor.

All of it works with the mouse. Clicking a section selects it; clicking a setting
selects **and** changes it, because a checkbox you have to select first and click
again is not a checkbox.

On a number, `-` and `+` step by one increment and stop at the ends;
`Space`/`Enter` asks for the number instead, because stepping to the far end of a
wide range takes dozens of presses. A number outside the range is clamped rather
than refused, and says so.

## Searching, and going back

`/` opens a list of every setting, filtered as you type — by label, by what it
does, by the section it is in, or by the key it has in `aimux.json`. `Enter` takes
the screen to it, and so does clicking one.

`r` puts a setting back to what it would be if this screen had never touched it:
its value in your config file if that file declares one, else the built-in
default. A setting you have changed says which value that is, so `r` is not a key
you press to find out what it does. The mark to the left of a label says where its value comes from — `~`
means "you set this here, `r` undoes it", `*` means "your config file owns this".
Settings that are a view over something else (bar widths, the theme, the launch
commands) have neither mark and nothing to reset: their value lives with the thing
that owns it.

A toggle reads `● on` or `○ off`, and a choice reads `‹ value ›`.

The settings themselves are held to a share of the window rather than stretched
across it, so a value stays next to the label it belongs to instead of drifting to
the far edge of a wide terminal.

## Where a setting ends up

Two files, and which one gets written depends on the setting:

- Most of them are written to the `settings` block of `aimux.json`, keyed by the
  row's id. Only the settings you have actually touched appear there.
- Some are a view over a value the app already owns and persists elsewhere — bar
  widths, the theme mode, the launch command per assistant. Changing one of those
  from this screen is exactly the same as changing it with its keybinding.

## Captures

**Capture shortcut** (`captures.shortcut`) captures from any application on macOS. It is `Control+Option+S`;
empty turns it off.
**Offer new captures** (`captures.offer`) says when a screenshot or a recording was saved, and is on.
**Captures folder** (`captures.folder`) is where to look for them; empty, it is where the system saves them.
**Pictures in the conversation** (`captures.conversation`) shows what Claude's tools answered between the lines
of its classic screen, and is on; it takes the Claude Code hooks.
**Page sizes** (`page_captures.sizes`) and **Browser for pages** (`page_captures.browser`) are for
[web pages at three sizes](sharing-images.md#a-web-page-at-three-sizes) and the [live page](live-page.md), and
**Browser of the live page** (`live_page.engine`) for the latter.
See [Sharing images](sharing-images.md).

## New workspaces

**Git** has two settings that have no key in `aimux.toml`. **Seed new workspaces with** lists the untracked files
copied into each new [workspace](workspaces.md): `.env`, unless you say otherwise. **Refresh the base branch**
fetches the base before a workspace forks from it, and is on. Under **Workspaces**, each project can have a base
branch of its own.

## Setup scripts

The **Setup** section has one row per project, over that project's setup script
(`~/.config/aimux/<profile>/projects/<id>/setup.sh`, the script that runs once in
each new workspace — see [`workspaces.md`](workspaces.md#setup-script)).

Most setup is one command, so most rows are a text field: type
`bun install && cp .env.example .env` and the script is written for you, with the
shebang and `set -euo pipefail` on top and the executable bit set.

A script whose work runs to more than one line is shown but not editable — it
reads `3 lines ›`, and activating it opens your editor. A one-line field cannot
hold a real script, and offering to edit one would mean truncating it the moment
you confirm.

The row re-reads the file as you move around the screen, so a script you changed
in your editor shows its new state when you come back to it.

## Run

The **Run** section has two switches for the button that starts and stops the dev
servers, **Animate the button** and **Sound of the button**, both on. Below them is
one row per project, over its [run script](workspaces.md#run-script), which works
as those of the setup do.

## Notification sound

The **Notifications** section has one **Sound**, played when an assistant asks
you something and when one finishes a turn — never for the tab you are looking
at. `off` is one of its values, so that row is also the off switch. **Volume**
is a percentage of the file's own level, defaulting well under full because
this plays a foot from your ears; `aplay` ignores it and uses the system volume. **Test sound** plays the current selection at the current
volume, which is how you find out this machine has no audio player before a
notification you cared about goes silent.

Beside the three shipped sounds, the row lists every audio file in
`~/.config/aimux/<profile>/sounds/` by its filename — drop yours in there and it
is offered at the next launch. See
[`runtime-paths.md`](../reference/runtime-paths.md#files-under-the-active-profile-directory).

## When `aimux.toml` also sets it

`aimux.toml` is read at every launch, and it wins.

So a setting your config file declares shows a `*`, and says "set in
aimux.toml — comes back on restart" under its label. You can still change it
here and the change takes effect immediately; the next launch reads your config
file again and puts its value back. If you want the change to last, change it in
the file.

This is what the `initial*` field names in the config have always described:
a startup value, reapplied on each launch.

If a save fails — a read-only config directory, a full disk — you get a toast
saying so, rather than a key that silently does nothing.

**One exception:** the theme id. `Ctrl+T` picks a theme several times in a
session, and having it revert on every restart would be absurd, so the last theme
you picked wins over `theme.initial_id`. Every other setting follows the rule
above.

## Experimental

The **Experimental** section holds the config's `theme.beta` flags. They are
unfinished: they can change behaviour or go away in any release, which is why they
are grouped under that label rather than filed by what they touch.

### Activity sprites

With the toggle on, the sidebar draws a small animation per agent state instead
of the spinner and the dots. It needs a terminal that speaks the Kitty graphics
protocol — Kitty, Ghostty — and is off under tmux, which owns the grid
and does not understand the placeholder cells the sprites are drawn into.
Anywhere it cannot draw, the spinner and the dots come back.

aimux ships a set. To use your own, drop them into the **Sprite folder** the row
below the toggle names (`<config dir>/sprites`). One entry per state, and the name
says everything — there is no manifest:

| Entry          | Means                                                                |
| -------------- | -------------------------------------------------------------------- |
| `working.gif`  | shown while the agent works; the GIF brings its own frames and delay |
| `idle@1000/`   | a folder of `0.png`, `1.png`, … — one file per frame, 1000ms each    |
| `waiting@170/` | shown when the agent is waiting on you                               |
| `done@170/`    | finished and unread                                                  |

The states are `idle`, `working`, `waiting` and `done`. A GIF is the easy way and
needs ImageMagick on your `PATH`; the folder form needs nothing, and is how the
shipped sprites are stored. An entry you drop replaces the one aimux ships for
that state; anything else in the folder is ignored. It is all read once at
startup, so a sprite added while aimux runs appears at the next launch.

Every frame is uploaded to the terminal as its own image. A sheet is deliberately
not cut at display time: the protocol has a source rectangle for exactly that,
but not every terminal honours it on these placements, and one that ignores it
draws the whole sheet into the two cells instead of the frame asked for.

Keep frames roughly square, and at their native resolution. The terminal fits an
image to its slot keeping the aspect ratio, so a frame much wider or taller than
square is drawn small with empty space around it rather than filling the slot.
Do not upscale pixel art with a smoothing filter before dropping it in — that
blur is baked into the file, and nothing downstream can undo it. If you need to
resize, use nearest-neighbour (`magick in.png -filter point -resize 200% out.png`).

## Applies on restart

A few rows say so, because the thing that reads them is set up before this screen
exists:

- **Auto-rename** — its config goes to the session backend at bootstrap.
- **Claude Code hooks** — a one-way write into `~/.claude/settings.json` at
  startup, with no uninstall.
- **Experimental syntax highlight** — read when aimux starts. A Claude tab that is
  already open keeps its own colors until it is restarted too.

Everything else takes effect as you change it.

## What is not here

Settings whose value is a list or a table have no row, and stay in
[`aimux.toml`](../reference/config-reference.md):

- `keymaps`
- `external_editor.args` and `external_editor.terminal` — lists of words
- `status_bar.ai_usage.tools` — a list
- `auto_rename.models`

Snippets and themes each have a picker that does the job better than a list of rows
would — filtering as you type, previewing as you move. The screen opens those
rather than reproducing them, and they come back to it when they close.
