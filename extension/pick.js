// Runs in the page, in a world of its own: the page's scripts do not see these variables, and what
// they do to the page's own objects does not reach here. The page can still show anything, and send
// events of its own making, which is why only trusted ones count.
// aimux's own live page runs it as well (src/live). There, `aimuxPicked` is given to this world alone, and hears
// what was picked or that nothing was; in the extension its background does.
;(() => {
  if (globalThis.__aimuxPick) return globalThis.__aimuxPick()
  const get = (proto, name) => Object.getOwnPropertyDescriptor(proto, name).get
  const tagOf = (e) => String(get(Element.prototype, 'localName').call(e))
  const attr = (e, name) => Element.prototype.getAttribute.call(e, name)
  const parentOf = (e) => get(Node.prototype, 'parentElement').call(e)
  const live = globalThis.aimuxPicked
  const cut = (text, most) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, most)

  const host = document.createElement('div')
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none'
  const root = host.attachShadow({ mode: 'closed' })
  const box = document.createElement('div')
  box.style.cssText = 'position:fixed;box-sizing:border-box;border:2px solid #4c8dff;background:#4c8dff33;display:none'
  const tip = document.createElement('div')
  tip.style.cssText = 'position:fixed;font:12px/1.5 ui-monospace,monospace;color:#fff;background:#1b1d22;padding:2px 6px;max-width:60vw;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;display:none'
  root.append(box, tip)
  document.documentElement.append(host)
  let over = null
  // `over` is the parent of what lies under the pointer, which has not moved since.
  let raised = false

  function show(e) {
    over = e
    if (!e) return void (box.style.display = tip.style.display = 'none')
    const r = e.getBoundingClientRect()
    Object.assign(box.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
    tip.textContent = `${tagOf(e)}  ${Math.round(r.width)} × ${Math.round(r.height)}`
    Object.assign(tip.style, { display: 'block', left: `${Math.max(0, r.left)}px`, top: `${r.top > 24 ? r.top - 24 : Math.min(innerHeight - 24, r.bottom + 4)}px` })
  }

  const at = (x, y) => {
    const e = document.elementFromPoint(x, y)
    return e === host ? null : e
  }
  const swallow = (event) => {
    event.preventDefault()
    event.stopImmediatePropagation()
  }
  const move = (event) => {
    if (!event.isTrusted) return
    raised = false
    show(at(event.clientX, event.clientY))
  }
  const press = (event) => {
    if (event.isTrusted) swallow(event)
  }
  const click = (event) => {
    if (!event.isTrusted) return
    swallow(event)
    const e = raised ? over : at(event.clientX, event.clientY)
    stop()
    if (e) take(e)
    else live?.('{}')
  }
  const key = (event) => {
    if (!event.isTrusted) return
    if (event.key === 'Escape') { swallow(event); stop(); live?.('{}') }
    // The element around it, when what is wanted lies under its own contents.
    if (event.key === 'ArrowUp' && over && parentOf(over)) { swallow(event); raised = true; show(parentOf(over)) }
    if (event.key === 'Enter' && over) { swallow(event); const e = over; stop(); take(e) }
  }
  const PRESSES = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'dblclick', 'contextmenu', 'auxclick']

  function stop() {
    removeEventListener('mousemove', move, true)
    removeEventListener('click', click, true)
    removeEventListener('keydown', key, true)
    for (const p of PRESSES) removeEventListener(p, press, true)
    host.remove()
    delete globalThis.__aimuxPick
  }
  addEventListener('mousemove', move, true)
  addEventListener('click', click, true)
  addEventListener('keydown', key, true)
  for (const p of PRESSES) addEventListener(p, press, { capture: true, passive: false })
  // A second press of the button gives up.
  globalThis.__aimuxPick = stop

  // Names that say what something is, and not those a tool makes up anew at each build.
  const lasting = (name) => /^[a-zA-Z][\w-]{1,40}$/.test(name) && !/\d{3,}|^(css|sc|jsx|svelte|emotion)-|__\w{5,}$|^_/.test(name)
  const only = (selector, e) => {
    try {
      const all = document.querySelectorAll(selector)
      return all.length === 1 && all[0] === e
    } catch {
      return false
    }
  }
  function selectorOf(e) {
    const path = []
    for (let n = e; n && n.nodeType === 1 && path.length < 12; n = parentOf(n)) {
      const tag = CSS.escape(tagOf(n))
      const names = []
      for (const a of ['data-testid', 'data-test', 'data-cy', 'name', 'aria-label']) {
        const v = attr(n, a)
        if (v && v.length < 60) names.push(`${tag}[${a}="${CSS.escape(v)}"]`)
      }
      const id = attr(n, 'id')
      if (id && lasting(id)) names.unshift(`#${CSS.escape(id)}`)
      const classes = (attr(n, 'class') ?? '').split(/\s+/).filter(lasting).slice(0, 3)
      if (classes.length > 0) names.push(tag + classes.map((c) => `.${CSS.escape(c)}`).join(''))
      names.push(tag)
      for (const name of names) {
        const whole = [name, ...path].join(' > ')
        if (only(whole, e)) return whole
      }
      const parent = parentOf(n)
      const same = parent ? [...parent.children].filter((c) => tagOf(c) === tagOf(n)) : []
      path.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(n) + 1})` : tag)
      const whole = path.join(' > ')
      if (only(whole, e)) return whole
    }
    return path.join(' > ')
  }

  const ROLES = { a: 'link', button: 'button', select: 'combobox', textarea: 'textbox', img: 'img', nav: 'navigation', main: 'main', header: 'banner', footer: 'contentinfo', h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', ul: 'list', ol: 'list', li: 'listitem', table: 'table', form: 'form', dialog: 'dialog' }
  function roleOf(e) {
    const own = attr(e, 'role')
    if (own) return own
    const tag = tagOf(e)
    if (tag !== 'input') return ROLES[tag] ?? ''
    const type = attr(e, 'type') ?? 'text'
    return { checkbox: 'checkbox', radio: 'radio', range: 'slider', submit: 'button', button: 'button', number: 'spinbutton', search: 'searchbox' }[type] ?? 'textbox'
  }

  const STYLES = ['display', 'position', 'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'text-align', 'margin', 'padding', 'border', 'border-radius', 'box-shadow', 'opacity', 'overflow', 'z-index', 'gap', 'flex-direction', 'align-items', 'justify-content', 'grid-template-columns']
  const PLAIN = new Set(['none', 'normal', 'auto', 'static', 'visible', '0px', '1', 'start', 'rgba(0, 0, 0, 0)', 'row'])
  function stylesOf(e) {
    const s = getComputedStyle(e)
    const boxes = /flex|grid/.test(s.display)
    const out = []
    for (const name of STYLES) {
      if (/^(gap|flex|align|justify|grid)/.test(name) && !boxes) continue
      const v = s.getPropertyValue(name)
      if (v && !PLAIN.has(v) && !v.startsWith('0px none')) out.push(`${name}: ${v}`)
    }
    return out.join('; ')
  }

  function take(e) {
    const r = e.getBoundingClientRect()
    const isField = ['input', 'textarea', 'select'].includes(tagOf(e))
    const page = {
      url: location.href.slice(0, 2000),
      selector: selectorOf(e),
      tag: tagOf(e),
      role: cut(roleOf(e), 60),
      label: cut(attr(e, 'aria-label') ?? attr(e, 'alt') ?? attr(e, 'title') ?? attr(e, 'placeholder'), 200),
      // What was typed in a form is the user's, and stays in the browser.
      text: isField ? '' : cut(e.innerText ?? e.textContent, 300),
      size: `${Math.round(r.width)} × ${Math.round(r.height)} px at ${Math.round(r.left)}, ${Math.round(r.top)}`,
      viewport: `${innerWidth} × ${innerHeight} px, ${devicePixelRatio}x`,
      styles: stylesOf(e).slice(0, 900),
    }
    const rect = { left: r.left, top: r.top, width: r.width, height: r.height, across: innerWidth, down: innerHeight }
    // Two frames, so that the picture does not have the marks in it.
    const tell = () => (live ? live(JSON.stringify({ page, rect })) : chrome.runtime.sendMessage({ picked: { page, rect } }))
    requestAnimationFrame(() => requestAnimationFrame(tell))
  }
})()
