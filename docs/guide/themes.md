---
title: Themes
description: Built-in themes, the theme picker, and writing a theme of your own.
---

# Themes

aimux ships 34 themes, each with a dark and a light side:

`aimux` (the default), `aura`, `ayu`, `carbonfox`, `catppuccin`, `catppuccin-frappe`,
`catppuccin-macchiato`, `cobalt2`, `cursor`, `dracula`, `everforest`, `flexoki`, `github`, `gruvbox`,
`kanagawa`, `lucent-orng`, `material`, `matrix`, `mercury`, `monokai`, `nightowl`, `nord`, `one-dark`,
`opencode`, `orng`, `osaka-jade`, `palenight`, `rosepine`, `solarized`, `synthwave84`, `tokyonight`,
`vercel`, `vesper`, `zenburn`.

A theme colors the interface, the diffs, rendered Markdown and code.

## The theme picker

Open it with `Ctrl+T` from `navigation` mode. Type to filter.

| Key                            | Action                                    |
| ------------------------------ | ----------------------------------------- |
| `↓` / `↑`, `Ctrl+N` / `Ctrl+P` | Preview the next / previous theme         |
| `Ctrl+L`                       | Switch between dark and light             |
| `Ctrl+T`                       | Use the terminal's own background, or not |
| `Enter`                        | Keep the theme                            |
| `Esc`                          | Go back to the theme you had              |

What you keep is written to `aimux.json` and comes back at the next start.

## Starting on another theme

For a profile where no theme was picked yet, `aimux.toml` can name one:

```toml
[theme]
initial_id = "tokyonight"
initial_mode = "dark"
```

## Your own theme

Put a JSON file in `~/.config/aimux/<profile>/themes/`. Its name, without `.json`, is the theme's id,
and must not be one of those above. aimux reads the folder when it starts, and says which files it
could not use.

```json
{
  "defs": {
    "ink": "#e6edf3",
    "sea": "#7dd3fc"
  },
  "theme": {
    "primary": "sea",
    "text": { "dark": "ink", "light": "#1f2328" },
    "background": { "dark": "#0d1117", "light": "#ffffff" },
    "error": 203
  }
}
```

A color is one of:

- `#rgb`, `#rrggbb`, or `#rrggbbaa`
- a name from `defs`, or another token of the theme
- a number from 0 to 255, for a color of the 256-color palette
- `"transparent"`
- `{ "dark": …, "light": … }`, with any of the above on each side

A token you leave out takes the color of `text`.

| Tokens                                                                                                                                                                                                                                                                            | Used for           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `primary`, `secondary`, `accent`, `error`, `warning`, `success`, `info`                                                                                                                                                                                                           | accents and states |
| `text`, `textMuted`, `selectedListItemText`                                                                                                                                                                                                                                       | text               |
| `background`, `backgroundPanel`, `backgroundElement`, `backgroundMenu`                                                                                                                                                                                                            | surfaces           |
| `border`, `borderActive`, `borderSubtle`                                                                                                                                                                                                                                          | lines              |
| `diffAdded`, `diffRemoved`, `diffContext`, `diffHunkHeader`, `diffHighlightAdded`, `diffHighlightRemoved`, `diffAddedBg`, `diffRemovedBg`, `diffContextBg`, `diffLineNumber`, `diffAddedLineNumberBg`, `diffRemovedLineNumberBg`                                                  | diffs              |
| `markdownText`, `markdownHeading`, `markdownLink`, `markdownLinkText`, `markdownCode`, `markdownBlockQuote`, `markdownEmph`, `markdownStrong`, `markdownHorizontalRule`, `markdownListItem`, `markdownListEnumeration`, `markdownImage`, `markdownImageText`, `markdownCodeBlock` | rendered Markdown  |
| `syntaxComment`, `syntaxKeyword`, `syntaxFunction`, `syntaxVariable`, `syntaxString`, `syntaxNumber`, `syntaxType`, `syntaxOperator`, `syntaxPunctuation`                                                                                                                         | code               |

## Beta: aimux's colors in Claude's code blocks

Claude Code colors code with a palette of its own that its themes cannot change. With this on, aimux
turns those colors off and paints code blocks with the active theme:

```toml
[theme.beta]
experimental_syntax_highlight = true
```

It needs Claude Code 2.1.118 or newer, and a restart of aimux and of its daemon. It recognises code
by its line numbers, so a tab that prints numbered lines may be repainted too, and it stops working if
Claude changes how it draws them.
