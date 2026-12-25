#!/bin/sh
# Runs a built aimux for real: a daemon, a terminal manager and a shell in a tab, in a throwaway home.
#   release/smoke.sh BINARY
# Needs nothing but a POSIX shell, so it runs on every platform a release is built for.
set -eu

binary=${1:?usage: smoke.sh BINARY}
binary=$(cd "$(dirname "$binary")" && pwd -P)/$(basename "$binary")
# Short, because a Unix socket path has about 100 bytes; resolved, because /tmp is a link on macOS.
root=$(cd "$(mktemp -d /tmp/axs.XXXXXX)" && pwd -P)
mkdir -p "$root/home" "$root/run" "$root/work" "$root/bin"
# A copy of our own: its path tells our processes from those of any other aimux, which we would stop.
cp "$binary" "$root/bin/aimux"
binary=$root/bin/aimux

aimux() {
  (cd "$root/work" && env -i PATH="$PATH" HOME="$root/home" XDG_RUNTIME_DIR="$root/run" \
    AIMUX_PROFILE=smoke SHELL=/bin/sh TERM=xterm-256color "$binary" "$@")
}

# What we started is known by its command line: our copy of the binary.
ours() { ps -A -o pid= -o command= | awk -v b="$binary" '$2 == b && ($3 == "daemon" || $3 == "terminal-manager") { print $1 }'; }

finish() {
  code=$?
  for pid in $(ours); do kill "$pid" 2>/dev/null || :; done
  sleep 1
  for pid in $(ours); do kill -9 "$pid" 2>/dev/null || :; done
  rm -rf "$root"
  exit "$code"
}
trap finish EXIT
trap 'exit 130' INT TERM

fail() { printf 'FAILED: %s\n' "$1" >&2; [ -z "${2:-}" ] || printf '%s\n' "$2" >&2; exit 1; }
ok() { printf 'ok   %s\n' "$1"; }

# Waits for a screen to show a text.
shows() {
  tries=0
  while [ "$tries" -lt 100 ]; do
    seen=$(aimux tab snapshot --project smoke "$tab" 2>&1) || :
    case $seen in *"$1"*) return 0 ;; esac
    tries=$((tries + 1))
    sleep 0.1
  done
  fail "the screen never showed '$1'" "$seen"
}

pid_of() { ps -A -o pid= -o command= | awk -v b="$binary" -v c="$1" '$2 == b && $3 == c { print $1; exit }'; }

version=$(aimux version) || fail "it does not start"
ok "$version"
aimux --help >/dev/null || fail "--help"
report=$(aimux doctor) || :
case $report in *"OK   platform"*) ok "doctor" ;; *) fail "doctor" "$report" ;; esac

aimux project create smoke >/dev/null || fail "project create"
made=$(aimux tab create --project smoke --assistant terminal --command /bin/sh --cwd "$root/work") || fail "tab create" "$made"
tab=$(printf '%s' "$made" | sed -n 's/.*"tabId":"\([^"]*\)".*/\1/p')
[ -n "$tab" ] || fail "tab create gave no tabId" "$made"
ok "a tab starts"

aimux tab send --enter --project smoke "$tab" 'echo sum-$((40+2)); test -t 0 && echo is-a-tty' >/dev/null
shows sum-42
shows is-a-tty
ok "it runs what is typed, on a terminal"

daemon=$(pid_of daemon)
manager=$(pid_of terminal-manager)
[ -n "$daemon" ] && [ -n "$manager" ] || fail "no daemon or no terminal manager"
said=$(aimux restart-daemon) || fail "restart-daemon" "$said"
case $said in *"pid $daemon"*) ;; *) fail "restart-daemon did not find pid $daemon" "$said" ;; esac
[ "$(pid_of daemon)" != "$daemon" ] || fail "the daemon was not replaced"
[ "$(pid_of terminal-manager)" = "$manager" ] || fail "the terminal manager did not survive"
case $(aimux tab list --project smoke) in *"$tab"*) ;; *) fail "the new daemon does not know the tab" ;; esac
aimux project create other >/dev/null || fail "project create"
said=$(aimux tab snapshot --format text "$tab" 2>&1) || fail "a tab is not found from another project" "$said"
aimux tab send --enter --project smoke "$tab" 'echo still-$((1+1))' >/dev/null
shows still-2
shows sum-42
ok "the tab survives a daemon restart"

aimux tab close --project smoke "$tab" >/dev/null || fail "tab close"
said=$(aimux restart-terminal-manager) || fail "restart-terminal-manager" "$said"
case $said in *"pid $manager"*) ;; *) fail "restart-terminal-manager did not find pid $manager" "$said" ;; esac
ok "the terminal manager restarts"
