import { ask } from './aimux.js'

const $ = (id) => document.getElementById(id)
const id = location.hash.slice(1)
const picked = (await chrome.storage.session.get(id))[id]

function say(text, bad) {
  $('said').textContent = text
  $('said').className = bad ? 'bad' : ''
}

// What comes from the page is only ever set as text.
if (!picked) {
  say('This element was sent already. Pick it again.', true)
} else {
  const { page, image } = picked
  $('what').textContent = [page.selector, page.component, page.source].filter(Boolean).join('  ·  ')
  if (image) {
    $('image').src = `data:image/png;base64,${image}`
    $('image').hidden = false
  }
  try {
    const { targets } = await ask('/v1/targets', { url: page.url })
    const near = targets.filter((t) => t.near)
    const option = (text, value) => Object.assign(document.createElement('option'), { textContent: text, value })
    if (near.length !== 1) $('tab').append(option(targets.length > 0 ? 'Choose an assistant' : 'No assistant is open', ''))
    for (const t of [...near, ...targets.filter((t) => !t.near)]) {
      $('tab').append(option([t.title || t.assistant, t.branch, t.project].filter(Boolean).join('  ·  '), t.tabId))
    }
    if (near.length === 1) $('tab').value = near[0].tabId
    $('send').disabled = $('tab').value === ''
  } catch (e) {
    say(e.message, true)
  }
  $('tab').onchange = () => ($('send').disabled = $('tab').value === '')
  $('send').onclick = send
  addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !$('send').disabled) send()
    if (e.key === 'Escape') close()
  })
}

async function send() {
  $('send').disabled = true
  try {
    await ask('/v1/elements', { tabId: $('tab').value, remark: $('remark').value, page: picked.page, image: picked.image })
    await chrome.storage.session.remove(id)
    say('In the prompt. Read it there and press Enter to send it.')
    setTimeout(close, 1500)
  } catch (e) {
    say(e.message, true)
    $('send').disabled = false
  }
}
