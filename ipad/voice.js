const canvas=$('#meter'), pen=canvas.getContext('2d')
let ctx,stream,recorder,source,mode='',run=0,frame,choice,approved=false
function draw(level=0){
  pen.clearRect(0,0,244,60)
  for(let i=0;i<30;i++){
    const h=4+Math.min(54,level*130*(.2+Math.random()*.8))
    pen.fillStyle=level?'#ff7577':'#a24c55'
    pen.fillRect(i*8,30-h/2,4,h)
  }
}
draw()
function setMode(value,label){
  mode=value
  statusText(label)
  document.body.dataset.live=String(!!mode)
  $('#talk').textContent=mode?'Stop':'Talk'
  $('#talk').setAttribute('aria-pressed',!!mode)
  $('#clap').setAttribute('aria-pressed',mode==='armed')
}
function stopVoice(message=''){
  run++
  cancelAnimationFrame(frame)
  if(recorder?.state==='recording') recorder.stop()
  stream?.getTracks().forEach(t=>t.stop())
  source?.stop()
  source=null
  window.speechSynthesis?.cancel()
  ctx?.close().catch(()=>{})
  ctx=null
  setMode('',message)
  draw()
}
function prepare(){
  ctx=new AudioContext()
  return ctx.resume()
}
async function speak(text,id){
  setMode('playing','Preparing OpenAI voice · Alloy')
  const data=await request({action:'speak',text:text.slice(0,4000)})
  if(id!==run) return
  if(!data.audio) throw Error('Voice unavailable. Try Read aloud again.')
  const buffer=await ctx.decodeAudioData(decode(data.audio).buffer)
  if(id!==run) return
  const meter=ctx.createAnalyser()
  source=ctx.createBufferSource()
  source.buffer=buffer
  source.connect(meter).connect(ctx.destination)
  const samples=new Uint8Array(meter.frequencyBinCount)
  function animate(){
    meter.getByteFrequencyData(samples)
    draw(samples.reduce((a,b)=>a+b,0)/samples.length/110)
    frame=requestAnimationFrame(animate)
  }
  setMode('playing','Speaking · AI voice')
  animate()
  await new Promise(resolve=>{source.onended=resolve;source.start()})
  if(id===run){cancelAnimationFrame(frame);draw();source=null}
}
$('#voice').onclick=async()=>{
  if(mode) return stopVoice()
  const text=last||'At your service, Boss.'
  if(onDevice()||isLocal||!unlocked){
    if(!window.speechSynthesis) return statusText('Device speech unavailable')
    window.speechSynthesis.cancel()
    const phrase=new SpeechSynthesisUtterance(text)
    setMode('local','Speaking · device voice')
    const id=run
    phrase.onend=()=>{if(id===run)stopVoice()}
    window.speechSynthesis.speak(phrase)
    return
  }
  const id=run
  try {await prepare();await speak(text,id);if(id===run)stopVoice()}
  catch {if(id===run)stopVoice('Playback failed. Tap Read aloud to retry.')}
}
function activate(next){
  if(mode) return stopVoice()
  if(!requireAccess()||$('#send').disabled) return
  if(onDevice() && next==='talk')return dictate()
  choice=next
  if(!approved) $('#micPanel').showModal()
  else start(next)
}
$('#enable').onclick=()=>{$('#micPanel').close();approved=true;start(choice)}
$('#talk').onclick=()=>activate('talk')
$('#clap').onclick=()=>activate('armed')
document.addEventListener('visibilitychange',()=>{if(document.hidden && mode)stopVoice('Voice paused · tap Talk to restart')})
window.addEventListener('pagehide',()=>stopVoice())
async function start(next){
  const id=++run
  setMode('starting','Starting microphone…')
  try {
    await prepare()
    if(run!==id)return
    const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:false}})
    if(run!==id){mic.getTracks().forEach(t=>t.stop());return}
    stream=mic
    const analyser=ctx.createAnalyser()
    analyser.fftSize=2048
    ctx.createMediaStreamSource(stream).connect(analyser)
    const values=new Float32Array(analyser.fftSize)
    let first=0,quiet=true,started,spoken,above,noise=.007
    function listen(){
      if(id!==run)return
      if(onDevice()){stopVoice();dictate();return}
      const chunks=[]
      recorder=new MediaRecorder(mic,{audioBitsPerSecond:64000})
      recorder.ondataavailable=e=>chunks.push(e.data)
      recorder.onstop=async()=>{
        if(id!==run)return
        try{
          setMode('thinking','Transcribing…')
          const blob=new Blob(chunks,{type:chunks[0].type})
          const audio=await new Promise((resolve,reject)=>{
            const reader=new FileReader()
            reader.onload=()=>resolve(reader.result.split(',')[1])
            reader.onerror=reject
            reader.readAsDataURL(blob)
          })
          if(id!==run)return
          const data=await request({action:'listen',audio,mediaType:blob.type.split(';')[0]})
          if(id!==run)return
          if(!data.text?.trim()) return stopVoice('No transcript. Try Talk again or use keyboard dictation.')
          if(/^(stop|stop listening|goodbye)[.!?]?$/i.test(data.text.trim()))return stopVoice()
          setMode('thinking','Thinking…')
          const reply=await submitTurn(data.text.trim())
          if(id!==run||!reply)return
          if(isLocal) return stopVoice('Local command complete · tap Read aloud')
          await speak(reply,id)
          if(id===run) setTimeout(listen,350)
        } catch {if(id===run) stopVoice('Voice interrupted. Try Talk again.')}
      }
      recorder.start()
      started=performance.now()
      above=spoken=0
      setMode('listening','Listening · pause to send · say Stop to finish')
      frame=requestAnimationFrame(sample)
    }
    function sample(now){
      if(id!==run)return
      analyser.getFloatTimeDomainData(values)
      let peak=0,sum=0
      for(const v of values){peak=Math.max(peak,Math.abs(v));sum+=v*v}
      const level=Math.sqrt(sum/values.length)
      draw(level*5)
      if(mode==='armed'){
        if(quiet && peak>Math.max(.15,noise*9) && peak>level*3){
          quiet=false
          if(first && now-first>180 && now-first<850){
            setMode('starting','Activated')
            setTimeout(listen,220)
            return
          }
          first=now
        }
        if(level<Math.max(noise*2,.035))quiet=true
        noise=.97*noise+.03*Math.min(level,.06)
      } else if(mode==='listening'){
        if(level>Math.max(.014,noise*1.9)){
          if(++above>=3)spoken=now
        } else above=0
        if(!spoken && now-started>10000)return stopVoice('No speech detected')
        if((spoken && now-spoken>1000)||now-started>25000){
          recorder.stop()
          return
        }
      } else return
      frame=requestAnimationFrame(sample)
    }
    if(next==='armed'){
      setMode('armed','Microphone on · clap twice to talk · local detection')
      frame=requestAnimationFrame(sample)
    } else listen()
  }catch {if(id===run) stopVoice('Allow microphone access in Safari or use keyboard dictation.')}
}

function dictate(){
  input.focus()
  statusText('Local mode · tap the keyboard microphone, then Send')
}
