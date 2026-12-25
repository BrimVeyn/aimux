#!/usr/bin/env python3
"""The assistant of the demo: it reads a script instead of a model, and says so on its first line.

aimux starts it as `claude`, from the PATH of assets/demo/record.sh and nowhere else. It edits the made-up
repositories for real, so what aimux shows of them, such as the diff or the ready-to-test card, is real too.
"""
import os
import select
import shutil
import signal
import subprocess
import sys
import termios
import time
import tty

GREEN, RED, DIM, BLUE, YELLOW, BOLD, OFF = (f"\033[{n}m" for n in ("32", "31", "2", "34", "33", "1", "0"))

WISHLIST = '''import type { Product } from './catalog'

const KEY = 'orchard.wishlist'

/** What a customer keeps for later, on this device. */
export class Wishlist {
  private items = new Map<string, Product>()

  constructor(private store: Storage = localStorage) {
    for (const item of JSON.parse(store.getItem(KEY) ?? '[]')) this.items.set(item.id, item)
  }

  toggle(product: Product): boolean {
    const added = !this.items.delete(product.id)
    if (added) this.items.set(product.id, product)
    this.store.setItem(KEY, JSON.stringify([...this.items.values()]))
    return added
  }

  has(id: string): boolean {
    return this.items.has(id)
  }
}
'''


def edit(path, *changes):
    with open(path) as f:
        text = f.read()
    for old, new in changes:
        text = text.replace(old, new)
    with open(path, "w") as f:
        f.write(text)


def add_wishlist():
    with open("src/wishlist.ts", "w") as f:
        f.write(WISHLIST)


def use_wishlist():
    edit(
        "src/cart.ts",
        ("import type { Product } from './catalog'\n", "import type { Product } from './catalog'\nimport { Wishlist } from './wishlist'\n"),
        ("  private lines: Line[] = []\n", "  private lines: Line[] = []\n  readonly later = new Wishlist()\n"),
        (
            "  remove(id: string) {\n    this.lines = this.lines.filter((l) => l.product.id !== id)\n  }\n",
            "  remove(id: string) {\n    this.lines = this.lines.filter((line) => line.product.id !== id)\n  }\n\n"
            "  /** Takes a product out of the cart and keeps it for later. */\n  saveForLater(product: Product) {\n"
            "    this.remove(product.id)\n    if (!this.later.has(product.id)) this.later.toggle(product)\n  }\n",
        ),
    )


