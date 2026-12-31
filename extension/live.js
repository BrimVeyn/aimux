// Runs on aimux's live page, in a world of its own that the page has no way into. It says two things, and only when
// they change: the shape the pointer has here, and how far what is under the wheel can still go.
(() => {
  if (globalThis.__aimuxSees) return;
  globalThis.__aimuxSees = true;
  const tell = (what) => globalThis.aimuxSaw(JSON.stringify(what));
  let shown = '';
  const typed = /^(?:text|search|url|tel|email|password|number|date|time|month|week|datetime-local|)$/;

  const onText = (x, y) => {
    const at = document.caretPositionFromPoint?.(x, y);
    const node = at?.offsetNode;
    if (node?.nodeType !== 3) return false;
    const range = document.createRange();
    range.setStart(node, Math.max(0, at.offset - 1));
    range.setEnd(node, Math.min(node.length, at.offset + 1));
    for (const r of range.getClientRects()) if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top && y <= r.bottom) return true;
    return false;
  };

  // What `auto` comes to: a caret over text and where one types, an arrow elsewhere. Links and the like are in the
  // browser's own style sheet already.
  const shape = (e) => {
    const el = e.composedPath()[0];
    if (!(el instanceof Element)) return 'default';
    const style = getComputedStyle(el);
    const cursor = style.cursor.split(',').pop().trim();
    if (cursor !== 'auto') return cursor;
    if (el.isContentEditable || el.localName === 'textarea' || (el.localName === 'input' && typed.test(el.type))) return 'text';
    return style.userSelect !== 'none' && onText(e.clientX, e.clientY) ? 'text' : 'default';
  };

  const look = (e) => {
    if (!e.isTrusted) return;
    const now = shape(e);
    if (now === shown) return;
    shown = now;
    tell({ cursor: now });
  };
  for (const name of ['mousemove', 'mouseover', 'mouseup']) addEventListener(name, look, { capture: true, passive: true });

  addEventListener('wheel', (e) => {
    if (!e.isTrusted || !e.deltaY) return;
    const room = (el) => [el.scrollTop, el.scrollHeight - el.clientHeight - el.scrollTop];
    for (const el of e.composedPath()) {
      if (!(el instanceof Element) || el === document.scrollingElement) continue;
      const r = room(el);
      if (r[0] + r[1] < 1 || r[e.deltaY < 0 ? 0 : 1] < 1 || !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
      tell({ up: r[0], down: r[1] });
      return;
    }
    const r = document.scrollingElement ? room(document.scrollingElement) : [0, 0];
    tell({ up: r[0], down: r[1] });
  }, { capture: true, passive: true });
})();
