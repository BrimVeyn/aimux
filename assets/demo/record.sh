#!/bin/sh
# Records the media of the README and of docs/, with made-up projects and a scripted assistant.
#   sh assets/demo/record.sh [demo|shots|marks]…    all three, unless told which
# `AIMUX` and `OUTER` name builds to use instead of building this checkout's `aimux.main` and `aimux.outer.main`.
# Needs vhs, ttyd, ffmpeg and FiraCode Nerd Font Mono, and Chrome for `marks`. Everything runs in a home of its own, which no real project,
# account or assistant can be seen from, and which goes afterwards.
set -eu

here=$(cd "$(dirname "$0")" && pwd -P)
repo=$(cd "$here/../.." && pwd -P)
# Each begins with projects nobody has touched.
if [ $# -ne 1 ]; then
  [ $# -gt 0 ] || set -- demo shots marks
  for each in "$@"; do sh "$here/record.sh" "$each"; done
  exit
fi

# This path is on the screen: short, and the same on every machine.
root=/tmp/aimux-demo
if ! mkdir "$root"; then echo "Another recording is under way, or left $root behind." >&2; exit 1; fi
root=$(cd "$root" && pwd -P)
binary=$root/bin/aimux
mkdir -p "$root/bin" "$root/home/.config/aimux/demo" "$root/run" "$root/out" "$root/page" "$root/shots"
cp "$here/shop.html" "$root/page/index.html"

ours() { ps -A -o pid= -o command= | awk -v b="$binary" -v a="$root/bin/claude" '$2 == b || $3 == a { print $1 }'; }
finish() {
  for pid in $(ours); do kill "$pid" 2>/dev/null || :; done
  sleep 1
  for pid in $(ours); do kill -9 "$pid" 2>/dev/null || :; done
  rm -rf "$root"
}
trap finish EXIT
trap 'exit 130' INT TERM

if [ -n "${AIMUX:-}" ]; then cp "$AIMUX" "$binary"; else (cd "$repo" && blood build aimux.main --release -o "$binary"); fi
cp "$here/agent.py" "$root/bin/claude"
chmod +x "$root/bin/claude"

# Nothing of the machine but the system's own programs.
cat >"$root/clean" <<END
#!/bin/sh
exec env -i PATH=$root/bin:/usr/bin:/bin:/usr/sbin:/sbin HOME=$root/home XDG_RUNTIME_DIR=$root/run SHELL=/bin/sh \\
  AIMUX_PROFILE=demo AIMUX_DISABLE_UPDATE_CHECK=1 AIMUX_NO_COMPLETION_INSTALL=1 GIT_CONFIG_NOSYSTEM=1 \\
  TERM=xterm-256color COLORTERM=truecolor LANG=en_US.UTF-8 "\$@"
END
chmod +x "$root/clean"
aimux() { "$root/clean" "$binary" "$@"; }

cat >"$root/home/.gitconfig" <<'END'
[user]
	name = Ada Moss
	email = ada@example.com
[init]
	defaultBranch = main
END
# The shortcut would be the whole system's, and the user's own.
cat >"$root/home/.config/aimux/demo/aimux.toml" <<END
[captures]
shortcut = ""
folder = "$root/shots"
offer = false
[auto_rename]
settle_ms = 0
END
cat >"$root/home/.config/aimux/demo/aimux.json" <<'END'
{
  "version": 2,
  "themeId": "catppuccin-frappe",
  "projectBarVisible": true,
  "sidebar": { "visible": true, "width": 32 },
  "settings": { "statusBar.separator": "slant" }
}
END

now=$(date +%s)
# commit HOURS_AGO AUTHOR MESSAGE, in the current repository.
commit() {
  at=$((now - $1 * 3600))
  mail=$(printf '%s' "${2%% *}" | tr '[:upper:]' '[:lower:]')@example.com
  git() { "$root/clean" git "$@"; }
  git add -A
  "$root/clean" env GIT_AUTHOR_DATE="$at +0000" GIT_COMMITTER_DATE="$at +0000" GIT_AUTHOR_NAME="$2" GIT_AUTHOR_EMAIL="$mail" \
    git commit -qm "$3" --allow-empty
}

mkdir -p "$root/orchard/src" "$root/lighthouse/lighthouse"
cd "$root/orchard"
"$root/clean" git init -q
printf '# Orchard\n\nA small shop for a fruit farm.\n' >README.md
printf '.env\nnode_modules\n' >.gitignore
printf 'PAYMENTS=test\n' >.env
commit 190 "Ada Moss" "chore: start the shop"
cat >src/catalog.ts <<'END'
export interface Product {
  id: string
  name: string
  /** In cents. */
  price: number
  season: 'spring' | 'summer' | 'autumn' | 'winter'
}

export const products: Product[] = [
  { id: 'plum', name: 'Plums, 1 kg', price: 420, season: 'summer' },
  { id: 'quince', name: 'Quinces, 1 kg', price: 510, season: 'autumn' },
  { id: 'cider', name: 'Dry cider, 75 cl', price: 890, season: 'winter' },
]

export function inSeason(season: Product['season']): Product[] {
  return products.filter((p) => p.season === season)
}
END
commit 166 "Jonas Reed" "feat: a catalog by season"
cat >src/cart.ts <<'END'
import type { Product } from './catalog'

export interface Line {
  product: Product
  quantity: number
}

export class Cart {
  private lines: Line[] = []

  add(product: Product, quantity = 1) {
    const line = this.lines.find((l) => l.product.id === product.id)
    if (line) line.quantity += quantity
    else this.lines.push({ product, quantity })
  }

  remove(id: string) {
    this.lines = this.lines.filter((l) => l.product.id !== id)
  }

  /** In cents. */
  total(): number {
    return this.lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0)
  }
}
END
commit 120 "Ada Moss" "feat: a cart that adds up"
"$root/clean" git checkout -qb feat/checkout
cat >src/checkout.ts <<'END'
import { Cart } from './cart'

export function formatPrice(cents: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency }).format(cents / 100)
}

