This is a Blood package (`package.blood` + `.blood` files).
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk).

Learned the hard way, with Blood 0.0.22:

- `x is .Some(v)` binds a copy or a view: `let w = v` before mutating it, `.clone()` before keeping it.
- JSON: `std.json.Cursor` for reading (`get_field` sees `null`, `opt_field` hides it),
  `std.json.push_str(mut bytes, s)` for writing.
- `Pty` and `Fd` are linear: `Vec.new_linear`, `push_linear`, `len_linear`, `try_remove`, and
  `let Struct { a, .. } = move s` to take one apart. Event loop model: `src/tm/server.blood`.
- In strings, `$$` is a dollar. `///` comments only on items. No formatter yet: 4 spaces, about 110 columns.
- `std.sys.Unix.listen_with_mode` breaks `lsof <path>`; use `listen` then `aimux.paths.chmod`.
- Files are read as `blood check` finds them under the package, in any subdirectory.
