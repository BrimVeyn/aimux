import { pairing } from './aimux.js'

// The secret is for the extension's own pages, not for what it runs in web pages.
chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })

const MARGIN = 12
const MOST = 1600

chrome.action.onClicked.addListener(async (tab) => {
  if (!(await pairing())) return chrome.runtime.openOptionsPage()
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['pick.js'] })
  } catch {
    // The browser's own pages and its shop let nobody in.
    await chrome.action.setBadgeText({ tabId: tab.id, text: '×' })
    await chrome.action.setTitle({ tabId: tab.id, title: 'Elements of this page cannot be picked' })
  }
})

chrome.runtime.onMessage.addListener((message, sender) => {
  if (sender.id !== chrome.runtime.id || !sender.tab || sender.frameId !== 0 || !message?.picked) return
  receive(message.picked, sender.tab).catch((e) => console.error(e))
})

async function receive({ page, rect }, tab) {
  // Where the page is, from the browser and not from the page.
  page.url = tab.url ?? page.url
  const image = await crop(tab.windowId, rect).catch(() => '')
  const [found] = await chrome.scripting
    .executeScript({ target: { tabId: tab.id }, world: 'MAIN', func: sourceOf, args: [page.selector] })
    .catch(() => [])
  const made = found?.result
  if (made && typeof made === 'object') {
    if (typeof made.component === 'string') page.component = made.component.slice(0, 200)
    if (typeof made.source === 'string') page.source = made.source.slice(0, 400)
  }
  const id = crypto.randomUUID()
  await chrome.storage.session.set({ [id]: { page, image } })
  await chrome.windows.create({ url: `send.html#${id}`, type: 'popup', width: 460, height: 560 })
}

async function crop(windowId, rect) {
  const shot = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' })
  const raw = atob(shot.slice(shot.indexOf(',') + 1))
  const all = await createImageBitmap(new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], { type: 'image/png' }))
  const scale = all.width / rect.across
  const left = Math.max(0, Math.floor((rect.left - MARGIN) * scale))
  const top = Math.max(0, Math.floor((rect.top - MARGIN) * scale))
  const right = Math.min(all.width, Math.ceil((rect.left + rect.width + MARGIN) * scale))
  const bottom = Math.min(all.height, Math.ceil((rect.top + rect.height + MARGIN) * scale))
  if (!(right > left && bottom > top)) return ''
  const less = Math.min(1, MOST / Math.max(right - left, bottom - top))
  const canvas = new OffscreenCanvas(Math.max(1, Math.round((right - left) * less)), Math.max(1, Math.round((bottom - top) * less)))
  canvas.getContext('2d').drawImage(all, left, top, right - left, bottom - top, 0, 0, canvas.width, canvas.height)
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
  let text = ''
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return btoa(text)
}

// Runs among the page's own scripts, where frameworks keep what they know in development. Whatever it
// answers is the page's word.
function sourceOf(selector) {
  const text = (v) => (typeof v === 'string' ? v.slice(0, 400) : '')
  const e = document.querySelector(selector)
  if (!e) return null
  const place = (file, line, column) => (text(file) ? text(file) + (Number(line) ? `:${Number(line)}` : '') + (Number(column) ? `:${Number(column)}` : '') : '')
  const nameOf = (t) => text(t?.displayName) || text(t?.name) || text(t?.render?.name) || text(t?.type?.name)
  try {
    for (let n = e; n; n = n.parentElement) {
      const key = Object.keys(n).find((k) => k.startsWith('__reactFiber$'))
      if (key) {
        const names = []
        let source = ''
        for (let f = n[key], i = 0; f && i < 60 && (names.length < 3 || !source); f = f.return, i++) {
          if (typeof f.type !== 'string' && nameOf(f.type) && names.length < 3) names.push(nameOf(f.type))
          if (!source && f._debugSource) source = place(f._debugSource.fileName, f._debugSource.lineNumber, f._debugSource.columnNumber)
          // React 19 keeps the stack of the call instead; its lines are those of the served file.
          if (!source && f._debugStack) {
            for (const line of String(f._debugStack.stack ?? '').split('\n').slice(1)) {
              const m = /(https?:\/\/[^\s)]+?):(\d+):(\d+)\)?$/.exec(line)
              if (!m || /node_modules|react-dom|jsx-(dev-)?runtime|\/chunk-/.test(m[1])) continue
              source = `${place(m[1].replace(/\?.*$/, ''), m[2], m[3])} (as served)`
              break
            }
          }
        }
        return { component: names.join(' in '), source }
      }
      const vue = n.__vueParentComponent
      if (vue) {
        const inspected = n.getAttribute('data-v-inspector')
        return { component: text(vue.type?.name) || text(vue.type?.__name) || text(vue.type?.__file).split('/').pop().replace(/\.vue$/, ''), source: text(inspected) || text(vue.type?.__file) }
      }
      if (n.__vue__) return { component: text(n.__vue__.$options?.name), source: text(n.__vue__.$options?.__file) }
      const svelte = n.__svelte_meta?.loc
      if (svelte) return { component: '', source: place(svelte.file, svelte.line, svelte.column ?? svelte.char) }
    }
  } catch {
    // A page may have put anything there.
  }
  return null
}
