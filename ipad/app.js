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
  const data=await response.json()
  if(data.paused) fallback(data.reason||'credits')
  return data
}
let memoryKey, preferences='', remember=false, mail={}, page, search, isLocal=false
const statusText = text => $('#activity').textContent=text
const encode = bytes => btoa(Array.from(new Uint8Array(bytes),n=>String.fromCharCode(n)).join(''))
const decode = text => Uint8Array.from(atob(text),c=>c.charCodeAt(0))
async function persist(){
  if(!remember || !memoryKey) return
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const data=new TextEncoder().encode(JSON.stringify({preferences,historyItems,localHistory}))
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},memoryKey,data)
  localStorage.setItem('ultron.vault',JSON.stringify([encode(iv),encode(encrypted)]))
}
async function refresh(){
  const data=await request()
  mail=data
  unlocked=!!data.unlocked
  $('#settings').textContent=unlocked?'Lock chat':'Unlock chat'
  if(!unlocked) return
  memoryKey=await crypto.subtle.importKey('raw',new TextEncoder().encode(data.memoryKey.slice(0,32)),'AES-GCM',false,['encrypt','decrypt'])
  delete mail.memoryKey
  try {
    const saved=localStorage.getItem('ultron.vault')
    if(!saved) return
    const [iv,bytes]=JSON.parse(saved)
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},memoryKey,decode(bytes))
    const state=JSON.parse(new TextDecoder().decode(plain))
    remember=true
    preferences=state.preferences
    historyItems=state.historyItems
    localHistory=state.localHistory||[]
    isLocal=onDevice()
    for(const item of (onDevice()?localHistory:historyItems)) display(item.content,item.role==='user')
  } catch {statusText('Could not restore memory. Open Memory to reset it.')}
}
window.addEventListener("DOMContentLoaded",()=>refresh().then(checkCloud).catch(()=>statusText('Could not check your session. Reload to retry.')))
const result=new URLSearchParams(location.search).get('mail')
if(result){
  history.replaceState({},'',location.pathname)
  statusText(result==='connected'?'Gmail connected':'Gmail sign-in incomplete')
}
function requireAccess(){
  if(!unlocked) dialog.showModal()
  return unlocked
}
$('#memory').onclick=()=>{
  if(!requireAccess()) return
  $('#prefs').value=preferences
  $('#remember').checked=remember
  $('#memPanel').showModal()
}
$('#saveMemory').onclick=async()=>{
  preferences=$('#prefs').value
  remember=$('#remember').checked
  try {
    if(remember) await persist()
    else localStorage.removeItem('ultron.vault')
    $('#memPanel').close()
    statusText(remember?'Memory saved on this device':'Preferences apply until reload')
  } catch {alert('This browser could not save memory.')}
}
$('#forget').onclick=()=>{
  remember=false
  preferences=''
  localStorage.removeItem('ultron.vault')
  $('#reset').click()
  $('#memPanel').close()
}
$('#gmail').onclick=()=>{
  if(!requireAccess()) return
  stopVoice()
  $('#setup').hidden=!!mail.ready
  $('#connect').hidden=!mail.ready||!!mail.connected
  $('#mailSearch').hidden=!mail.connected
  $('#mailPanel').showModal()
}
$('#connect').onclick=async()=>{
  const data=await request({action:'connect'})
  if(data.url) location.assign(data.url)
  else alert(data.error)
}
$('#disconnect').onclick=async()=>{
  const data=await request({action:'disconnect'})
  if(data.connected===false){
    mail.connected=false
    $('#mailPanel').close()
    $('#reset').click()
    statusText('Gmail disconnected from this browser')
  }
}
$('#copyRedirect').onclick=async()=>{
  try {
    await navigator.clipboard.writeText($('#redirect').value)
    $('#copyRedirect').textContent='Copied'
  } catch { $('#redirect').select() }
}
async function briefInbox(read){
  $('#mailPanel').close()
  const id=run
  if(read){
    setMode('briefing','Preparing your inbox briefing…')
    if(!onDevice()) {
      try {await prepare()} catch {stopVoice('Audio unavailable · use Read aloud after the summary')}
    }
  }
  if(read && id!==run && mode==='')statusText('Automatic playback off · use Read aloud')
  const prompt='Summarize and prioritize these messages for a brief spoken update. Include senders and deadlines. Omit URLs, tracking codes and verification codes.'
  const answer=await submitTurn(prompt,$('#query').value.trim()||'in:inbox')
  if(!read||id!==run)return
  if(!answer||!mail.connected)return stopVoice('Check Gmail access')
  if(isLocal||onDevice()){
    stopVoice()
    return $('#voice').click()
  }
  try {
    await speak(answer,id)
    if(id===run)stopVoice()
  } catch {if(id===run)stopVoice('Tap Read aloud to retry playback.')}
}
$('#digest').onclick=()=>briefInbox(false)
$('#brief').onclick=()=>briefInbox(true)
$('#more').onclick=()=>submitTurn('Summarize the next messages.',search,page)
$('#settings').onclick=async()=>{
  if(!requireAccess()) return
  stopVoice()
  const data=await request({lock:true})
  if(data.unlocked===false) location.reload()
  else alert('Could not lock chat. Please retry.')
}
$('#cancel').onclick = () => dialog.close()
dialog.onclose = () => { $('#secret').value = ''; $('#error').textContent = '' }
$('#save').onclick = async () => {
  try {
    const data = await request({code:$('#secret').value.trim()})
    if (!data.unlocked) return $('#error').textContent = data.error
    await refresh()
    dialog.close()
  } catch { $('#error').textContent = 'Connection failed. Please retry.' }
}
$('#secret').onkeydown = e => { if (e.key === 'Enter') $('#save').click() }
$('#reset').onclick = () => {
  localHistory=[]
  historyItems = []
  $('#log').replaceChildren()
  input.value = last = ''
  stopVoice()
  $('#more').hidden=true
  persist().catch(()=>statusText('Memory unavailable'))
}
function local(text) {
  if (/^(what time is it|time|date|today)\??$/i.test(text)) return new Date().toLocaleString()
  if (/^help$/i.test(text)) return 'Try “time”, “note buy milk”, “show notes” or “clear notes”. Tap Talk for spoken conversation or Double clap to arm hands-free activation. Tap Gmail for inbox summaries. Tap Read aloud to play or stop the latest reply.'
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
async function submitTurn(text,query,token) {
  if(!text || $('#send').disabled) return
  const result=local(text)
  if(!result&&!requireAccess()) return
  display(text,true)
  input.value=''
  isLocal=!!result
  if(result) { display(result); return last }
  const pending=display('Thinking…')
  const controls=document.querySelectorAll('button:not(#talk,#clap)')
  controls.forEach(b=>b.disabled=true)
  try {
    const messages=[...historyItems,{role:'user',content:text}]
    await checkCloud()
    let data
    if(!onDevice()){
      try {data=await request({messages,preferences,query,page:token})}
      catch {fallback('offline')}
    }
    if(onDevice())data=await deviceAnswer(text,query,token,pending)
    last=data.answer||data.error||'Please retry.'
    if(data.connect) {
      mail.connected=false
      statusText('Tap Gmail to set up read-only access')
    } else if(data.answer) {
      page=data.next
      search=data.query
      $('#more').hidden=!page
      if(!isLocal)historyItems=[...messages,{role:'assistant',content:last}].slice(-12)
      await persist().catch(()=>statusText('Memory unavailable'))
    } else if(data.error?.includes('Unlock')) location.reload()
  } catch {last='Connection interrupted. Please retry.'}
  finally {
    pending.textContent=last
    $('main').scrollTop=$('main').scrollHeight
    controls.forEach(b=>b.disabled=false)
    generation=null
    $('#cancelLocal').hidden=true
  }
  return last
}
$('form').onsubmit=e=>{e.preventDefault(); submitTurn(input.value.trim())}
$('section nav').onclick=e=>{if(e.target.tagName==='BUTTON') submitTurn(e.target.textContent)}
