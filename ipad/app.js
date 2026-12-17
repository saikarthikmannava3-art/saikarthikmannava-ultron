const $ = selector => document.querySelector(selector)
const dialog = $('dialog'), input = $('#question')
let key = '', model = '', last = '', historyItems = []
function display(text, mine=false) {
  const row = document.createElement('article')
  row.textContent = text
  if (mine) row.className = 'mine'
  else last = text
  $('#log').append(row)
  $('main').scrollTop = $('main').scrollHeight
  return row
}
$('#settings').onclick = () => dialog.showModal()
$('#cancel').onclick = () => dialog.close()
dialog.onclose = () => { $('#secret').value = '' }
function configure(token, name) {
  key = token
  model = name
  historyItems = []
  $('#settings').textContent = key ? 'AI settings' : 'Connect AI'
  $('#state').textContent = key ? model + ' · Key set' : 'Local commands ready · Connect Gemini for chat'
  dialog.close()
}
$('#disconnect').onclick = () => configure('', '')
$('#save').onclick = () => {
  const name = $('#model').value.trim()
  const token = $('#secret').value.trim() || key
  if (!token || !/^[\w.-]+$/.test(name)) return alert('Enter a key and a model name.')
  configure(token, name)
}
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
  const user = {role:'user', parts:[{text}]}
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent', {
    method:'POST', signal:AbortSignal.timeout(60000), headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({
      system_instruction:{parts:[{text:'You are Ultron, a composed, dryly witty assistant. Address the user as Boss. Use concise plain text. You cannot control devices or access local notes.'}]},
      contents:[...historyItems,user]
    })
  })
  if (!response.ok) return 'Gemini error '+response.status+'. Check your key, model and quota in AI settings.'
  const answer = (await response.json()).candidates?.[0]?.content?.parts?.map(p=>p.text).join('')
  if (!answer) return 'Gemini returned no text.'
  historyItems = [...historyItems,user,{role:'model',parts:[{text:answer}]}].slice(-12)
  return answer
}
$('form').onsubmit = async event => {
  event.preventDefault()
  const text = input.value.trim()
  if (!text || $('#send').disabled) return
  const result = local(text)
  if (!result && !key) return dialog.showModal()
  display(text,true)
  input.value = ''
  if (result) return display(result)
  const pending = display('Thinking…')
  const controls = [$('#send'),$('#reset'),$('#settings')]
  controls.forEach(b=>b.disabled=true)
  try { last = await ask(text) }
  catch { last = 'Could not reach Gemini. Check your connection and retry.' }
  pending.textContent = last
  controls.forEach(b=>b.disabled=false)
}
$('section nav').onclick = event => {
  if (event.target.tagName === 'BUTTON' && !$('#send').disabled) {
    input.value = event.target.textContent
    $('form').requestSubmit()
  }
}
