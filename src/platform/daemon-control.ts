import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

import { getIpcDaemonSocketPath, getTerminalManagerSocketPath } from '../daemon/runtime-paths'
import { logDebug } from '../debug/input-log'

const ENTRY_POINT = resolve(import.meta.dir, '..', 'index.tsx')

export async function findSocketProcessPid(socketPath: string): Promise<number | null> {
  try {
    const proc = Bun.spawn(['lsof', '-t', socketPath], { stderr: 'ignore', stdout: 'pipe' })
    const text = await new Response(proc.stdout).text()
    const pid = parseInt(text.trim(), 10)
    return Number.isFinite(pid) ? pid : null
  } catch (error) {
    logDebug('platform.daemon.findPidError', {
      error: error instanceof Error ? error.message : String(error),
      socketPath,
    })
    return null
  }
}

export async function findIpcDaemonPid(): Promise<number | null> {
  return findSocketProcessPid(getIpcDaemonSocketPath())
}

export async function findTerminalManagerPid(): Promise<number | null> {
  return findSocketProcessPid(getTerminalManagerSocketPath())
}

export async function killProcess(pid: number): Promise<void> {
  process.kill(pid, 'SIGTERM')

  const deadline = Date.now() + 3_000
  while (Date.now() < deadline) {
    try {
      process.kill(pid, 0)
    } catch {
      return
    }
    await Bun.sleep(50)
  }

  try {
    process.kill(pid, 'SIGKILL')
  } catch {
    // already gone
  }
}

async function waitForSocket(socketPath: string): Promise<boolean> {
  const deadline = Date.now() + 2_000
  while (Date.now() < deadline) {
    if (existsSync(socketPath)) {
      return true
    }
    await Bun.sleep(50)
  }

  return false
}

/**
 * Re-run this same aimux with another subcommand, detached and unwatched.
 *
 * The entrypoint is resolved from this module rather than `process.argv`, which
 * points at whatever wrapper or shim launched us.
 */
export function spawnDetachedCommand(command: string): void {
  spawnDetached([process.execPath, 'run', ENTRY_POINT, command])
}

function spawnDetached(argv: string[]): void {
  Bun.spawn(argv, {
    detached: true,
    stderr: 'ignore',
    stdin: 'ignore',
    stdout: 'ignore',
  }).unref()
}

async function spawnDetachedProcess(command: 'daemon' | 'terminal-manager', socketPath: string) {
  spawnDetachedCommand(command)
  return waitForSocket(socketPath)
}

export async function spawnDetachedDaemon(): Promise<boolean> {
  return spawnDetachedProcess('daemon', getIpcDaemonSocketPath())
}

export async function spawnDetachedIpcDaemon(): Promise<boolean> {
  return spawnDetachedDaemon()
}

/** `AIMUX_TM_BIN` runs the native terminal manager (see `blood/README.md`) in place of this one. */
export async function spawnDetachedTerminalManager(): Promise<boolean> {
  const native = process.env.AIMUX_TM_BIN
  if (native !== undefined && native !== '') {
    spawnDetached([native, 'terminal-manager'])
    return waitForSocket(getTerminalManagerSocketPath())
  }
  return spawnDetachedProcess('terminal-manager', getTerminalManagerSocketPath())
}

/**
 * Spawn the daemon as a hot-reexec successor. Identical to the fresh spawn
 * at the OS level — the new daemon detects the handoff file written by the
 * predecessor and adopts the reexec path itself
 * (`consumeDaemonHandoff()` in src/daemon/daemon.ts). The wrapper exists so
 * the call site reads intent ("we're swapping the daemon binary") rather
 * than reuse of the fresh-boot spawner, and so a future SCM_RIGHTS variant
 * (Ring 4) has a place to slot in.
 */
export async function spawnDaemonReexec(): Promise<boolean> {
  logDebug('platform.daemon.spawnReexec', { socketPath: getIpcDaemonSocketPath() })
  return spawnDetachedDaemon()
}
