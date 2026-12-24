# Porting aimux to Blood

The goal is aimux with no TypeScript and no Bun: one native binary, `aimux`. This file is the
contract between the people and agents doing it. It goes away with the last TypeScript file.

## Decisions

- **Processes stay**: UI ↔ daemon ↔ terminal manager, over the same Unix sockets and the same wire
  formats (client protocol v19 in `src/ipc/protocol.ts`, manager protocol v14). That keeps the
  TypeScript side usable as an oracle for each part, and a daemon restart still keeps every tab.
- **User data stays**: `aimux.json`, `aimux-projects.json`, `aimux-snippets.json`,
  `usage-*.json`, `worktree-colors.json` and the rest keep their paths and formats. Unknown fields
  are preserved on rewrite. Writes are atomic (`std.sys.Fs.write_atomic`). A file that does not
  parse is set aside, never overwritten.
- **Config**: `aimux.config.ts` becomes `aimux.toml` in the same directory, same field names in
  snake_case. Keymaps: `[keymaps] leader`, `timeout`, then `[keymaps.<mode>]` tables of
  `"<keys>" = "action-name"` or `{ action = "...", desc = "..." }`; `false` unmaps. An
  `aimux.config.ts` that is still there is reported once by `aimux doctor`, not read.
- **Plugins**: executables in any language, as today's `commands[]` in the manifest
  (`src/plugins/exec-adapter.ts`), plus manifest-declared keymaps, event hooks, command panes and
  status-bar/panel text produced by running a command. In-process JS plugins, React panels,
  `packages/aimux-plugin` and the kernel (fibers, services, module loader) are dropped. The built-in
  plugins (claude hooks, auto-rename, …) become ordinary modules.
- **Dropped**: the input debug log (`AIMUX_DEBUG_INPUT`), hot re-exec, `scripts/`, npm packaging. Everything else a user can see is ported.
- **Look**: `STYLE.md` governs. Same layout, colours, wording and keys as the TypeScript UI.
- Highlighting uses Blood's `syntax`, themes are data converted from the shipped ones.

## Who owns what

One owner per directory; nobody edits another's. Need something there? Merge the owner's branch, or
write a small local version and say so in your final report. `main.blood` and `package.blood` are
shared: add only your lines. Commit small and often on your branch.

| Branch           | Directories                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `blood/daemon`   | `ipc/` (messages, codec, blocking client), `daemon/`, `hooks/`, `status/`                                                   |
| `blood/cli`      | `core/`, `config/`, `catalog/`, `git/`, `cli/`                                                                              |
| `blood/ui`       | `state/`, `input/`, `ui/`, `theme/`                                                                                         |
| `blood/services` | `usage/`, `diff/`, `settings/`, `plugins/`; and, now that their first owner is done, `ipc/`, `daemon/`, `hooks/`, `status/` |
| (done)           | `tm/`                                                                                                                       |

Namespaces follow directories: `aimux.ipc`, `aimux.catalog`, …

## How to verify

Porting is comparing. Each part is run against the TypeScript one on the same input and the results
diffed, as `tools/diff-xterm.ts` and `tools/compare-managers.ts` do; oracle scripts may be TypeScript
(run with `bun`) and live in `tools/`. The existing TypeScript tests are the list of behaviours:
port the cases that pin behaviour, not the ones that pin React or mocks. Tests sit in `*_tests.blood`
beside the code. Before calling anything done: `blood check`, `blood test`, `blood lint` (no
warnings of ours beyond advice), and a run of the real binary.

A comparison that times out on both sides is a failure, not a match.

## Safety

Development happens inside the user's live aimux, profile `default`. Never signal, restart or connect
to its daemon or terminal manager, and never write under `~/.config/aimux` or `~/.local/state/aimux-*`.
Always run with a throwaway `HOME`, `XDG_RUNTIME_DIR` **and** `AIMUX_PROFILE`, a clean environment
(`env -i PATH=… HOME=… …`), and stop what you started by the PID you recorded, never by name. Keep
the runtime path short: a Unix socket path has about 100 bytes. No commands over about a minute; macOS has no
`timeout`. Never push.

## Blood, learned the hard way (0.0.22)

- `export PATH="$HOME/.blood/bin:$PATH"` in each shell. `blood guide <topic>`, `blood map --sig
  '<glob>'` and `blood show <def>` describe the installed version; the source clone in the scratchpad
  (`blood-src`) is slightly newer, so trust `show` when they differ. `skills/blood/examples` and
  `apps/` there are good models.
- `x is .Some(v)` binds a copy or a view: `let w = v` before mutating it, `.clone()` before keeping it.
- JSON: `std.json.Cursor` for reading (`get_field` sees `null`, `opt_field` hides it),
  `std.json.push_str(mut bytes, s)` for writing.
- `Pty` and `Fd` are linear: `Vec.new_linear`, `push_linear`, `len_linear`, `try_remove`, and
  `let Struct { a, .. } = move s` to take one apart. Event loop model: `tm/server.blood`.
- In strings, `$$` is a dollar. `///` comments only on items. No formatter yet: 4 spaces, about 110 columns.
- `std.sys.Unix.listen_with_mode` breaks `lsof <path>`; use `listen` then `aimux.paths.chmod`.
- Files are read as `blood check` finds them under the package, in any subdirectory.
