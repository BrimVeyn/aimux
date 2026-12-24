// The pictures of an assistant's tools: between the lines, opened, remarked on and handed back.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Side } from './ui-side'

import { catalog, click, type Scenario, start, type Step } from './ui-steps'

const ESC = '\x1b'

const told =
  (what: object) =>
  async (s: Side): Promise<void> => {
    s.tell(what)
    await Bun.sleep(1200)
  }
const setup =
  (mode: 'classic' | 'full', hooks: boolean) =>
  (s: Side): void => {
    s.write('aimux-projects.json', catalog)
    s.write('aimux.toml', `[integrations]\nclaude_hooks = ${String(hooks)}\n`)
    s.assistant(mode)
  }
const begin: Step[] = [start, ['new tab', '\x0e'], ['claude', '\r', 'I am claude']]
/** Cells that show a picture are not text: how many lines have one. */
const drawn = (rows: number) => async (s: Side) => {
  await s.settle(700)
  const got = s.text().filter((l) => l.includes('\u{10eeee}')).length
  if (got !== rows) s.problems.push(`${got} lines show a picture, not ${rows}`)
}
const clean = (s: Side): void => {
  const bad = s.text().find((l) => /[\u2801-\u28ff]{3}/u.test(l) || l.includes('PostToolUse'))
  if (bad !== undefined) s.problems.push(`shows what is not for the reader: ${bad}`)
}
const hooked = (wanted: string) => (s: Side) => {
  const path = join(s.root, 'hooked')
  const got = existsSync(path) ? readFileSync(path, 'utf8') : ''
  if (got !== wanted)
    s.problems.push(`the hook said ${JSON.stringify(got)}, not ${JSON.stringify(wanted)}`)
}

export const pictures: Record<string, Scenario> = {
  // The classic screen: room is left by the hook, and the picture drawn in it.
  classicpictures: {
    alone: true,
    prepare: setup('classic', true),
    steps: [
      ...begin,
      ['nothing to look at', '\x17v', 'No picture in this conversation yet'],
      ['answers', told({ picture: '@one.png' }), 'to comment'],
      ['between the lines', drawn(8)],
      ['clean', clean],
      ['said once', hooked('0 rows\n')],
      ['another tool', told({ picture: '@two.png', tool: 'mcp' })],
      ['both', drawn(16)],
      ['a subagent', told({ agent: true, picture: '@one.png' })],
      ['has no room', hooked('0 rows\n0 rows\n0 nothing\n')],
      ['outside aimux', told({ picture: '@one.png', without: 'aimux' })],
      ['aimux gone', told({ picture: '@one.png', without: 'daemon' })],
      ['no room there', hooked('0 rows\n0 rows\n0 nothing\n0 nothing\n0 nothing\n')],
      ['scrolls', told({ say: 'line\n'.repeat(18) })],
      ['cut by the top', clean],
      ['narrow', async (s) => s.resize(60, 24)],
      ['narrow is clean', clean],
      ['wide', async (s) => s.resize(110, 32)],
      ['more', told({ picture: '@one.png' })],
      ['largest', '\x17v', 'Attach to'],
      ['typing', ' '],
      ['remark', 'this is too red'],
      ['kept', '\r'],
      ['elsewhere', 'LLJ'],
      ['typing again', ' '],
      ['remark two', 'and this'],
      ['kept too', '\r', 'and this'],
      ['back to the first', '\t'],
      ['marks', async (s) => s.settle(300)],
      ['sent', '\r'],
      [
        'a copy and the remarks',
        async (s) => {
          await s.settle(900)
          s.pasted(
            /\/captures\/comment-[-\d]+\.png$/,
            /^ My remarks, by the numbers drawn on the image: \(1\) this is too red; \(2\) and this\.$/
          )
        },
      ],
    ],
  },
  // The full screen: Claude draws a small one itself, which a click opens as large as it was.
  fullpictures: {
    alone: true,
    prepare: setup('full', true),
    steps: [
      ...begin,
      ['answers', told({ picture: '@one.png', thumb: '@one-small.png' })],
      ['shown once', drawn(8)],
      ['no room asked', hooked('0 nothing\n')],
      ['another nearly the same', told({ picture: '@near.png', thumb: '@near-small.png' })],
      ['dragged', '\x1b[<0;46;9M\x1b[<32;50;9M\x1b[<0;50;9m'],
      ['which the program gets', (s) => s.heard('\x1b[<0;17;7M')],
      ['clicked', click(45, 8), 'Attach to'],
      ['the original', async (s) => s.viewing('one.png')],
      ['closed', ESC],
      ['the program heard nothing', (s) => s.pasted()],
      ['the other', click(45, 18), 'Attach to'],
      ['its original', async (s) => s.viewing('near.png')],
      ['marked with the mouse', click(50, 12), 'what about it'],
      ['remark', 'here'],
      ['kept', '\r', 'here'],
      ['button', click(95, 27)],
      [
        'handed over',
        async (s) => {
          await s.settle(900)
          s.pasted(/\/captures\/comment-[-\d]+\.png$/, /\(1\) here\.$/)
        },
      ],
      [
        'the user attaches one',
        told({ attached: true, picture: '@two.png', thumb: '@two-small.png' }),
      ],
      ['looked at', click(42, 24), 'attached-'],
      ['its original', async (s) => s.viewing('two.png', 'captures')],
      ['closed too', ESC],
      ['one it does not know', told({ picture: '@one.png', thumb: '@odd.png' })],
      ['opened small', click(45, 25), 'could not be told'],
      ['closed again', ESC],
    ],
  },
  // Without hooks the conversation is read when asked, and nothing is put between its lines.
  unhookedpictures: {
    alone: true,
    prepare: setup('classic', false),
    steps: [
      ...begin,
      ['answers', told({ picture: '@one.png' })],
      ['another', told({ picture: '@two.png', tool: 'mcp' })],
      ['offered, once', async (s) => s.settle(300), 'Settings › Integrations'],
      ['nothing between', drawn(0)],
      ['nothing ran', hooked('')],
      ['the last', '\x17v', 'Attach to'],
      ['is the second', async (s) => s.viewing('two.png')],
      ['before it', 'n'],
      ['is the first', async (s) => s.viewing('one.png')],
      ['remark', ' '],
      ['typed', 'first'],
      ['kept', '\r'],
      ['the other one', 'p', '1/2'],
      ['remark there', ' '],
      ['typed there', 'second'],
      ['dropped', ESC],
      ['put back', ' '],
      ['typed again', 'third'],
      ['closed', '\r', 'third'],
      ['and left', ESC],
      ['remembered', '\x17v', 'third'],
      ['both sent', '\r'],
      [
        'each with its own',
        async (s) => {
          await s.settle(900)
          s.pasted(
            /comment-[-\d]+\.png$/,
            /comment-[-\d]+\.png$/,
            /^ Image 1, by the numbers drawn on it: \(1\) (first|third)\. Image 2, by the numbers drawn on it: \(1\) (first|third)\.$/
          )
        },
      ],
      ['gallery', '\x17g', 'assistant'],
      ['mine', '\t', 'mine'],
      ['theirs', '\t', 'from assistants'],
      ['looked at', 'v', 'Attach to'],
      ['back in the gallery', ESC, 'from assistants'],
      ['out', ESC],
    ],
  },
}
