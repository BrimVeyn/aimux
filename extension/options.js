import { ask, readCode } from './aimux.js'

const $ = (id) => document.getElementById(id)
if ((await chrome.storage.local.get('code')).code) $('said').textContent = 'Paired. A new code replaces the one in use.'

$('pair').onclick = async () => {
  const pair = readCode($('code').value)
  $('said').className = pair ? '' : 'bad'
  if (!pair) return void ($('said').textContent = 'That is not a pairing code.')
  try {
    await ask('/v1/targets', { url: '' }, pair)
    await chrome.storage.local.set({ code: $('code').value.trim() })
    $('code').value = ''
    $('said').textContent = 'Paired. Press the button of the extension on a page to pick an element.'
  } catch (e) {
    $('said').className = 'bad'
    $('said').textContent = e.message
  }
}
