#!/bin/sh
# Pictures in panes, for real: aimux in a throwaway home, inside a simulated terminal that draws them.
#   blood build aimux.main -o AIMUX; blood build aimux.outer.main -o OUTER
#   sh release/pictures.sh AIMUX OUTER
# After each step, the cells showing a picture are compared with what a person should see. The picture is 2 by 2
# pixels over 8 by 4 cells: red, green, bLue, yellow. The other tab's one, under the same id, is magenta.
set -u

full() { (cd "$(dirname "$1")" && printf '%s/%s' "$(pwd -P)" "$(basename "$1")"); }
binary=$(full "${1:?usage: pictures.sh AIMUX OUTER}")
outer=$(full "${2:?usage: pictures.sh AIMUX OUTER}")
root=$(cd "$(mktemp -d /tmp/axp.XXXXXX)" && pwd -P)
mkdir -p "$root/home" "$root/run" "$root/work" "$root/bin"
cp "$binary" "$root/bin/aimux"
binary=$root/bin/aimux
failed=0

# No assistant is to be found from here: a real one would be started by the split, and take our keys for answers.
clean() { env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin HOME="$root/home" XDG_RUNTIME_DIR="$root/run" AIMUX_PROFILE=pictures SHELL=/bin/sh PS1='$ ' TERM=xterm-256color COLORTERM=truecolor LANG=en_US.UTF-8 "$@"; }
aimux() { (cd "$root/work" && clean "$binary" "$@"); }
# Ours alone: only processes of our own copy are taken down, by the PIDs found when they were started.
note() { ps -A -o pid= -o command= | awk -v b="$binary" '$2 == b { print $1 }' >>"$root/pids"; }
finish() {
  note
  for pid in $(sort -u "$root/pids"); do kill "$pid" 2>/dev/null || :; done
  sleep 1
  for pid in $(sort -u "$root/pids"); do kill -9 "$pid" 2>/dev/null || :; done
  rm -rf "$root"
}
trap finish EXIT
trap 'exit 130' INT TERM

# Draws: `draw a` places a picture, `draw u` writes placeholders, `draw m` places the magenta one, `draw c` clears.
cat >"$root/draw" <<'EOF'
e=$(printf '\033'); p=$(printf '\364\216\273\256')
case $1 in
a) printf '%s_Ga=T,i=7,f=24,s=2,v=2,c=8,r=4,q=2;/wAAAP8AAAD///8A%s\\\n' "$e" "$e" ;;
m) printf '%s_Ga=T,i=7,f=24,s=1,v=1,c=8,r=4,q=2;/wD/%s\\\n' "$e" "$e" ;;
c) printf '%s_Ga=d,d=A,q=2;%s\\' "$e" "$e" ;;
u) printf '%s_Ga=T,U=1,i=9,f=24,s=2,v=2,c=8,r=4,p=1,q=2;/wAAAP8AAAD///8A%s\\' "$e" "$e"
   for r in '\314\205' '\314\215' '\314\216' '\314\220'; do
     printf "%s[38;5;9m%s$r%s%s%s%s%s%s%s%s[0m\n" "$e" "$p" "$p" "$p" "$p" "$p" "$p" "$p" "$p" "$e"
   done ;;
esac
EOF

# Runs the UI for a script on stdin; what the simulator prints goes to `seen`.
ui() {
  cat >"$root/script"
  (cd "$root/work" && clean "$outer" 100 30 ${deaf:-} --log "$root/log" "$binary" <"$root/script" >"$root/seen") &
  job=$!
  n=0
  while kill -0 "$job" 2>/dev/null && [ "$n" -lt 250 ]; do sleep 0.2; n=$((n + 1)); done
  note
  kill "$job" 2>/dev/null && echo "the UI had to be stopped" >&2
  wait "$job" 2>/dev/null
}

