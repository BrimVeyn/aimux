---
title: Ready to test
description: What an assistant's last turn changed, the servers to try it on, and an answer to the assistant.
---

# Ready to test

When an assistant finishes a turn that changed files, its tab gets a mark with their number, `±3`.
Nothing opens by itself. Click the mark, or press `t` in navigation mode or `Leader+t` from the
terminal, for the card of that turn:

![The card of a turn: two changed files, a server, and a field for the answer](https://raw.githubusercontent.com/BrimVeyn/aimux/main/docs/images/ready-to-test.png)

- the files that changed during the turn, with the lines added and removed
- the images that appeared meanwhile, such as the screenshots of a test run, also those git ignores;
  a click opens one
- the [servers](servers.md) of the workspace; a click opens one

| Key           | What it does                                                             |
| ------------- | ------------------------------------------------------------------------ |
| `Enter`       | put what you typed in the assistant's prompt, without sending it         |
| `Shift+Enter` | a new line                                                               |
| `Ctrl+D`      | open the diff of the workspace                                           |
| `Ctrl+O`      | open the server, or choose one                                           |
| `Ctrl+A`      | approve: the mark goes                                                   |
| `Esc`         | close the card and keep the mark                                         |

A turn that changed nothing leaves no mark, and leaves that of an earlier turn alone. The next turn
that changes files replaces the card, so it always speaks of one turn; the diff has everything since
your last commit. The keys are in the `modal.turn-review` mode; see [Keymaps](keymaps.md).

## Whose changes they are

aimux compares the files as they were when the turn began and when it ended. So what you change
yourself during a turn is on the card too: it says what changed *during* the turn.

When several assistants work in the same workspace at once:

- With the [Claude Code hooks](claude-integration.md), Claude says which files it edits. Those are
  on its card, and never on another tab's.
- What nobody claimed, such as a file written by a command, is on the card of each with a `?`.
- Without hooks everything is marked `?`. One workspace per assistant avoids the question.

## Limits

- The workspace has to be in a git repository, and files that git ignores are not listed.
- A turn whose files take more than 30 seconds to compare gets no card.
- Images are looked for six folders deep, leaving out `node_modules` and the like. Those an assistant
  puts outside the workspace are not found.
- Cards are forgotten when the aimux daemon stops.

The comparison uses an index and objects of its own in the
[runtime directory](../reference/runtime-paths.md): your repository, its index and its hooks are not
touched.

## Turning it off

In `aimux.toml`, or with **Ready to test** on the settings screen:

```toml
[ready_to_test]
enabled = false
```
