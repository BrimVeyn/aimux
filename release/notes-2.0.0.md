aimux 2.0 is a rewrite: one native program, written in Blood, in place of the TypeScript one that ran on Bun.
The keys, the projects and the tabs are those you know.

## Highlights

- **Show the agent what you see.** `Control+Option+S` captures an area from any application on macOS and puts it in
  the prompt of the assistant you were last on. There is a gallery of captures, recordings become a few frames, and
  simulators, Android devices and web pages at three sizes are a key away.
- **Comment on pictures.** Click on a picture, type, and the assistant gets it with numbered marks.
- **Pictures in the terminal**, in Ghostty and Kitty: what programs draw, and what Claude's tools return.
- **Ready to test.** A tab whose last turn changed files says so. Its card has the files, the new images, the server,
  and room for your answer.
- **Dev servers** listed under the workspace they run in.
- **Element picker.** Point at an element in Chrome; the assistant gets its picture, selector and source.
- **Clickable links**, to addresses and to files at their line.
- **Git log** built in, on `Ctrl+W o`.

Guides: https://github.com/BrimVeyn/aimux/blob/v2.0.0/docs/index.md

## Breaking changes

- aimux is not on npm any more. The `aimux update` of 1.x does not find 2.0.
- `aimux.config.ts` is not read. Its settings go in `aimux.toml`, under the same names in `snake_case`.
- There are no plugins, and no `aimux plugin`. Those aimux shipped are part of it.
- It runs on macOS 15 or newer on Apple silicon, and on Linux x64 and arm64 with glibc 2.34 or newer. There is no
  build for Intel Macs, Alpine or Windows.

## Migration

```bash
curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
bun remove -g @brimveyn/aimux
hash -r
aimux doctor
```

- Projects, workspaces, tabs, snippets and settings made in the app are kept.
- Tabs opened under 1.28 or 1.29 stay open. When the terminal manager was started by an older version, aimux says
  "Breaking update": going on ends the programs in every tab. Claude tabs then resume their conversation.
- If `aimux.config.ts` turned on the Claude Code hooks, turn them on again in the settings.
- To go back, install `@brimveyn/aimux@1.29.0` with Bun: it reads the same files.

Step by step: https://github.com/BrimVeyn/aimux/blob/v2.0.0/docs/guide/migrating-to-2.md