def serve():
    page = os.path.dirname(os.environ["HOME"]) + "/page"
    quiet = {"stdin": subprocess.DEVNULL, "stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
    return subprocess.Popen([sys.executable, "-m", "http.server", "4173", "--bind", "127.0.0.1", "-d", page], **quiet)


# What it does with a prompt that contains the words: (seconds, line, deed). It ends idle, unless with
# `ask`, which leaves a question open, or `busy`, which never ends.
SCRIPTS = {
    "save": [
        (1.0, "I'll add a wish list beside the cart, kept on the device.", None),
        (0.9, f"{GREEN}●{OFF} {BOLD}Read{OFF} src/cart.ts", None),
        (1.3, f"{GREEN}●{OFF} {BOLD}Write{OFF} src/wishlist.ts {GREEN}+23{OFF}", add_wishlist),
        (1.3, f"{GREEN}●{OFF} {BOLD}Edit{OFF} src/cart.ts {GREEN}+9{OFF} {RED}-1{OFF}", use_wishlist),
        (1.2, f"{GREEN}●{OFF} {BOLD}Run{OFF} npm test {DIM}14 passed{OFF}", None),
        (0.8, f"{GREEN}●{OFF} {BOLD}Run{OFF} npm run dev {DIM}http://localhost:4173{OFF}", serve),
        (0.6, "", None),
        (0.0, "Customers can now move an item from the cart to a wish list.", None),
        (0.0, "It is on http://localhost:4173, and src/cart.ts:24 is where to look first.", None),
    ],
    "currency": [
        (0.0, f"{GREEN}●{OFF} {BOLD}Read{OFF} src/checkout.ts", None),
        (0.0, f"{GREEN}●{OFF} {BOLD}Read{OFF} src/catalog.ts", None),
        (0.0, "", None),
        (0.0, "Prices are whole cents, so rounding only happens in formatPrice().", None),
        (0.0, "", None),
        (0.0, f"{YELLOW}Do you want to round per line, or once on the total?{OFF}", None),
        (0.0, f"{BLUE}❯ 1. Once, on the total{OFF}", None),
        (0.0, "  2. Per line, as on the invoice", "ask"),
    ],
    "tide": [
        (0.0, f"{GREEN}●{OFF} {BOLD}Read{OFF} lighthouse/tides.py", None),
        (0.0, f"{GREEN}●{OFF} {BOLD}Run{OFF} pytest -q {DIM}2 failed, 41 passed{OFF}", None),
        (0.0, "Both failures are on the night the clocks change. Looking at how hours are counted.", "busy"),
    ],
}
NAMES = {
    "save": ("Save items for later", "feat/save-for-later"),
    "currency": ("Round prices once", "fix/price-rounding"),
    "tide": ("Tides across clock changes", "fix/tide-clock-change"),
}


def script_for(text, table):
    for word, value in table.items():
        if word in text.lower():
            return value
    return None


class Agent:
    def __init__(self):
        self.lines, self.typed, self.todo, self.state = [], "", [], "idle"
        self.due, self.began, self.child = 0.0, 0.0, None

    def submit(self, text):
        self.lines += [f"{BOLD}> {text}{OFF}", ""]
        self.todo = list(script_for(text, SCRIPTS) or [(0.5, "This demo has no script for that.", None)])
        self.state, self.began = "working", time.time()
        self.due = self.began + self.todo[0][0]

    def step(self):
        if self.state != "working" or not self.todo or time.time() < self.due:
            return
        _, line, deed = self.todo.pop(0)
        if callable(deed):
            self.child = deed() or self.child
        self.lines.append(line)
        if deed == "ask":
            self.state = "asking"
        elif not self.todo and deed != "busy":
            self.state = "idle"
        self.due = time.time() + (self.todo[0][0] if self.todo else 0)

    def draw(self):
        size = shutil.get_terminal_size()
        rows = [f"{BLUE}▍{OFF}{BOLD}Scripted assistant{OFF} {DIM}no model behind it{OFF}", ""] + self.lines
        foot = []
        if self.state == "working":
            now = time.time()
            foot = ["", f"{YELLOW}{'✶✷✸✹'[int(now * 4) % 4]} Working… {int(now - self.began)}s · esc to interrupt{OFF}"]
        if self.state != "asking":
            foot += [f"{DIM}{'─' * (size.columns - 1)}{OFF}", f"> {self.typed}"]
        keep = size.lines - len(foot)
        rows = rows[-keep:]
        rows += [""] * (keep - len(rows)) + foot
        out = "\r\n".join(f"{r}\033[K" for r in rows)
        sys.stdout.write(f"\033[?2026h\033[H{out}\033[?2026l")
        sys.stdout.flush()

    def read(self):
        for c in os.read(0, 4096).decode(errors="ignore").replace("\033[200~", "").replace("\033[201~", ""):
            if c == "\r" and self.typed.strip():
                text, self.typed = self.typed.strip(), ""
                self.submit(text)
            elif c == "\x7f":
                self.typed = self.typed[:-1]
            elif c.isprintable():
                self.typed += c


def main():
    words = [a for a in sys.argv[1:] if not a.startswith("-")]
    if "-p" in sys.argv:
        prompt = sys.argv[-1]
        title, branch = script_for(prompt.rsplit("\n\n", 1)[-1], NAMES) or ("Demo task", "chore/demo")
        print(f"{title}\n{branch}")
        return
    agent = Agent()
    kept = termios.tcgetattr(0)
    tty.setraw(0)
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    signal.signal(signal.SIGHUP, lambda *_: sys.exit(0))
    sys.stdout.write("\033[?1049h")
    prompt = next((w for w in words if " " in w), None)
    if prompt:
        agent.submit(prompt)
    try:
        while True:
            agent.step()
            agent.draw()
            if select.select([0], [], [], 0.15)[0]:
                agent.read()
    finally:
        if agent.child:
            agent.child.terminate()
        termios.tcsetattr(0, termios.TCSADRAIN, kept)


main()
