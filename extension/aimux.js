// Talking to aimux: a loopback port and a secret, both from the pairing code.

export function readCode(text) {
  const m = /^aimux:(\d{4,5}):([0-9a-f]{64})$/.exec(text.trim())
  if (!m || Number(m[1]) > 65535) return null
  return { port: Number(m[1]), token: m[2] }
}

export async function pairing() {
  const { code } = await chrome.storage.local.get('code')
  return typeof code === 'string' ? readCode(code) : null
}

export async function ask(path, body, pair) {
  pair ??= await pairing()
  if (!pair) throw new Error('Not paired with aimux yet')
  let answer
  try {
    answer = await fetch(`http://127.0.0.1:${pair.port}${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${pair.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
  } catch {
    throw new Error('aimux does not answer. Is it running, with the web element picker on?')
  }
  if (answer.status === 403) throw new Error('aimux does not know this browser. Pair it again in the options.')
  const said = await answer.json().catch(() => ({}))
  if (!answer.ok) throw new Error(typeof said.error === 'string' ? said.error : `aimux answered ${answer.status}`)
  return said
}