# The cells that show a picture after `say LABEL` and `look`: each run as LETTERSxROWS@COL, from the top.
cells() {
  awk -v want="$1" '
    $0 == "== " want { on = 1; next } /^==/ { on = 0 }
    on && /^[.A-Z]+$/ && length($0) > 50 && /[A-Z]/ {
      line = $0; col = 1; row = ""
      while (match(line, /[A-Z]+/)) { row = row " " substr(line, RSTART, RLENGTH) "@" (col + RSTART - 1); col += RSTART + RLENGTH - 1; line = substr(line, RSTART + RLENGTH) }
      if (row == last) { n++ } else { if (last != "") out = out last "x" n; last = row; n = 1 }
    }
    END { if (last != "") out = out last "x" n; sub(/^ /, "", out); print out }' "$root/seen"
}
is() {
  got=$(cells "$1")
  if [ "$got" = "$2" ]; then echo "ok   $1"; else failed=1; printf 'FAILED %s\n  want %s\n  got  %s\n' "$1" "$2" "$got"; fi
}
# A step, and a picture of it.
look() { printf 'wait %s\nsay == %s\nlook\n' "${2:-500}" "$1"; }
run() { printf 'type sh %s/draw %s\\r\n' "$root" "$1"; }
tab() { aimux tab create --project "$1" --assistant terminal --command /bin/sh --cwd "$root/work" >/dev/null; }

# The shortcut would be the whole system's, and the user's own.
shot='iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAAQklEQVR42u3PsQkAMADDsPz/dPpDIUOLwLtRmkxLHw8AAAAAAAAAAAAAAADgW8D60GYaAAAAAAAAAAAAAAAAAMBlB1LcdDUDtxGcAAAAAElFTkSuQmCC'
# A capture of the user's own: the same four colours, as large as a screen.
mkdir -p "$root/home/.config/aimux/pictures" "$root/shots"
printf '[captures]\nshortcut = ""\nfolder = "%s"\n' "$root/shots" >"$root/home/.config/aimux/pictures/aimux.toml"
printf '%s' "$shot" | base64 -d >"$root/shots/Screenshot 2026.png"

# The one made last is the one that opens.
aimux project create two >/dev/null
aimux project create one >/dev/null
tab one
tab one
note

{
  echo 'wait 1500'; echo 'type i'; echo 'wait 200'
  run a; look placed 900
  echo 'say == quiet'; echo 'traffic'; echo 'wait 1500'; echo 'say == quiet-after'; echo 'traffic'
  echo 'type echo a; echo b\r'; look 'text below leaves it'
  echo 'type clear; seq 21\r'; look 'cleared away'
  run a; look 'at the bottom'
  echo 'type seq 2\r'; look 'scrolled by lines'
  echo 'type seq 19\r'; look 'cut by the top'
  echo 'type seq 9\r'; look 'scrolled out'
  echo 'type \e[<64;50;12M\e[<64;50;12M\e[<64;50;12M\e[<64;50;12M\e[<64;50;12M\e[<64;50;12M\e[<64;50;12M\e[<64;50;12M\e[<64;50;12M'; look 'back in the scrollback'
  echo 'type \e[<65;50;12M\e[<65;50;12M\e[<65;50;12M\e[<65;50;12M\e[<65;50;12M\e[<65;50;12M\e[<65;50;12M\e[<65;50;12M\e[<65;50;12M'; look 'and down again'
  echo 'type clear\r'; run a; look 'before the window' 800
  echo 'type \x1a'; echo 'wait 200'; echo 'type ?'; look 'under a window'
  echo 'type \e'; look 'after the window'
  echo 'type \x02'; look 'sidebar hidden'
  echo 'type \x02'; look 'sidebar back'
  echo 'type l'; look 'the other tab'
  echo 'type i'; run m; look 'its own picture under the same id' 800
  echo 'type \x1a'; echo 'wait 100'; echo 'type h'; look 'the first again'
  echo 'size 60 14'; look 'smaller'
  echo 'size 100 30'; look 'as before'
  echo 'type i'; echo 'type \x17|'; look 'asking what to split with' 900
  echo 'type Terminal'; echo 'wait 300'; echo 'type \r'; echo 'wait 900'; run m; look 'split' 900
  echo 'type \x1a'; echo 'wait 200'; echo 'type \x14'; look 'choosing a theme'; echo 'type \e[B'; echo 'wait 300'; echo 'type \e'; look 'theme put back'
  echo 'type i'; echo 'type \x17v'; look 'under a toast' 700; echo 'wait 6000'; look 'the toast left'; echo 'type \x1a'; echo 'wait 200'
  echo 'type \x14'; echo 'wait 300'; echo 'type \e[B\e[B'; echo 'wait 300'; echo 'type \r'; look 'another theme' 900
  echo 'type i'; echo 'type \x17g'; echo 'wait 1500'; echo 'type v'; look 'large' 1500
  echo 'type  '; echo 'wait 200'; echo 'type x\r'; look 'with a mark'; echo 'type \e'; echo 'wait 500'; echo 'type \e'; echo 'wait 200'; echo 'type \x1a'; look 'closed again' 800
  echo 'type \x07'; echo 'wait 300'; echo 'type two'; echo 'wait 300'; echo 'type \r'; look 'another project' 900
  echo 'type \x07'; echo 'wait 300'; echo 'type one'; echo 'wait 300'; echo 'type \r'; look 'and back' 900
  echo 'say == bill'; echo 'pictures'
  echo 'type \x03'; echo 'wait 900'; echo 'say == left'; echo 'pictures'
} | ui
cp "$root/seen" "$root/seen1"
aimux restart-daemon >/dev/null; note
{
  echo 'wait 2000'; look 'after a new interface and a new daemon'
  echo 'type i'; echo 'type clear\r'; run u; look 'placeholders' 900
  echo 'type seq 19\r'; look 'placeholders cut'
  echo 'type clear\r'; run c; look 'deleted'
} | ui
cp "$root/seen" "$root/seen2"
deaf=--deaf
{ echo 'wait 2000'; echo 'type i'; run a; run u; look 'deaf' 900; echo 'say == asked'; echo 'traffic'; } | ui
cp "$root/seen" "$root/seen3"
cat "$root/seen1" "$root/seen2" "$root/seen3" >"$root/seen"

