// Taking, offering and attaching pictures and recordings, with a screen and videos made up for it.
import { chmodSync } from 'node:fs'

import { catalog, click, type Scenario, start } from './ui-steps'

const ESC = '\x1b'

export const captures: Record<string, Scenario> = {
  // Taking, offering, choosing and attaching, up to the bytes the assistant gets.
  captures: {
    alone: true,
    prepare: (s) => {
      s.write('aimux-projects.json', catalog)
      s.captures()
    },
    steps: [
      start,
      ['nobody to give it to', '\x17s', 'Kept among'],
      ['new tab', '\x0e'],
      ['claude', '\r', 'I am claude'],
      ['taken', '\x17s'],
      ['handed', async (s) => s.pasted(/\/captures\/capture-[-\d]+\.png$/)],
      ['cancelling', (s) => s.program('screencapture', 'exit 0')],
      ['cancelled', '\x17s'],
      ['nothing', (s) => s.pasted()],
      [
        'refusing',
        (s) => s.program('screencapture', 'echo "could not create image from display" >&2; exit 1'),
      ],
      ['refused', '\x17s', 'Privacy & Security'],
      ['nothing new', '\x17a', 'No new capture'],
      [
        'the system saves one',
        async (s) => {
          await Bun.sleep(2500)
          s.shot(`${s.shots}/Capture d’écran neuve.png`, 'yellow')
        },
        'New screenshot',
      ],
      ['attached', '\x17a'],
      [
        'as dropped',
        async (s) => {
          await s.settle(700)
          s.pasted(`${s.shots.replace(' ', '\\ ')}/Capture\\ d’écran\\ neuve.png`)
        },
      ],
      ['another file', (s) => s.shot(`${s.shots}/holiday.png`, 'pink')],
      ['not offered', async () => Bun.sleep(3500)],
      ['gallery', '\x17g', '1/6'],
      ['pictures', async (s) => s.placed(6, 1200)],
      ['chosen', ' '],
      ['and another', 'll '],
      ['path copied', 'y'],
      ['opened', 'o'],
      ['both attached', '\r'],
      [
        'two pastes',
        async (s) => {
          await s.settle(700)
          s.pasted(/neuve\.png$/, /\.png$/)
        },
      ],
      ['gallery again', '\x17g', '1/6'],
      ['chosen with the mouse', click(50, 10), '1 chosen'],
      ['and not', click(50, 10), '2/6'],
      ['small', async (s) => s.resize(60, 20)],
      ['wide', async (s) => s.resize(160, 45)],
      ['size again', async (s) => s.resize(110, 32)],
      ['one more', click(80, 10), '1 chosen'],
      ['button', click(95, 27)],
      [
        'one paste',
        async (s) => {
          await s.settle(700)
          s.pasted(/\.png$/)
        },
      ],
      ['none left', async (s) => s.placed(0, 100)],
      ['out of insert', '\x1a'],
      ['help', '?', 'Keybindings'],
      ['its keys', 'capture', 'Capture the screen'],
      ['out', ESC],
      ['settings', '\x17,', 'Search settings'],
      ['its settings', '/captures', 'Offer new'],
    ],
  },
  // The system keeps the folder to itself, and the terminal draws nothing.
  nocaptures: {
    alone: true,
    prepare: (s) => {
      s.write('aimux-projects.json', catalog)
      s.captures()
      s.extra = { ...s.extra, TERM: 'xterm-256color', TERM_PROGRAM: 'plain' }
      chmodSync(s.shots, 0)
    },
    steps: [
      start,
      ['told once', async () => Bun.sleep(500), 'are not offered'],
      ['new tab', '\x0e'],
      ['claude', '\r', 'I am claude'],
      ['gallery', '\x17g', 'no captures|Privacy'],
      ['closed', ESC],
      ['taken all the same', '\x17s'],
      [
        'handed',
        async (s) => {
          await s.settle(700)
          s.pasted(/capture-[-\d]+\.png$/)
          chmodSync(s.shots, 0o755)
        },
      ],
      ['a list', '\x17g', 'Screen Recording'],
      ['no pictures', async (s) => s.placed(0, 100)],
      ['down', 'j'],
    ],
  },
  // Recordings of every awkward sort.
  oddfilms: {
    alone: true,
    prepare: (s) => {
      s.write('aimux-projects.json', catalog)
      s.captures()
    },
    steps: [
      start,
      ['new tab', '\x0e'],
      ['claude', '\r', 'I am claude'],
      ['looked at once', async () => Bun.sleep(2500)],
      [
        'tiny',
        (s) => s.film(`${s.shots}/Screen Recording tiny.mov`, 'testsrc2=s=16x16:r=30:d=0.3'),
        'New screen recording',
      ],
      ['tiny frames', '\x17a', 'frame'],
      ['tiny placed', async (s) => s.placed(1, 800)],
      ['tiny closed', ESC],
      [
        'tall',
        (s) =>
          s.film(
            `${s.shots}/Screen Recording tall.mp4`,
            "color=c=black:s=1170x2532:r=60:d=4,drawbox=x=0:y=0:w=1170:h=900:c=green:t=fill:enable='gte(t,1.5)'"
          ),
        'New screen recording',
      ],
      ['tall frames', '\x17a', 'of 3 frames'],
      ['tall placed', async (s) => s.placed(3, 800)],
      ['tall closed', ESC],
      [
        'restless',
        (s) =>
          s.film(
            `${s.shots}/Screen Recording restless.webm`,
            'testsrc2=s=320x240:r=10:d=60',
            '-c:v',
            'libvpx',
            '-deadline',
            'realtime'
          ),
        'New screen recording',
      ],
      ['restless frames', '\x17a', 'of 12 frames'],
      ['restless closed', ESC],
      [
        'sound alone',
        (s) => s.sound(`${s.shots}/Screen Recording sound.mov`),
        'New screen recording',
      ],
      ['nothing to see', '\x17a', 'picture in it'],
    ],
  },
  // A recording made into frames, some dropped, a text added.
  recording: {
    alone: true,
    prepare: (s) => {
      s.write('aimux-projects.json', catalog)
      s.captures()
      for (const f of [
        'Capture d’écran 2026-12-24 à 10.10.54.png',
        'Capture d\'écran it\'s "q" $b.png',
      ])
        s.trash(`${s.shots}/${f}`)
    },
    steps: [
      start,
      ['new tab', '\x0e'],
      ['claude', '\r', 'I am claude'],
      ['gallery', '\x17g', '1/1'],
      ['frames', '\r', 'of 4 frames'],
      ['pictures', async (s) => s.placed(4, 800)],
      ['dropped', 'l '],
      ['typing', 'i'],
      ['typed', 'why is it blue?'],
      ['sent', '\r'],
      [
        'in order, then the text',
        async (s) => {
          await s.settle(900)
          s.pasted(
            /frame-01-at-0\.0s\.jpg$/,
            /frame-03-at-4\.[01]s\.jpg$/,
            /frame-04-at-5\.8s\.jpg$/,
            /^ Screen recording "Screen Recording 2026.mov", 0:0[56]\.\d long\. The 3 images are .*: 1 at 0:00\.0, 2 at 0:04\.[01], 3 at 0:05\.8\. why is it blue\?$/
          )
        },
      ],
      ['a broken one', (s) => s.put('../h/Shots é/Screen Recording broken.mov', 'nonsense')],
      ['offered', async () => Bun.sleep(3500), 'New screen recording'],
      ['not read', '\x17a', 'be read as a recording'],
      ['without ffmpeg', (s) => s.trash(`${s.root}/bin/ffmpeg`)],
      ['gallery two', '\x17g', 'Screen Recording'],
      ['told how', 'l\r', 'not installed'],
    ],
  },
}
