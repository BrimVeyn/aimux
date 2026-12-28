---
title: Config Reference
description: Every key of aimux.toml, its type, its default and what it does.
---

# Config Reference

aimux reads one file you write by hand:

```text
~/.config/aimux/<profile>/aimux.toml
```

It is [TOML](https://toml.io). Every key is optional, and so is the file. It is read when aimux
starts; after a change, start aimux again (and run `aimux restart-daemon` for `auto_rename`).

`aimux doctor` checks the file. It names the line of a wrong value, a misspelt key or an unknown
action, and suggests the nearest one that exists. What is wrong keeps its default; the rest of the
file still counts. Only a file that is not valid TOML is ignored as a whole.

Most keys also have a row in the [settings screen](../guide/settings.md), which writes to
`aimux.json`. When both give a value, `aimux.toml` wins at every start. The one exception is the
theme: what you last picked in the app wins over `theme.initial_id` and `theme.initial_mode`.

## A whole file

```toml
snippet_trigger_char = ";"

[theme]
initial_id = "tokyonight"
initial_mode = "dark"

[project_bar]
initial_visible = true

[git_pane]
initial_file_list_mode = "tree"
initial_diff_mode_ratio = 0.3
icons.enabled = false

[status_bar]
separator = "round"

[status_bar.ai_usage]
enabled = true
tools = ["claude"]

[auto_commit]
enabled = true

[auto_rename]
branch_instructions = "Start with the ticket id: ABC-123/short-subject"

[external_editor]
command = "zed"

[keymaps]
leader = "<C-a>"

[keymaps.navigation]
"<C-g>" = "project-picker"
"<leader>n" = { action = "new-tab", desc = "New tab" }
"dd" = false

[[snippets]]
name = "Branch"
trigger = "br"
text = "I'm on the {{branch}} branch."
```

## `theme`

| Key                                        | Type                  | Default |                                                                                                 |
| ------------------------------------------ | --------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `theme.initial_id`                         | string                | `aimux` | The theme to start with until you pick one in the app. See [Themes](../guide/themes.md).        |
| `theme.initial_mode`                       | `"dark"` or `"light"` | none    | Start on the dark or the light side of the theme, until you switch in the app.                  |
| `theme.beta.experimental_syntax_highlight` | boolean               | `false` | Color Claude's code blocks with the aimux theme. See [Themes](../guide/themes.md).              |
| `theme.beta.experimental_activity_sprites` | boolean               | `false` | Draw agent activity as small animations. See [Settings](../guide/settings.md#activity-sprites). |

## `project_bar`

| Key                           | Type    | Default             |                                        |
| ----------------------------- | ------- | ------------------- | -------------------------------------- |
| `project_bar.initial_visible` | boolean | as you last left it | Show or hide the bar with the tabs at start. |

## `git_pane`

| Key                                | Type                 | Default             |                                                                                   |
| ---------------------------------- | -------------------- | ------------------- | --------------------------------------------------------------------------------- |
| `git_pane.initial_file_list_mode`  | `"tree"` or `"flat"` | as you last left it | How the file list is laid out at start.                                           |
| `git_pane.initial_tree_compaction` | boolean              | as you last left it | Join folders that hold a single folder.                                           |
| `git_pane.initial_diff_mode_ratio` | 0.05 to 0.95         | as you last left it | Share of the width the file list takes in git mode.                               |
| `git_pane.path.enabled`            | boolean              | `true`              | Show the folder of each file, not only its name.                                  |
| `git_pane.diff_count.enabled`      | boolean              | `true`              | Show the lines added and removed beside each file.                                |
| `git_pane.icons.enabled`           | boolean              | `true`              | Nerd Font icons for files and folders. Turn off when your font lacks them.        |
| `git_pane.prefetch_radius`         | 0 to 50              | `5`                 | How many diffs to load ahead on either side of the selected file. `0` loads none. |
| `git_pane.log_count`               | 1 to 5000            | `200`               | How many commits the [git log](../guide/git-mode.md#git-log) reads.               |
| `git_pane.log_merges`              | boolean              | `true`              | Whether merge commits are among them.                                             |
| `git_pane.log_lines`               | 1 to 10000           | `500`               | The lines the log keeps of one commit's text and files.                           |

Where the git pane sits is not configured here: move it with the right-click menu, and aimux keeps
the arrangement in `aimux.json`.

## `captures`

Screenshots and recordings to show to an assistant; see [Sharing images](../guide/sharing-images.md).

| Key                 | Type    | Default                     |                                                                                                                                                   |
| ------------------- | ------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `captures.shortcut` | string  | `"Control+Option+S"`        | macOS: captures from any application, for the assistant last in front. `""` turns it off. On Linux, bind `aimux capture` in your desktop instead. |
| `captures.offer`    | boolean | `true`                      | Offer a screenshot or a recording when the system saves one.                                                                                      |
| `captures.folder`   | string  | where the system saves them | Where to look for them. All the pictures and recordings in a folder named here count.                                                             |
| `captures.conversation` | boolean | `true`                      | Show the pictures of Claude's tools between the lines of its classic screen. Takes `integrations.claude_hooks`. |

## `panes`

| Key              | Type    | Default |                                                                                                                                                                                |
| ---------------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `panes.pictures` | boolean | `true`  | Draw the images programs send, such as Claude Code's thumbnails. Needs Ghostty or Kitty, and not tmux. A Claude that is already running notices a change when it is restarted. |

## `status_bar`

| Key                                      | Type                                                 | Default               |                                                                                           |
| ---------------------------------------- | ---------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------- |
| `status_bar.hints`                       | boolean                                              | `true`                | The second row, listing the keys of the current mode.                                     |
| `status_bar.separator`                   | `"arrow"`, `"round"`, `"slant"`, `"flame"`, `"none"` | `"arrow"`             | The glyph between sections. All but `"none"` need a Nerd Font or a Powerline font.        |
| `status_bar.ai_usage.enabled`            | boolean                                              | `false`               | The [AI usage indicator](../guide/ai-usage-indicator.md). Off, nothing is asked anywhere. |
| `status_bar.ai_usage.tools`              | list of `"claude"`, `"codex"`                        | `["claude", "codex"]` | Which to ask and show.                                                                    |
| `status_bar.ai_usage.poll_seconds`       | 180 to 3600                                          | `180`                 | Seconds between two requests. Claude's endpoint refuses anything faster.                  |
| `status_bar.ai_usage.claude_plan`        | `"auto"`, `"pro"`, `"max5"`, `"max20"`               | `"auto"`              | Reserved: accepted, and without effect.                                                   |
| `status_bar.ai_usage.codex_weekly_limit` | number                                               | none                  | Reserved: accepted, and without effect.                                                   |

## `auto_commit`

Generated commit messages; see [Git mode](../guide/git-mode.md#auto-commit).

| Key                              | Type            | Default                                               |                                                   |
| -------------------------------- | --------------- | ----------------------------------------------------- | ------------------------------------------------- |
| `auto_commit.enabled`            | boolean         | `false`                                               | Offer a generated message in the commit window.   |
| `auto_commit.timeout_ms`         | 10000 to 300000 | `60000`                                               | How long the assistant may take, in milliseconds. |
| `auto_commit.models.<assistant>` | string          | `claude-haiku-4-5` for claude, `gpt-5-mini` for codex | The model that writes it, by assistant id.        |

## `auto_rename`

Names for tabs and workspaces, from your first prompt; see
[Projects](../guide/projects.md#automatic-tab-names). The daemon reads these: run
`aimux restart-daemon` after a change. Your tabs stay.

| Key                               | Type          | Default                                               |                                                                                        |
| --------------------------------- | ------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `auto_rename.enabled`             | boolean       | `true`                                                | Off, no prompt is sent anywhere to be named.                                           |
| `auto_rename.settle_ms`           | 0 to 10000    | `2500`                                                | Quiet time before a name is asked for, so that several opening messages make one name. |
| `auto_rename.min_prompt_words`    | 1 to 20       | `3`                                                   | Shorter prompts are answers to a dialog, and are ignored.                              |
| `auto_rename.max_attempts`        | 1 to 10       | `3`                                                   | Failures before the name is made from the prompt's own words.                          |
| `auto_rename.timeout_ms`          | 5000 to 60000 | `15000`                                               | How long the assistant may take, in milliseconds.                                      |
| `auto_rename.branch_instructions` | string        | empty                                                 | Your own rules for generated branch names. See [Workspaces](../guide/workspaces.md).   |
| `auto_rename.models.<assistant>`  | string        | `claude-haiku-4-5` for claude, `gpt-5-mini` for codex | The model that names, by assistant id.                                                 |

The first prompt goes to the tab's own assistant as one more model request. Turn this off if prompts
must not leave the interactive session.

## `ready_to_test`

| Key                     | Type    | Default |                                                                                    |
| ----------------------- | ------- | ------- | ---------------------------------------------------------------------------------- |
| `ready_to_test.enabled` | boolean | `true`  | Mark a tab whose last turn changed files. See [Ready to test](../guide/ready-to-test.md). |

## `run`

The button that starts and stops the [dev servers](../guide/workspaces.md#run-script) of a workspace.

| Key             | Type    | Default |                                                                          |
| --------------- | ------- | ------- | ------------------------------------------------------------------------ |
| `run.animation` | boolean | `true`  | A light passes over the button while the servers come up or go down.     |
| `run.sound`     | boolean | `true`  | A short sound at a start and at a stop, at the volume of notifications.  |

## `multi_repo`

Repositories nested in a project, shown as one; see
[Git mode](../guide/git-mode.md#multi-repo-projects).

| Key                    | Type    | Default |                                                                    |
| ---------------------- | ------- | ------- | ------------------------------------------------------------------ |
| `multi_repo.enabled`   | boolean | `true`  | Look for them.                                                     |
| `multi_repo.max_depth` | 1 to 5  | `1`     | How many levels below the project to look. `1` is its own folders. |

## `external_editor`

What opens a file from the git pane, the snippet picker and the setup widget.

| Key                        | Type                       | Default                   |                                                                                                                                                                                  |
| -------------------------- | -------------------------- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `external_editor.command`  | string                     | `$VISUAL`, then `$EDITOR` | The program.                                                                                                                                                                     |
| `external_editor.kind`     | `"auto"`, `"gui"`, `"tui"` | `"auto"`                  | Whether it opens a window of its own (`gui`) or needs a terminal (`tui`).                                                                                                        |
| `external_editor.args`     | list of strings            | by program                | Its arguments. `{file}` and `{line}` are replaced.                                                                                                                               |
| `external_editor.terminal` | list of strings            | none                      | The command that opens a window for a `tui` editor. `{cmd}` is replaced by the command to run in it, `{cwd}` by the folder. Without it, the editor borrows aimux's own terminal. |

## `integrations`

| Key                         | Type    | Default |                                                                                                    |
| --------------------------- | ------- | ------- | -------------------------------------------------------------------------------------------------- |
| `integrations.claude_hooks` | boolean | `false` | Learn what Claude Code is doing from its hooks. See [Claude Code](../guide/claude-integration.md). |

## `page_captures`

A web page at several sizes; see [Sharing images](../guide/sharing-images.md#a-web-page-at-three-sizes).

| Key                     | Type   | Default                          |                                                             |
| ----------------------- | ------ | -------------------------------- | ----------------------------------------------------------- |
| `page_captures.sizes`   | string | `"390x844, 820x1180, 1440x900"`  | Width x height of each picture, six at most.                |
| `page_captures.browser` | string | empty                            | The browser that takes them. Empty finds Chrome or its kin. |

## `live_page`

The site of a workspace beside its panes. See [Live page](../guide/live-page.md).

| Key                | Type                                | Default  | What it does                                                                                    |
| ------------------ | ----------------------------------- | -------- | ----------------------------------------------------------------------------------------------- |
| `live_page.engine` | `"auto"`, `"blood"` or `"chrome"` | `"auto"` | What shows it. `auto` takes Blood Browser when installed, and Chrome when not or a page comes out blank. |

## `web_picker`

| Key                  | Type    | Default |                                                                                                     |
| -------------------- | ------- | ------- | --------------------------------------------------------------------------------------------------- |
| `web_picker.enabled` | boolean | `false` | Let the paired browser extension in. See [Web element picker](../guide/web-picker.md). |

## `snippet_trigger_char` and `snippets`

`snippet_trigger_char` is one character, `":"` by default. Each `[[snippets]]` is a snippet you can
use but not edit in the app; see [Snippets](../guide/snippets.md).

| Key                            | Type    | Default  |                                                                   |
| ------------------------------ | ------- | -------- | ----------------------------------------------------------------- |
| `snippets.name`                | string  | required | What the picker calls it.                                         |
| `snippets.text`                | string  | required | What it inserts, with `{{variables}}` and a `$\|` for the cursor. |
| `snippets.trigger`             | string  | none     | Typed after the trigger character, it expands in place.           |
| `snippets.vars.<name>.sh`      | string  | required | A shell command whose output replaces `{{name}}`.                 |
| `snippets.vars.<name>.timeout` | number  | `5000`   | How long it may run, in milliseconds, 30000 at most.              |
| `snippets.vars.<name>.trim`    | boolean | `true`   | Remove white space at the end of its output.                      |

## `keymaps`

| Key               | Type              | Default   |                                                                             |
| ----------------- | ----------------- | --------- | --------------------------------------------------------------------------- |
| `keymaps.leader`  | one key           | `"<C-w>"` | What `<leader>` stands for.                                                 |
| `keymaps.timeout` | number above 0    | `300`     | How long the next key of a sequence may take, in milliseconds.              |
| `keymaps.<mode>`  | table of bindings |           | Keys to actions, over the shipped ones. See [Keymaps](../guide/keymaps.md). |

A binding is an action, `false`, or a table:

| Member   | Type    |                                                                         |
| -------- | ------- | ----------------------------------------------------------------------- |
| `action` | string  | Required. The action and its arguments: `"resize-sidebar -2"`.          |
| `desc`   | string  | What the help says. Without it, what it says of that action by default. |
| `group`  | string  | The name of the group the help lists it under.                          |
| `repeat` | boolean | The key works again without the leader for as long as the timeout runs. |

## Accepted, and without effect yet

These are read and checked, and nothing uses them:

- `backends.<id>.command` and `backends.<id>.args`. To change what starts an assistant, edit its
  command in the new-tab window (`Ctrl+E`) or on the settings screen.
- `sidebar.widgets` and `sidebar.width`. The bars are arranged in the app and kept in `aimux.json`.

## Actions

An action is a name, followed by its arguments when it takes any. `?` marks an argument that may be
left out.

| Action                                   | Arguments                          | What the help calls it             |
| ---------------------------------------- | ---------------------------------- | ---------------------------------- |
| `activate-settings-row`                  |                                    | Change, or type a value, Change    |
| `adjust-settings-row`                    | `integer`                          | Increase, Decrease                 |
| `approve-turn`                           |                                    | Approve                            |
| `attach-capture`                         |                                    | Attach new capture                 |
| `attach-live-page-remark`                |                                    | Attach                             |
| `back-to-project-picker`                 |                                    | Cancel                             |
| `back-to-snippet-picker`                 |                                    | Cancel                             |
| `cancel-edit-custom-command`             |                                    | Cancel                             |
| `cancel-git-file-filter`                 |                                    | Cancel                             |
| `cancel-new-tab-modal`                   |                                    | Cancel                             |
| `cancel-picture-note`                    |                                    | Cancel                             |
| `capture-device`                         |                                    | Capture a simulator                |
| `capture-page`                           |                                    | Capture a page at three sizes      |
| `close-captures`                         |                                    | Close, Cancel                      |
| `close-modal`                            |                                    | Close, Cancel, Hide                |
| `close-overlay-modal`                    |                                    | Close                              |
| `close-pane`                             |                                    | Close pane                         |
| `close-picture`                          |                                    | Close                              |
| `close-settings-modal`                   |                                    | Close, Cancel                      |
| `close-tab`                              |                                    | Close tab, Close                   |
| `collapse-git-selection`                 |                                    | Collapse folder                    |
| `comment-picture`                        |                                    | Look at picture, Look closer       |
| `comment-turn`                           |                                    | Comment to the prompt              |
| `commit-git-file-filter`                 |                                    | Apply filter                       |
| `confirm-create-project`                 |                                    | Confirm                            |
| `confirm-create-workspace`               |                                    | Create                             |
| `confirm-live-page-address`              |                                    | Go                                 |
| `confirm-picture-note`                   |                                    | Done                               |
| `confirm-project-rename`                 |                                    | Confirm                            |
| `confirm-rename-tab`                     |                                    | Confirm                            |
| `confirm-rename-workspace`               |                                    | Confirm                            |
| `confirm-restart-option`                 |                                    | Confirm                            |
| `confirm-selected-project`               |                                    | Open                               |
| `confirm-setting-text`                   |                                    | Confirm                            |
| `confirm-settings-search`                |                                    | Go to setting                      |
| `confirm-split`                          |                                    | Confirm                            |
| `confirm-theme`                          |                                    | Confirm                            |
| `confirm-update-selection`               |                                    | Confirm                            |
| `confirm-workspace-delete-modal`         |                                    | Delete workspace                   |
| `confirm-workspace-move`                 |                                    | Move                               |
| `confirm-workspace-move-retry`           |                                    | Confirm                            |
| `copy-capture-path`                      |                                    | Copy path                          |
| `copy-git-hunk`                          |                                    | Copy change with its location      |
| `create-project-escape`                  |                                    | Cancel                             |
| `create-workspace-escape`                |                                    | Back/Cancel                        |
| `create-workspace-modal`                 |                                    | Create workspace                   |
| `create-workspace-newline`               |                                    | Newline                            |
| `ctrl-z-sidebar`                         |                                    | Focus sidebar                      |
| `delete-picture-mark`                    |                                    | Remove mark                        |
| `delete-selected-project`                |                                    |                                    |
| `delete-selected-snippet`                |                                    |                                    |
| `edit-recording-note`                    |                                    | Add a text                         |
| `edit-selected-assistant`                |                                    | Edit                               |
| `edit-selected-snippet`                  |                                    |                                    |
| `enter-git-log`                          |                                    | Git log                            |
| `enter-git-mode`                         |                                    | Enter git mode                     |
| `enter-insert`                           |                                    | Focus terminal                     |
| `enter-settings`                         |                                    | Settings                           |
| `enter-stats`                            |                                    |                                    |
| `escape-git-mode`                        |                                    | Clear filter, then exit git        |
| `exit-git-log`                           |                                    | Close                              |
| `exit-git-mode`                          |                                    |                                    |
| `exit-settings`                          |                                    | Close settings                     |
| `exit-stats`                             |                                    | Close stats                        |
| `expand-git-selection`                   |                                    | Expand folder                      |
| `filter-captures`                        |                                    | Whose                              |
| `focus-live-page`                        |                                    | Keys go to the page                |
| `focus-pane`                             | `left\|right\|up\|down`            | Focus left, Focus down, Focus up   |
| `follow-link`                            |                                    | Follow link                        |
| `frame-picture-zone`                     |                                    | Frame an area                      |
| `git-commit-auto-accept`                 |                                    | Stage all + commit                 |
| `git-commit-cancel`                      |                                    | Cancel                             |
| `git-commit-enter-confirm`               |                                    | Auto-commit (stage all)            |
| `git-commit-leave-confirm`               |                                    | Cancel auto-commit                 |
| `git-commit-leave-generating`            |                                    | Cancel generation                  |
| `git-commit-open`                        |                                    | Commit                             |
| `git-commit-return-key`                  |                                    | Newline / confirm                  |
| `git-commit-submit`                      |                                    | Commit                             |
| `git-destructive-selected`               |                                    | Unstage/delete                     |
| `git-push`                               |                                    | Push                               |
| `git-stage-all`                          |                                    | Stage all                          |
| `git-stage-selected`                     |                                    | Stage                              |
| `git-toggle-fold-all`                    |                                    | Expand/collapse all folds          |
| `git-unstage-all`                        |                                    | Unstage all                        |
| `help-modal`                             | `?mode`                            | Help                               |
| `jump-git-hunk`                          | `integer`                          | Next change, Previous change       |
| `jump-settings-section`                  | `integer`                          | Next section, Prev section         |
| `launch-selected-assistant`              |                                    | Launch                             |
| `leave-live-page`                        |                                    | Leave the page                     |
| `leave-recording-note`                   |                                    | Back to the frames                 |
| `leave-terminal-input`                   |                                    | Leave insert                       |
| `live-page-address`                      |                                    | Address                            |
| `live-page-back`                         |                                    | Back                               |
| `live-page-parent`                       |                                    | Its parent                         |
| `live-page-pick`                         |                                    | Pick                               |
| `live-page-width`                        |                                    | Width                              |
| `mark-picture`                           |                                    | Remark here                        |
| `move-capture`                           | `left\|right\|up\|down`            | Next, Prev                         |
| `move-modal-selection`                   | `integer`                          | Next, Prev                         |
| `move-modal-selection-or-line`           | `integer`                          |                                    |
| `move-picture-cursor`                    | `left\|right\|up\|down` `?integer` | Move, Move further                 |
| `move-settings-selection`                | `integer`                          | Next, Prev                         |
| `move-stats-page`                        | `integer`                          | Next page, Prev page               |
| `move-tab`                               | `integer`                          |                                    |
| `new-tab`                                |                                    | New tab                            |
| `next-picture-mark`                      | `integer`                          | Next mark                          |
| `next-sidebar-item`                      |                                    | Next project/workspace             |
| `next-tab`                               |                                    | Next tab                           |
| `open-capture-file`                      |                                    | Open                               |
| `open-captures`                          |                                    | Captures                           |
| `open-create-project-modal`              |                                    |                                    |
| `open-flash-jump`                        |                                    | Flash jump                         |
| `open-git-file-filter`                   |                                    | Search files                       |
| `open-git-log-commit`                    |                                    | Diff in git mode                   |
| `open-live-page-in-browser`              |                                    | Open in the browser                |
| `open-rename-selected-project`           |                                    |                                    |
| `open-selected-git-file-in-editor`       |                                    | Open in editor                     |
| `open-selected-snippet-source-in-editor` |                                    | Open source file                   |
| `open-server`                            |                                    | Open the workspace's server        |
| `open-settings-search`                   |                                    | Search settings                    |
| `open-snippet-editor`                    |                                    |                                    |
| `open-turn-diff`                         |                                    | Diff                               |
| `open-workspace-move`                    |                                    | Move workspace                     |
| `paste-selected-snippet`                 |                                    |                                    |
| `paste-snippet-to-group`                 |                                    |                                    |
| `point-live-page`                        |                                    | Point at an element of the page, Point at an element |
| `prev-sidebar-item`                      |                                    | Prev project/workspace             |
| `prev-tab`                               |                                    | Prev tab                           |
| `preview-theme`                          | `integer`                          | Next, Prev                         |
| `project-picker`                         |                                    | Project picker                     |
| `project-picker-escape`                  |                                    | Cancel                             |
| `quit`                                   |                                    | Quit                               |
| `record-device`                          |                                    | Record a simulator, or stop        |
| `reload-git-log`                         |                                    | Read again                         |
| `reload-live-page`                       |                                    | Reload                             |
| `rename-tab`                             |                                    | Rename tab                         |
| `reorder-project`                        | `integer`                          | Move project down, Move project up |
| `reorder-tab`                            | `integer`                          | Move tab right, Move tab left      |
| `reset-settings-row`                     |                                    | Reset to default                   |
| `resize-bar`                             | `left\|right` `integer`            |                                    |
| `resize-git-diff-pane`                   | `number`                           | File bar narrower, File bar wider  |
| `resize-git-pane`                        | `number`                           | Git pane smaller, Git pane larger  |
| `resize-pane`                            | `integer` `horizontal\|vertical`   | Shrink ←, Grow →, Shrink ↑         |
| `resize-sidebar`                         | `integer`                          | Sidebar narrower, Sidebar wider    |
| `resize-widget`                          | `text` `number`                    |                                    |
| `restart-tab`                            |                                    | Restart tab, Restore               |
| `restore-picture-mark`                   |                                    | Undo remove                        |
| `restore-theme`                          |                                    | Cancel                             |
| `review-turn`                            |                                    | Review the last turn               |
| `save-custom-command`                    |                                    | Save                               |
| `save-snippet-editor`                    |                                    | Save                               |
| `scroll-git-diff`                        | `integer`                          | Page down, Page up, Scroll down    |
| `scroll-git-log-files`                   | `integer`                          | Scroll files down, Scroll files up |
| `scroll-stats`                           | `integer`                          | Scroll down, Scroll up, Page down  |
| `select-directory`                       |                                    |                                    |
| `select-git-file`                        | `integer`                          | Next entry, Prev entry             |
| `select-git-file-only`                   | `integer`                          | Next file, Prev file               |
| `select-git-log-commit`                  | `integer`                          | Next commit, Previous commit       |
| `select-restart-option`                  | `restore\|close`                   |                                    |
| `send-captures`                          |                                    | Attach                             |
| `send-git-hunk-to-agent`                 |                                    | Add change to the agent's prompt   |
| `send-picture`                           |                                    | Attach                             |
| `shift-git-head-offset`                  | `integer`                          | Newer commit, Older commit         |
| `show-picture`                           | `integer`                          | Next picture, Prev picture         |
| `snippet-editor-newline`                 |                                    | Newline                            |
| `snippet-filter-paste`                   |                                    | Send                               |
| `snippet-filter-paste-to-group`          |                                    | Send to group                      |
| `snippet-picker`                         |                                    | Snippet picker                     |
| `split-horizontal`                       |                                    | Split horizontal                   |
| `split-vertical`                         |                                    | Split vertical                     |
| `stop-live-page-pointing`                |                                    | Use the page                       |
| `swap-pane`                              | `left\|right\|up\|down`            |                                    |
| `switch-create-workspace-field`          |                                    | Next field                         |
| `switch-field`                           |                                    | Next field                         |
| `switch-live-page-engine`                |                                    | Other engine                       |
| `switch-project-by-index`                | `integer`                          |                                    |
| `switch-tab-by-index`                    | `integer`                          | Tab 1, Tab 2, Tab 3                |
| `take-capture`                           |                                    | Capture the screen                 |
| `take-page`                              |                                    | Capture                            |
| `theme-picker`                           |                                    | Theme picker                       |
| `toggle-bar`                             | `left\|right`                      | Toggle right bar                   |
| `toggle-capture`                         |                                    | Choose, Keep/drop                  |
| `toggle-git-diff-view`                   |                                    | Toggle split/stacked               |
| `toggle-git-file-list-mode`              |                                    | Toggle flat/tree                   |
| `toggle-git-hide-reviewed`               |                                    | Hide reviewed files                |
| `toggle-git-markdown-view`               |                                    | Toggle rendered/source Markdown    |
| `toggle-git-pane`                        |                                    | Toggle git pane                    |
| `toggle-git-pane-tab`                    |                                    | Git pane diff/github               |
| `toggle-git-review-base`                 |                                    | Review vs base                     |
| `toggle-git-reviewed`                    |                                    | Mark file reviewed                 |
| `toggle-live-page`                       |                                    | Live page, Close the page          |
| `toggle-mode`                            |                                    | Toggle light/dark                  |
| `toggle-project-bar`                     |                                    | Toggle project bar                 |
| `toggle-run`                             |                                    | Start or stop the dev servers      |
| `toggle-selected-git-folder`             |                                    | Toggle folder                      |
| `toggle-sidebar`                         |                                    | Toggle sidebar                     |
| `toggle-sidebar-from-input`              |                                    | Toggle sidebar                     |
| `toggle-stats`                           |                                    | Stats                              |
| `toggle-transparent`                     |                                    | Toggle transparent                 |
| `toggle-tree-compaction`                 |                                    | Toggle tree compaction             |
| `toggle-widget`                          | `text`                             |                                    |
| `toggle-workspace-move-delete`           |                                    | Toggle delete source               |
