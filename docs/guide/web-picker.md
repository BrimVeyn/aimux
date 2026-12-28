---
title: Web element picker
description: Point at an element of a page in Chrome and put it, with a picture and its source, in an assistant's prompt.
---

# Web element picker

"The button on the right, no, the other one": point at it instead. A small Chrome extension puts the
element you click in the prompt of an assistant, with your remark. You read it there and send it.

The assistant gets:

- a picture of the element
- the address of the page, a CSS selector, the tag, role, name and text, the size, and the styles
  that matter
- in a development build, the component and the file it is written in: React, Vue 3 and Svelte 5

For a page of your own dev server, the [live page](live-page.md) does the same inside aimux, without an extension.

## Installing it

It is off, and nothing listens for a browser, until you do this once:

1. Turn on **Web element picker** in the settings, under Integrations, or in `aimux.toml`:

   ```toml
   [web_picker]
   enabled = true
   ```

2. Run `aimux picker pair`. It prints a pairing `code`, and in `extension` the folder of the extension.
   If `extension` is missing, run the [install script](../../README.md#install) again, or use the
   `extension` folder of a clone of the repository.
3. In Chrome, open `chrome://extensions`, turn on **Developer mode**, press **Load unpacked** and
   choose that folder. On macOS, `Cmd+Shift+G` in the file dialog takes a path.
4. Press the extension's button. Its options open: paste the code and press **Pair**. **Copy the
   pairing code** in the aimux settings puts it on the clipboard.

Edge, Brave and other browsers made from Chromium 116 or newer should do as well; only Chrome was tried.

## Using it

1. On a page, press the extension's button, or `Alt+Shift+A`.
2. Move to the element. `↑` takes the one around it, `Esc` gives up.
3. Click it, or press `Enter`. The page does not get that click.
4. In the window that opens, write a remark and press **Put in the prompt**, or `Cmd+Enter`
   (`Ctrl+Enter` on Linux).

When the page comes from a [dev server](servers.md) in one of your workspaces, the assistant of that
workspace is chosen already. When there are several, or the page is from elsewhere, you choose.
aimux then shows that tab. An assistant that is asking a question gets nothing, since a paste could
answer it; the window says so.

## What it may do

- The extension can see a page only after you press its button there, and only that tab
  (`activeTab`). It has no access to your other pages, your history or your cookies.
- aimux listens on `127.0.0.1` only, and answers nobody but this extension with the code. A page
  cannot use it, even one that knows the port.
- What a page says of itself could be written to mislead an assistant. aimux removes control and
  invisible characters, shortens it, and begins each such line with `page>`, after a sentence that says
  these are data. Your remark stands apart, above. A page can still *say* anything in those lines, so
  read the prompt before you send it when you do not trust the page.
- What is typed in a form field is not in the text, but the picture shows what the screen shows. The
  address is sent whole, with anything secret in it.

The code is in `~/.local/state/aimux-<profile>/web-picker.json`, readable by you alone. Whoever has
it can put text in your prompts. `aimux picker pair --renew` makes a new one and ends the old.

## Limits

- What is inside a frame from another site, or inside a web component, is picked as the whole frame
  or component.
- With React 19 the file and line are those of the file as the dev server serves it, which can be a few
  lines off; the prompt says `(as served)`. With Vue, the file without a line. A production build has none.
- The browser and aimux have to be on the same machine.
- Each profile of aimux has a code of its own, and the extension remembers one.
