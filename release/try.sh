#!/bin/sh
# Tries this checkout's aimux beside the installed one, in a profile of its own.
#   release/try.sh [ARGUMENTS]    builds it, then runs it: the UI, or a command
#   release/try.sh --stop         ends its daemon, its terminal manager and its tabs
# The program and the backups go to ~/.local/state/aimux-try, the profile is `try`.
set -eu

here=$(cd "$(dirname "$0")/.." && pwd -P)
dir=$HOME/.local/state/aimux-try
binary=$dir/bin/aimux
PATH=$PATH:$HOME/.blood/bin

# Known by the path of the binary, which no other aimux has.
ours() { ps -A -o pid= -o command= | awk -v b="$binary" '$2 == b { print $1 }'; }

if [ "${1:-}" = --stop ]; then
  for pid in $(ours); do kill "$pid" 2>/dev/null || :; done
  echo "Stopped. To forget it all: rm -r $dir $HOME/.config/aimux/try"
  exit 0
fi

mkdir -p "$dir/bin" "$dir/share/aimux" "$dir/backup"
# Every profile shares these three files, so they are copied before the first run.
for name in usage-history usage-counters worktree-colors; do
  file=$HOME/.config/aimux/$name.json
  if [ -f "$file" ] && [ ! -f "$dir/backup/$name.json" ]; then cp -p "$file" "$dir/backup/"; fi
done

# Built beside and renamed, so a running one keeps its file.
(cd "$here" && blood build aimux.main --release -o "$dir/bin/.new" >"$dir/build.log" 2>&1) ||
  { cat "$dir/build.log" >&2; exit 1; }
mv -f "$dir/bin/.new" "$binary"
for part in sounds sprites; do
  if [ -d "$here/assets/$part" ]; then cp -R "$here/assets/$part" "$dir/share/aimux/"; fi
done
rm -rf "$dir/share/aimux/extension"
cp -R "$here/extension" "$dir/share/aimux/extension"

unset AIMUX_RUNTIME_PROFILE AIMUX_HOOK_URL AIMUX_HOOK_URL_FILE AIMUX_PANE_ID AIMUX_TERM_COLORS
export AIMUX_PROFILE=try AIMUX_NO_COMPLETION_INSTALL=1 PATH="$dir/bin:$PATH"
exec "$binary" "$@"
