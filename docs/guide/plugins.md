---
title: Plugins
description: Installing, configuring and switching off aimux plugins.
---

# Plugins

A plugin is a directory of programs, in any language, with a file that says when aimux runs them:

- a command, from the shell or a key
- a program in a pane of its own, such as lazygit
- a program that runs when something happens, such as an agent finishing its turn
- a line of text in the status bar, or a panel, kept up to date

To write one, read [Writing a plugin](../developer/plugins.md).

## Adding one

```bash
aimux plugin install <owner/repo>       # from GitHub, into your profile
aimux plugin link ~/code/my-plugin      # a directory you are working on
aimux plugin list
```

`install` clones the repository into `~/.config/aimux/<profile>/plugins/<id>` and runs the build steps
its manifest declares. It shows them first and asks; `--yes` answers for you, and `--dry-run` stops
there. `link` copies nothing: the directory stays yours.

**A plugin runs with your permissions, like any program you install.** There is no sandbox. Read what
you add.

Remove one with `aimux plugin uninstall <id>` or `aimux plugin unlink <id>`. Its settings stay, so
that adding it again does not mean setting it up again.

`aimux plugin update` fetches the installed plugins again and replaces those that have a newer version.

Many are on GitHub under the topic
[`aimux-plugin`](https://github.com/topics/aimux-plugin). Those written for 1.x may be JavaScript that
aimux 2 does not run; `aimux plugin list` says so for each.

## Turning one off

```bash
aimux plugin disable <id>
aimux plugin enable <id>
```

Or flip its switch on the settings screen, under **Plugins**. A plugin that is off keeps its settings.

## Settings

A plugin's manifest names its settings, and they show in its drawer on the settings screen. From a
shell:

```bash
aimux plugin config <id>              # every setting, and where its value comes from
aimux plugin set <id> <key> <value>
aimux plugin unset <id> <key>         # back to what is underneath
```

You can also write them in `aimux.toml`:

```toml
[[plugins]]
id = "acme.pulse"
enabled = true
config = { file = "turns.log" }
keymaps = { last = "<leader>p" }
```

The last of these to give a value wins: the manifest's default, the settings screen or the CLI,
`aimux.toml`. When `aimux.toml` wins over what you just set, the answer says so in `shadowedBy`.

### Secrets

A setting the manifest marks `secret` is never shown, only `<secret>`. To set one without leaving it
in your shell's history:

```bash
aimux plugin set acme.pulse token --value-stdin < ~/.token
```

It is still stored as plain text in your profile.

## Keys

A plugin may propose keys. A key you have bound yourself is never taken.

```bash
aimux plugin keymaps <id>                        # its keys, and where each comes from
aimux plugin bind <id> <binding-id> '<leader>o'
aimux plugin unbind <id> <binding-id>
aimux plugin bind <id> <binding-id> --reset      # back to the plugin's own
```

In `aimux.toml`, `keymaps` in its `[[plugins]]` entry does the same, with `false` to unbind.

## Commands

```bash
aimux plugin commands                       # what every plugin offers
aimux plugin exec <plugin-id> <command-id>  # run one; its exit code is the answer's
```

## When something is wrong

```bash
aimux plugin show <id>             # settings, paths, problems and the last log lines
aimux plugin log <id> --level error
```

The log has what the plugin's programs wrote to stderr and why one failed.
