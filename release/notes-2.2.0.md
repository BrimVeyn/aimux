The site you work on lives in aimux now, beside the assistant that changes it, and its dev servers start with one click.

## Live page

- **Beside the assistant** (`Leader+W`) or **in a tab** (`Ctrl+N`, then Browser): choose a server that runs, or type an
  address. The page changes as the assistant saves files.
- **Use it** as in a browser: clicks, keys, the shape of the pointer, and on macOS a scroll that goes with your fingers.
- **Point at an element** (`Leader+e`), type a remark, and it is in the assistant's prompt with a picture, the component
  and the file. Nothing is sent until you send it.

It takes Chrome, about 1 GB of memory while a page is open, and a terminal that draws pictures (Ghostty, Kitty or
WezTerm, not inside tmux). The precise scroll needs a terminal that is already on under Input Monitoring in the macOS
settings; aimux never asks for it, and smooths the terminal's own scroll otherwise.
[Guide](https://github.com/BrimVeyn/aimux/blob/main/docs/guide/live-page.md)

## Run

The Setup widget has two tabs, **Setup** and **Run**. One click, or `Leader+r`, starts the dev servers of a workspace from
a `run.sh` of the project, and one click stops all that it started. Each workspace has a port of its own in
`$AIMUX_PORT`, so several branches can run at once. The light and the sounds of the button can be turned off in the settings.
[Guide](https://github.com/BrimVeyn/aimux/blob/main/docs/guide/workspaces.md#run-script)

## Fixed

- A path with spaces is a link, also without quotes around it or folded over several rows.
- An answer of the terminal that came in pieces could be read as keys.
- A picture or an element is no longer pasted over a question that an assistant asks near the top of the screen.
- The servers of a closed tab leave the projects list at once.

## Good to know

- On Linux, the live page and the Run tab have been built and tested by script, not used by hand.
- Signing in with a passkey or in a window of its own may not work in the live page.
- An older aimux drops browser tabs when it saves a project.

## Update

```bash
aimux update
aimux restart-daemon
```

Your tabs stay. Close and open the interface afterwards, so that it is 2.2.0 too. For Stop in the Run tab to end
everything at once, `aimux restart-terminal-manager` is needed as well, which ends every program in every tab: keep that
for a quiet moment.
