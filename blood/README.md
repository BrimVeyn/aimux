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
bun tools/check-plugins.ts ./aimux      # good and bad plugins on a daemon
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

## Plugins

A plugin is a directory of programs in any language, with an `aimux-plugin.json`. `commands`, `panes`,
`config`, `build` and `contributes.keymaps` are what they were; `hooks` run on the daemon's events and
`readouts` print text for the status bar or a panel. [plugins/README.md](plugins/README.md) has the
format, and `examples/plugins/turns` is one in shell.

`entries` and `services` are read and not run: `aimux plugin list` says so for each plugin. `plugin new`,
`search`, `doctor`, `reload`, `services` and `restart-service` are gone with the JavaScript kernel, and so
are the answers' `daemon`, `halves`, `state` and `error` members.

## Where the daemon differs on purpose

- It runs no JavaScript and does not replace itself while running: `pluginRpc` and `hotReexec` are gone from
  its capabilities. `eventStream` and `uiControl` say that `events follow`, `ui state`, `keymap resolve`
  and `action run` still work, on the same messages; `pluginPrograms`, that it runs hooks and readouts.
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

`vt` also implements the Kitty keyboard and graphics protocols, sixel and in-band resize. A pane does
not offer them, because the UI cannot deliver them yet: `replies.blood` keeps `vt` from saying yes.