all='RRRRGGGG@30x2 LLLLYYYY@30x2'
both='RRRRGGGG@30 MMMMMMMM@66x2 LLLLYYYY@30 MMMMMMMM@66x2'
for label in placed 'text below leaves it' 'scrolled by lines' 'back in the scrollback' 'before the window' 'after the window' 'sidebar back' 'the first again' smaller 'as before'; do is "$label" "$all"; done
is 'cut by the top' 'LLLLYYYY@30x1'
is 'scrolled out' ''
is 'and down again' ''
# A dialog puts what is behind it in the shade, and pictures away.
is 'under a window' ''
is 'sidebar hidden' 'RRRRGGGG@2x2 LLLLYYYY@2x2'
is 'the other tab' ''
is 'its own picture under the same id' 'MMMMMMMM@30x4'
is 'asking what to split with' ''
is split "$both"
is 'theme put back' "$both"
is 'under a toast' 'RRRRGGGG@30x1 RRRRGGGG@30 MMMMMMMM@66x1 LLLLYYYY@30 MMMMMMMM@66x2'
r=RRRRRRRRRRRRRRRRRRRRRRRRRRR g=GGGGGGGGGGGGGGGGGGGGGGGGGGG l=LLLLLLLLLLLLLLLLLLLLLLLLLLL y=YYYYYYYYYYYYYYYYYYYYYYYYYYY
is large "$r$g@24x8 $l@24 ${y%Y}@52x1 $l$y@24x8"
is 'with a mark' "$r$g@24x8 ${l%L}@24 ${y%YY}@53x1 $l$y@24x8"
is 'the toast left' "$both"
is 'another theme' "$both"
is 'closed again' "$both"
is 'another project' ''
is 'and back' "$both"
is 'after a new interface and a new daemon' "$both"
is placeholders 'RRRRGGGG@30 RRRRGGGG@66x2 LLLLYYYY@30 LLLLYYYY@66x2'
is 'placeholders cut' 'RRRRGGGG@66x2 RRRRGGGG@30 LLLLYYYY@66x2 LLLLYYYY@30x2'
is deleted "$all"
is deaf ''
# The lines printed after a `say`.
says() {
  got=$(awk -v want="$1" '$0 == "== " want { on = 1; next } /^==/ { on = 0 } on' "$root/seen" | grep -v '^$')
  case $got in $2) echo "ok   $1" ;; *) failed=1; printf 'FAILED %s\n  want %s\n  got  %s\n' "$1" "$2" "$got" ;; esac
}
says quiet '*sent 1 placed 1 *'
says quiet-after 'bytes 0 *'
says left none
says asked '*sent 0 placed 0 deleted 0'
exit $failed
