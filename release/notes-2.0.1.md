Fixes for 2.0.0.

- Claude Code opens a port for editors, and aimux took it for a dev server. The ports of assistants no longer show.
- A worktree made or removed outside aimux, by you or by an agent, shows or leaves within a second or two. It took a
  restart. One that still has tabs stays.
- Assistants at work in other projects show as such as soon as aimux opens, not once you open their project.
- `aimux tab list` knows the tabs after `aimux restart-daemon`, with no interface open.
- Commands about a tab, such as `aimux tab snapshot`, find it whichever project it is in.
- The `+` and `-` of the workspace on screen follow a commit at once.

## Update

```bash
aimux update
aimux restart-daemon
```

Your tabs stay. While the terminal manager is still the one 2.0.0 started, `aimux tab list` may miss tabs that have
printed nothing since the daemon restarted, until you open their project; `aimux restart-terminal-manager` ends that,
and every program in every tab with it.
