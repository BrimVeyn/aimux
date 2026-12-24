// What the comparisons of the screens are made of.
import type { Side } from './ui-side'

const stamp = '2026-01-01T00:00:00.000Z'
const workspace = (id: string, name: string, path: string, more: object = {}): object => ({
  branch: 'main',
  createdAt: stamp,
  createdByAimux: false,
  id,
  name,
  path,
  repoRoot: path,
  source: 'primary',
  updatedAt: stamp,
  ...more,
})
const project = (id: string, name: string, path: string, opened: string): object => ({
  activeWorkspaceId: `${id}-w`,
  createdAt: stamp,
  id,
  lastOpenedAt: opened,
  name,
  projectPath: path,
  projectSnapshot: {
    activeTabId: null,
    savedAt: stamp,
    sidebar: { visible: true, width: 28 },
    tabs: [],
    version: 1,
  },
  updatedAt: stamp,
  workspaces: [workspace(`${id}-w`, 'main', path)],
})
export const catalog = {
  projects: [
    project('p1', 'alpha', '@w', '2026-01-03T00:00:00.000Z'),
    project('p2', 'beta', '@x', '2026-01-02T00:00:00.000Z'),
  ],
  version: 2,
}
export type Step = [name: string, keys: string | ((s: Side) => void | Promise<void>), wait?: string]
export interface Scenario {
  alone?: boolean
  files?: Record<string, unknown>
  bars?: string[]
  /** What git has to say of the project at the end, on our side: a name for it, the question, the answer. */
  git?: [string, string[], string][]
  prepare?: (s: Side) => void
  steps: Step[]
}

export const click = (x: number, y: number, button = 0): string =>
  `\x1b[<${button};${x + 1};${y + 1}M\x1b[<${button};${x + 1};${y + 1}m`

export const start: Step = ['start', (s) => s.start(), 'Prev|Quit']
