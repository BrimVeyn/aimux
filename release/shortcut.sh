#!/bin/sh
# Captures from outside, for real: aimux in a throwaway home inside a simulated terminal, with a fake tool that takes
# the pictures and a fake Claude that shows its prompt. No key is pressed: `aimux capture` goes the way of the key from
# the interface on, and on macOS the helper that holds the key is watched through crashes and handovers.
#   blood build aimux.main -o AIMUX; blood build aimux.outer.main -o OUTER
#   sh release/shortcut.sh AIMUX OUTER
set -u

full() { (cd "$(dirname "$1")" && printf '%s/%s' "$(pwd -P)" "$(basename "$1")"); }
binary=$(full "${1:?usage: shortcut.sh AIMUX OUTER}")
outer=$(full "${2:?usage: shortcut.sh AIMUX OUTER}")
root=$(cd "$(mktemp -d /tmp/axk.XXXXXX)" && pwd -P)
mkdir -p "$root/home" "$root/run" "$root/work" "$root/bin"
cp "$binary" "$root/bin/aimux"
binary=$root/bin/aimux
failed=0
# Nobody presses this by accident, and it is held for seconds.
keys='Control+Option+Shift+Command+F19'

cat >"$root/bin/screencapture" <<EOF
#!/bin/sh
for to; do :; done
echo take >>"$root/taken"
sleep 0.3
printf 'picture' >"\$to"
EOF
cat >"$root/bin/osascript" <<EOF
#!/bin/sh
case "\$*" in *Preflight*) echo true ;; *) shift 6; echo "\$1 | \$2" >>"$root/told" ;; esac
EOF
printf '#!/bin/sh\necho "$3" >>"%s/played"\n' "$root" >"$root/bin/afplay"
printf '#!/bin/sh\nshift 2; echo "$1 | $2" >>"%s/told"\n' "$root" >"$root/bin/notify-send"
for tool in maim gnome-screenshot spectacle; do cp "$root/bin/screencapture" "$root/bin/$tool"; done
# Takes pastes, as Claude does, and says so if anything is ever sent.
printf '#!/bin/sh\nprintf "\\033[?2004h> "\nread -r line\nprintf "\\nSENT\\n"\nsleep 1\n' >"$root/bin/claude"
chmod +x "$root"/bin/*
: >"$root/told"; : >"$root/taken"; : >"$root/pids"

clean() { env -i PATH="$root/bin:/usr/bin:/bin:/usr/sbin:/sbin" HOME="$root/home" XDG_RUNTIME_DIR="$root/run" AIMUX_PROFILE="$profile" AIMUX_DISABLE_UPDATE_CHECK=1 AIMUX_NO_COMPLETION_INSTALL=1 SHELL=/bin/sh PS1='$ ' TERM=xterm-256color LANG=en_US.UTF-8 "$@"; }
aimux() { (cd "$root/work" && clean "$binary" "$@"); }
note() { ps -A -o pid= -o command= | awk -v b="$binary" '$2 == b { print $1 }' >>"$root/pids"; }
helpers() { ps -A -o pid= -o command= | awk -v b="$binary" '$2 == b && $3 == "shortcut-helper" { print $1 }'; }
finish() {
  note
  for pid in $(sort -u "$root/pids"); do kill "$pid" 2>/dev/null || :; done
  sleep 1
  for pid in $(sort -u "$root/pids"); do kill -9 "$pid" 2>/dev/null || :; done
  rm -rf "$root"
}
trap finish EXIT
trap 'exit 130' INT TERM

is() { if [ "$2" = "$3" ]; then echo "ok   $1"; else failed=1; printf 'FAILED %s\n  want %s\n  got  %s\n' "$1" "$3" "$2"; fi; }
# Waits up to 8 seconds for a command to succeed.
soon() { label=$1; shift; n=0; while ! "$@" >/dev/null 2>&1; do n=$((n + 1)); if [ $n -gt 40 ]; then failed=1; echo "FAILED $label"; return 1; fi; sleep 0.2; done; echo "ok   $label"; }
lines() { [ "$(grep -c . "$1")" -eq "$2" ]; }
count() { [ "$(helpers | grep -c .)" -eq "$1" ]; }
told() { tail -n 1 "$root/told"; }
holder() { head -n 1 "$root/home/.local/state/aimux/"shortcut-*.lock; }
holds() { [ "$(holder)" = "$1" ]; }
# The interface of the current profile; its PID goes to `ui`.
open_ui() {
  mkdir -p "$root/home/.config/aimux/$profile"
  printf '[captures]\nshortcut = "%s"\noffer = false\n' "$keys" >"$root/home/.config/aimux/$profile/aimux.toml"
  before=$(ps -A -o pid= -o command= | awk -v b="$binary" '$2 == b && NF == 2 { print $1 }')
  (cd "$root/work" && echo 'wait 50000' | clean "$outer" 100 30 "$binary" >/dev/null 2>&1) &
  n=0; ui=
  while [ -z "$ui" ] && [ $n -lt 40 ]; do
    sleep 0.2; n=$((n + 1))
    ui=$(ps -A -o pid= -o command= | awk -v b="$binary" -v old=" $(echo $before) " '$2 == b && NF == 2 && !index(old, " " $1 " ") { print $1; exit }')
  done
  note
}
shown() { aimux tab snapshot --project one --format text "$1" 2>/dev/null; }
pasted() { [ "$(shown "$agent" | tr -d '\n ' | grep -o 'captures/capture' | grep -c .)" -eq "$1" ]; }
id_of() { sed -n 's/.*"tabId":"\([^"]*\)".*/\1/p'; }

