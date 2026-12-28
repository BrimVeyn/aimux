// Runs among the page's own scripts, where frameworks keep what they know in development. Whatever it
// answers is the page's word. aimux's own live page runs it too (src/live), so it stands on its own: no imports, and
// nothing outside this one function.
export function sourceOf(selector) {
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
