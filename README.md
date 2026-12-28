# aimux

A terminal multiplexer for AI CLIs. Claude, Codex, OpenCode, Grok, Kimi, Antigravity and plain shells run side
by side, each task on a git worktree of its own, with review, commit and screenshots in the same window.

![MIT License](https://img.shields.io/badge/license-MIT-blue)

![aimux demo](assets/demo.gif)

## Why aimux

**Several agents, without collisions**

- Projects hold [workspaces](docs/guide/workspaces.md), one git worktree per task, and workspaces hold tabs.
  `Ctrl+P` asks what to work on, makes the worktree, names the branch and starts the assistant on it.
- Every workspace shows whether its assistant is working, waiting for an answer, or done, with a sound for the
  last two.
- Tabs go on running when you close aimux, and are there when you open it again.

**Review where the work happens**

- [Git mode](docs/guide/git-mode.md) (`Ctrl+D`): highlighted diffs, split or stacked, reviewed marks, stage,
  commit, push. Changed Markdown, images and PDFs show as what they render to.
- The [git log](docs/guide/git-mode.md#git-log) (`Ctrl+W o`), and the branch's pull request with its checks (`g`).
- A tab whose last turn changed files gets a [ready-to-test card](docs/guide/ready-to-test.md) (`t`): the files,
  the new images, the server to try it on, and your answer.

**Show the agent what you see**

- [Capture an area](docs/guide/sharing-images.md) from any application with `Control+Option+S` on macOS. The
  picture waits in the assistant's prompt while you stay where you are.
- A gallery of captures (`Ctrl+W g`), and recordings turned into the frames that matter.
- Comment on a picture: click where something is wrong, type, and the assistant gets the picture with numbered
  marks and your remarks.

  <img src="docs/images/marked-picture.png" alt="A page with a numbered frame and a numbered mark on it" width="560">

- The pictures Claude's own tools return, inline in the conversation.
- A [simulator or an Android device](docs/guide/sharing-images.md#simulators-and-android) (`Ctrl+W d`), or a
  [web page at three sizes](docs/guide/sharing-images.md#a-web-page-at-three-sizes) (`Ctrl+W p`).
- [Point at an element](docs/guide/web-picker.md) in Chrome, and the assistant gets its picture, selector and
  source file.

**And around it**

- The [dev servers](docs/guide/servers.md) your tabs run, listed under their workspace, one click from the browser.
- [Clickable links](docs/guide/links.md): addresses, and files at their line.
- Split panes, [snippets](docs/guide/snippets.md), 34 [themes](docs/guide/themes.md), and every
  [key](docs/guide/keymaps.md) yours to change.
- [`aimux worker`](docs/reference/cli.md#worker-commands), for an agent that directs others: JSON answers and exit
  codes made for scripts.

## Install

```bash
curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
```

It installs one native program under `~/.local`, without root, and checks what it downloads. `aimux doctor`
says what is missing on your machine, and `aimux update` installs later versions.

Coming from 1.x? Read [Migrating to 2.0](docs/guide/migrating-to-2.md) first.

### Requirements

- macOS 15 or newer on Apple silicon, or Linux on x64 or arm64 with glibc 2.34 or newer
- `git`, and at least one assistant on your `PATH`
- for pictures in the terminal: [Ghostty](https://ghostty.org) or [Kitty](https://sw.kovidgoyal.net/kitty/), and no
  tmux around aimux
- a [Nerd Font](https://www.nerdfonts.com), for the icons

Optional: `gh` for pull requests, `ffmpeg` for recordings, Xcode for iOS simulators, `adb` for Android, Chrome for
web pages and the element picker, `poppler` for PDFs, `ffmpeg` for videos and sounds.

## Quick start

```bash
aimux
```

1. **Create new project**, then type part of the name of a repository.
2. `Ctrl+N` starts an assistant in it. `Ctrl+Z` leaves the terminal, `i` goes back in.
3. `Ctrl+P` starts a second task beside it, in a workspace of its own.
4. `Ctrl+D` reviews what they changed.

| Key                       | Does                                             |
| ------------------------- | ------------------------------------------------ |
| `?`                       | Help, with the keys as you set them              |
| `h` `l` / `j` `k`         | Tabs / workspaces                                |
| `S`                       | Jump to any project, workspace or tab            |
| `Ctrl+G`                  | Projects                                         |
| `Ctrl+W s`                | Capture an area of the screen for the assistant  |
| `Ctrl+W \|` / `Ctrl+W -`  | Split, from inside a terminal                    |
| `Ctrl+W ,`                | Settings                                         |
| `Ctrl+W u`                | What you used: tokens, quotas, days              |

`Ctrl+W` is the leader. No configuration is needed; what the settings screen does not cover goes in
`~/.config/aimux/default/aimux.toml`, described in the [config reference](docs/reference/config-reference.md).

## Documentation

- [Getting started](docs/getting-started.md), and the [index of all pages](docs/index.md)
- Guides: [projects](docs/guide/projects.md), [workspaces](docs/guide/workspaces.md),
  [git mode](docs/guide/git-mode.md), [sharing images](docs/guide/sharing-images.md),
  [settings](docs/guide/settings.md), [keymaps](docs/guide/keymaps.md)
- Reference: [commands](docs/reference/cli.md), [configuration](docs/reference/config-reference.md),
  [paths](docs/reference/runtime-paths.md)
- [Architecture](docs/developer/architecture.md)

## Development

aimux is written in [Blood](https://blood.dev). `release/toolchain.sh` installs the version it is built with into
`~/.blood`, and checks it.

```bash
git clone https://github.com/BrimVeyn/aimux && cd aimux
sh release/toolchain.sh
export PATH="$HOME/.blood/bin:$PATH"

blood pkg fetch
blood check && blood lint && blood test
blood build aimux.main -o aimux
sh release/smoke.sh ./aimux
```

`release/smoke.sh` tries the build in a throwaway home. `release/try.sh` builds and runs this checkout in a profile
of its own, beside the aimux you use.

## References

- [Pierre — diffs.com](https://diffs.com) inspired the diff review: split and stacked layouts, folded context,
  and starting on the first change.
- [herdr](https://github.com/ogulcancelik/herdr) by ogulcancelik: the rules that tell what an assistant is doing are
  adapted from its `detect.rs`.

## License

MIT © BrimVeyn