profile=first
is 'no aimux, no capture' "$(aimux capture 2>/dev/null)" '{"error":"aimux is not open","kind":"runtime-error"}'
is 'and the desktop says so' "$(told)" 'No capture | aimux is not open'
: >"$root/told"
aimux project create one >/dev/null
agent=$(aimux tab create --project one --assistant claude --title Fixer --command "$root/bin/claude" --cwd "$root/work" | id_of)
open_ui
first=$ui
if [ "$(uname)" = Darwin ]; then
  soon 'one helper' count 1
  soon 'it has the key' holds first
fi
sleep 1
aimux tab focus --project one "$agent" >/dev/null
sleep 0.5
aimux capture >/dev/null || { failed=1; echo 'FAILED capture'; }
aimux capture >/dev/null 2>&1 && { failed=1; echo 'FAILED two at once'; }
soon 'the picture is in the prompt' pasted 1
has() { grep -qx "$1" "$root/told"; }
soon 'who has it is told' has 'Claude has the capture | Fixer'
soon 'and why the other was not' has 'No capture | an area is already being drawn'
aimux capture >/dev/null; soon 'the next one too' pasted 2
aimux capture >/dev/null; soon 'and the one after' pasted 3
aimux tab create --project one --assistant terminal --command /bin/sh --cwd "$root/work" >"$root/made"
shell=$(id_of <"$root/made")
aimux tab focus --project one "$shell" >/dev/null; sleep 1
aimux capture >/dev/null; soon 'a terminal in front changes nothing' pasted 4
is 'nothing was sent' "$(shown "$agent" | grep -c SENT)" 0
aimux tab send --project one "$agent" bye --enter >/dev/null; sleep 2.5
: >"$root/told"
aimux capture >/dev/null; soon 'without an assistant it is told' lines "$root/told" 1
is 'why' "$(told)" 'Kept among the captures | no assistant is open'
is 'all are kept' "$(ls "$root/home/.local/state/aimux-first/captures" | grep -c .)" "$(grep -c . "$root/taken")"

if [ "$(uname)" = Darwin ]; then
  old=$(helpers); kill -9 "$old"
  back() { new=$(helpers); [ -n "$new" ] && [ "$new" != "$old" ]; }
  soon 'a helper that dies is replaced' back
  note
  profile=second
  aimux project create one >/dev/null
  open_ui
  second=$ui
  soon 'two aimux, two helpers' count 2
  sleep 1
  is 'the first keeps the key' "$(holder)" first
  kill -9 "$first"
  soon 'a UI that crashes leaves no helper' count 1
  soon 'and the other has the key' holds second
  kill "$second"
  soon 'nor does one that is stopped' count 0
fi
exit $failed
