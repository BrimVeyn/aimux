# aimux in Blood

The native rewrite of aimux, in [Blood](https://github.com/anomalyco/blood), using its `vt` terminal
emulator in place of xterm.js. It moves one process at a time, each behind the wire protocol the
TypeScript side already speaks, so both can run together while the rest follows.

| Part             | State              |
| ---------------- | ------------------ |
| Terminal manager | Done, protocol v14 |
| Daemon           | Done, protocol v19 |
| CLI              | Done, see below    |
| UI               | TypeScript         |

## Use it

```sh
cd blood && blood build aimux.main -o aimux
AIMUX_TM_BIN="$PWD/aimux" AIMUX_PROFILE=dev bun run ../src/index.tsx
```

`AIMUX_TM_BIN` only decides what the daemon starts when no terminal manager is running. One that is
already up keeps its tabs and stays in charge.

## Check it

```sh
blood test && blood lint
bun tools/diff-xterm.ts ./aimux 1000    # the emulator against xterm.js, with random streams
bun tools/compare-managers.ts ./aimux   # one scenario against both terminal managers
bun tools/compare-daemons.ts ./aimux    # one scenario against both daemons
```

The parts the screens are drawn from are asked through a program of their own:

```sh
blood build aimux.probe.main -o /tmp/probe
bun tools/compare-usage.tsx ./aimux /tmp/probe  # usage figures, heatmap and quotas
bun tools/compare-diff.ts /tmp/probe        # patches, layouts, Markdown and git mode
bun tools/compare-settings.ts /tmp/probe    # the settings screen
```

The CLI and the git layer have theirs. Each builds a throwaway home and starts its own daemon:

```sh
bun tools/compare-git.ts ./aimux        # the same questions to both git layers
bun tools/compare-cli.ts ./aimux        # the same command lines through both, on the TypeScript daemon
bun tools/compare-cli.ts ./aimux blood workers    # one part of them, on this daemon
```

## Where the daemon differs on purpose

- It has no plugins and does not replace itself while running: `pluginRpc` and `hotReexec` are gone from
  its capabilities. `eventStream` and `uiControl` say that `events follow`, `ui state`, `keymap resolve`
  and `action run` still work, on the same messages.
- A change that is refused is not announced to followers first.
- A request it cannot read is answered under its own id when it has one.
- When the terminal manager dies, its tabs are reported as failed and the next attach starts another.
- Claude's hooks call the binary itself (`aimux aimux-agent-state`) instead of a shell script.

## Where it differs from xterm.js on purpose

`vt` follows xterm and Ghostty where xterm.js does not:

- `CSI S` keeps the lines it scrolls off in the history, and `CSI T` fills with the current background.
- A saved cursor is restored to its place on the screen, not to a line of the history.
- Erasing while a wrap is pending clears the last cell; a tab there does not keep the wrap pending.
- The line being typed reflows on a resize like any other.
- History is counted in bytes: a tab keeps at least 1000 lines, and often more.
- After part of a wrapped line is erased, the two may disagree on whether it is still one line.

`vt` also implements the Kitty keyboard protocol, sixel and in-band resize. A pane does not offer them,
because the UI cannot deliver them yet: `replies.blood` keeps `vt` from saying yes.

## Pictures in panes

What Claude Code 2.1.358 does, observed in a PTY with `tools/outer.blood` and transcripts opened by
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
- Without the hooks, the same pictures are read from the transcript when asked for. `tools/fake-claude.ts`
  plays Claude in the tests, both screens; the real one was not run against this.

`sh blood/tools/pictures.sh AIMUX OUTER` checks it in a simulated terminal.
