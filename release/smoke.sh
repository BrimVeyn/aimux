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
ours() { ps -A -o pid= -o command= | awk -v b="$binary" '$2 == b && ($3 == "daemon" || $3 == "terminal-manager" || $3 == "live-helper") { print $1 }'; }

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

# The live page's helper, with a made-up browser: one that shows a pixel, asks a question and crashes once.
cat >"$root/bin/made-up-browser" <<'BROWSER'
#!/bin/sh
# Speaks the DevTools protocol on 3 and 4: messages that end with a zero.
say() { printf '%s\0' "$1" >&4; }
event() { say "{\"method\":\"$1\",\"sessionId\":\"s\",\"params\":$2}"; }
crashed=$HOME/crashed
while asked=$(dd bs=65536 count=1 <&3 2>/dev/null | tr '\0' '\n') && [ -n "$asked" ]; do
  printf '%s\n' "$asked" >>"$HOME/asked"
  while IFS= read -r line; do
    id=$(printf '%s' "$line" | sed -n 's/^{"id":\([0-9]*\).*/\1/p')
    case $line in
      *'"Target.createTarget"'*) say "{\"id\":$id,\"result\":{\"targetId\":\"t$id\"}}" ;;
      *'"Target.attachToTarget"'*) say "{\"id\":$id,\"result\":{\"sessionId\":\"s\"}}" ;;
      *'"Page.navigate"'*)
        say "{\"id\":$id,\"sessionId\":\"s\",\"result\":{\"frameId\":\"f\"}}"
        event Page.frameNavigated '{"frame":{"id":"f","url":"http://localhost:5173/"}}'
        ;;
      *'"Page.startScreencast"'*)
        say "{\"id\":$id,\"sessionId\":\"s\",\"result\":{}}"
        event Page.screencastFrame '{"sessionId":1,"data":"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="}'
        if [ ! -e "$crashed" ]; then
          : >"$crashed"
          event Page.javascriptDialogOpening '{"type":"alert","message":"made up"}'
          event Inspector.targetCrashed '{}'
        fi
        ;;
      *'"Browser.getWindowForTarget"'*) say "{\"id\":$id,\"result\":{\"windowId\":7}}" ;;
      *'"Browser.close"'*) exit 0 ;;
      *) say "{\"id\":$id,\"result\":{}}" ;;
    esac
  done <<LINES
$asked
LINES
done
BROWSER
# Fingers that go 37 points down, in the place of `aimux scroll-helper`.
cat >"$root/bin/made-up-fingers" <<'FINGERS'
#!/bin/sh
echo yes
root=${0%/bin/*}
while [ -d "$root" ] && [ ! -e "$root/fingers" ]; do sleep 0.1; done
echo 's 1000000000 0 0 1 0 1 100 100 5'
n=0
while [ "$n" -lt 37 ]; do
  n=$((n + 1))
  sleep 0.05
  echo "s $((1000 + n * 50))000000 0 1 4 0 1 100 100 5"
  [ "$n" -ne 10 ] || : >"$root/on-the-way"
done
while [ -d "$root" ] && [ ! -e "$root/enough" ]; do sleep 0.1; done
FINGERS
chmod +x "$root/bin/made-up-browser" "$root/bin/made-up-fingers"
order="{\"do\":\"open\",\"page\":\"w\",\"program\":\"$root/bin/made-up-browser\",\"url\":\"http://localhost:5173/\",\"width\":400,\"height\":300,\"scale\":1,\"mostWidth\":400,\"mostHeight\":300}"
# It ends with its stdin, as when the interface does.
{
  printf '%s\n' '{"do":"way","way":"file"}' "$order"
  while [ -d "$root" ] && [ ! -e "$root/shown" ]; do sleep 0.1; done
  printf '%s\n' '{"do":"move","page":"w","x":5,"y":5}'
  while [ -d "$root" ] && [ ! -e "$root/fingers" ]; do sleep 0.1; done
  # The terminal has them over the page as well, in rows, while they move.
  while [ -d "$root" ] && [ ! -e "$root/on-the-way" ]; do sleep 0.02; done
  printf '%s\n' '{"do":"wheel","page":"w","x":5,"y":5,"dx":0,"dy":20}'
  while [ -d "$root" ] && [ ! -e "$root/unseen" ]; do sleep 0.1; done
  printf '%s\n' '{"do":"hide","page":"w"}'
  while [ -d "$root" ] && [ ! -e "$root/enough" ]; do sleep 0.1; done
} |
  env -i PATH="$PATH" HOME="$root/home" XDG_RUNTIME_DIR="$root/run" TMPDIR="$root/run" AIMUX_PROFILE=smoke \
    AIMUX_SCROLL_HELPER="$root/bin/made-up-fingers" "$binary" live-helper "$root" >"$root/said" 2>"$root/errors" &
helper=$!
says() {
  tries=0
  while [ "$(grep -c "\"what\":\"$1\"" "$root/said")" -lt "$2" ]; do
    tries=$((tries + 1))
    [ "$tries" -lt 100 ] || fail "the live page never said '$1' $2 time(s)" "$(cat "$root/said" "$root/errors")"
    sleep 0.1
  done
}
says frame 1
# Its number, width, height and place.
picture=$(sed -n 's/.*"left":"[0-9]* [0-9]* [0-9]* \([^"\\]*\).*/\1/p' "$root/said" | head -n 1)
# Its one pixel, as red, green, blue and how solid it is.
[ "$(wc -c <"$picture")" -eq 4 ] || fail "the live page's picture is not at $picture"
says dialog 1
says crashed 1
says frame 2
grep -q '"Page.handleJavaScriptDialog"' "$root/home/asked" || fail "the page's question was never answered"
ok "the live page shows, and opens again after a crash"
: >"$root/shown"
tries=0
until grep -q '"mouseMoved"' "$root/home/asked"; do
  tries=$((tries + 1))
  [ "$tries" -lt 100 ] || fail "the pointer never got to the page"
  sleep 0.1
done
: >"$root/fingers"
turned() { sed -n 's/.*"deltaY":\(-*[0-9.]*\).*/\1/p' "$root/home/asked" | awk '{ n += $1 } END { print n + 0 }'; }
tries=0
until [ "$(turned)" = 37 ]; do
  tries=$((tries + 1))
  [ "$tries" -lt 100 ] || fail "the page went $(turned) and the fingers 37"
  sleep 0.1
done
ok "it goes as far as the fingers"
: >"$root/unseen"
tries=0
until grep -q '"windowState":"minimized"' "$root/home/asked"; do
  tries=$((tries + 1))
  [ "$tries" -lt 100 ] || fail "a page nobody sees keeps its window"
  sleep 0.1
done
: >"$root/enough"
wait "$helper" || fail "the live page's helper ended badly" "$(cat "$root/errors")"
left=$(ps -A -o pid= -o command= | awk -v b="$root/bin/made-up-browser" '$3 == b') || :
[ -z "$left" ] || fail "the live page left its browser" "$left"
[ ! -e "$picture" ] || fail "the live page left its pictures"
ok "and leaves no browser behind"