export async function pay(cart: Cart, card: string): Promise<boolean> {
  const answer = await fetch('/api/pay', {
    method: 'POST',
    body: JSON.stringify({ amount: cart.total(), card }),
  })
  return answer.ok
}
END
commit 73 "Jonas Reed" "feat: pay by card"
"$root/clean" git checkout -q main
printf '\nOpen from May to December.\n' >>README.md
commit 60 "Ada Moss" "docs: say when the farm is open"
"$root/clean" env GIT_AUTHOR_DATE="$((now - 172800)) +0000" GIT_COMMITTER_DATE="$((now - 172800)) +0000" git merge -q --no-ff feat/checkout -m "Merge feat/checkout"
"$root/clean" git branch -qd feat/checkout
sed 's/Quinces, 1 kg/Quinces, 1 kg crate/' src/catalog.ts >"$root/new" && mv "$root/new" src/catalog.ts
commit 21 "Jonas Reed" "fix: quinces come in crates"

cd "$root/lighthouse"
"$root/clean" git init -q
printf '# Lighthouse\n\nTide tables for small harbours.\n' >README.md
cat >lighthouse/tides.py <<'END'
from datetime import datetime, timedelta

CYCLE = timedelta(hours=12, minutes=25)


def next_high(last: datetime, now: datetime) -> datetime:
    """The first high tide after `now`."""
    while last <= now:
        last += CYCLE
    return last
END
commit 90 "Ada Moss" "feat: when the next high tide is"

# started PROJECT WORKSPACE TITLE PROMPT: an assistant in a workspace.
field() { sed -n "s/.*\"$1\":\"\([^\"]*\)\".*/\1/p"; }
started() {
  tab=$(aimux tab create --project "$1" --workspace "$2" --assistant claude --title "$3" | field tabId)
  n=0
  until aimux tab snapshot "$tab" --project "$1" --format text | grep -q Scripted || [ $((n += 1)) -gt 60 ]; do sleep 0.5; done
  aimux tab send "$tab" --project "$1" --enter "$4" >/dev/null
}
aimux project create lighthouse --project "$root/lighthouse" >/dev/null
aimux project create orchard --project "$root/orchard" >/dev/null
tides=$(aimux workspace create --project lighthouse --name "Tides across clock changes" --branch fix/tide-clock-change | field id)
prices=$(aimux workspace create --project orchard --name "Round prices once" --branch fix/price-rounding | field id)
started lighthouse "$tides" "Tides across clock changes" "Fix the tide tables on the night the clocks change"
started orchard "$prices" "Round prices once" "Totals are a cent off in some currency, find out why"
aimux tab create --project orchard --assistant terminal --title Shell >/dev/null

cd "$root"
if [ "$1" = marks ]; then
  # What the assistant gets of a picture with comments: vhs draws no pictures, so the simulated terminal takes its place.
  if [ -n "${OUTER:-}" ]; then cp "$OUTER" bin/outer; else (cd "$repo" && blood build aimux.outer.main -o "$root/bin/outer"); fi
  "${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}" --headless=new --user-data-dir="$root/chrome" --no-first-run \
    --use-mock-keychain --hide-scrollbars --window-size=1200,620 --screenshot="$root/shots/Screenshot.png" "file://$root/page/index.html" 2>/dev/null
  ./clean env TERM_PROGRAM=ghostty bin/outer 140 40 bin/aimux <"$here/marks.txt" >out/marks.log
  for made in "$root"/home/.local/state/aimux-demo/captures/comment-*.png; do cp "$made" "$repo/docs/images/marked-picture.png"; chmod 644 "$repo/docs/images/marked-picture.png"; done
  exit
fi
# xterm.js, which vhs records, has no Ctrl+Enter: Ctrl+] stands for it, and aimux gets what Ghostty would send.
cat >start <<'END'
import os, pty, sys
size = os.get_terminal_size()
line = f"stty rows {size.lines} cols {size.columns}; exec {os.getcwd()}/bin/aimux"
pty.spawn(["/bin/sh", "-c", line], stdin_read=lambda fd: os.read(fd, 1024).replace(b"\x1d", b"\x1b[13;5u"))
END
vhs "$here/$1.tape"
if [ "$1" = demo ]; then cp out/demo.gif "$repo/assets/demo.gif"; else cp out/*.png "$repo/docs/images/"; fi
ls -l out
