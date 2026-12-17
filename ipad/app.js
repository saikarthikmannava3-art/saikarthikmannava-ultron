const $ = selector => document.querySelector(selector)
const dialog = $('dialog'), input = $('#question')
let unlocked = false, last = '', historyItems = []
function display(text, mine=false) {
  const row = document.createElement('article')
  row.textContent = text
  if (mine) row.className = 'mine'
  else last = text
  $('#log').append(row)
  $('main').scrollTop = $('main').scrollHeight
  return row
}
async function request(body) {
  const response = await fetch('/api/chat',body ? {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  } : {})
  return response.json()
}
function update(value) {
  unlocked = !!value
  $('#settings').textContent = unlocked ? 'Lock chat' : 'Unlock chat'
}
request().then(data=>update(data.unlocked)).catch(()=>update(false))
$('#settings').onclick = async () => {
  if (!unlocked) return dialog.showModal()
  try {
    const data = await request({lock:true})
    if (data.unlocked !== false) throw Error()
    update(false)
    $('#reset').click()
  } catch { alert('Could not lock chat. Please retry.') }
}
$('#cancel').onclick = () => dialog.close()
dialog.onclose = () => { $('#secret').value = ''; $('#error').textContent = '' }
$('#save').onclick = async () => {
  try {
    const data = await request({code:$('#secret').value.trim()})
    if (!data.unlocked) return $('#error').textContent = data.error
    update(true)
    dialog.close()
  } catch { $('#error').textContent = 'Connection failed. Please retry.' }
}
$('#secret').onkeydown = e => { if (e.key === 'Enter') $('#save').click() }
$('#reset').onclick = () => {
  historyItems = []
  $('#log').replaceChildren()
  input.value = last = ''
  window.speechSynthesis?.cancel()
}
$('#voice').onclick = () => {
  if (!window.speechSynthesis) return alert('Speech playback is unavailable.')
  if (speechSynthesis.speaking) return speechSynthesis.cancel()
  speechSynthesis.speak(new SpeechSynthesisUtterance(last || 'At your service, Boss.'))
}
function local(text) {
  if (/^(what time is it|time|date|today)\??$/i.test(text)) return new Date().toLocaleString()
  if (/^help$/i.test(text)) return 'Try “time”, “note buy milk”, “show notes” or “clear notes”. Use the keyboard microphone to dictate. Tap Read aloud to play or stop the latest reply.'
  if (/^(note |show notes$|clear notes$)/i.test(text)) {
    try {
      const notes = JSON.parse(localStorage.getItem('ultron.notes') || '[]')
      if (/^show/i.test(text)) return notes.join('\n') || 'No notes saved on this device.'
      if (/^clear/i.test(text)) {
        if (!confirm('Delete all saved notes?')) return 'Notes kept.'
        localStorage.removeItem('ultron.notes')
        return 'Notes cleared.'
      }
      notes.push(text.slice(5))
      localStorage.setItem('ultron.notes', JSON.stringify(notes))
      return 'Saved on this device.'
    } catch { return 'Browser storage unavailable.' }
  }
}
async function ask(text) {
  const messages = [...historyItems,{role:'user',content:text}]
  const data = await request({messages})
  if (!data.answer) {
    if (data.error?.includes('Unlock')) update(false)
    input.value = text
    return data.error || 'No reply. Please retry.'
  }
  historyItems = [...messages,{role:'assistant',content:data.answer}].slice(-12)
  return data.answer
}
$('form').onsubmit = async event => {
  event.preventDefault()
  const text = input.value.trim()
  if (!text || $('#send').disabled) return
  const result = local(text)
  if (!result && !unlocked) return dialog.showModal()
  display(text,true)
  input.value = ''
  if (result) return display(result)
  const pending = display('Thinking…')
  const controls = [$('#send'),$('#reset'),$('#settings')]
  controls.forEach(b=>b.disabled=true)
  try { last = await ask(text) }
  catch { last = 'Could not reach OpenAI. Check your connection and retry.' }
  pending.textContent = last
  controls.forEach(b=>b.disabled=false)
}
$('section nav').onclick = event => {
  if (event.target.tagName === 'BUTTON' && !$('#send').disabled) {
    input.value = event.target.textContent
    $('form').requestSubmit()
  }
}
