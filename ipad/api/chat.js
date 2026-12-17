const {createHmac, timingSafeEqual} = require('node:crypto')

module.exports = async (req,res) => {
  res.setHeader('Cache-Control','private, no-store')
  const fail = (status,error) => res.status(status).json({error})
  const secret = process.env.ULTRON_ACCESS
  if (!secret) return fail(503,'Access is not configured.')
  const sign = text => createHmac('sha256',secret).update(text).digest('hex')
  const session = sign('ultron-session')
  const unlocked = req.cookies?.['__Host-ultron'] === session
  if (req.method === 'GET') return res.json({unlocked})
  if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json'))
    return fail(400,'Expected JSON.')
  const {code,lock,messages} = req.body || {}
  if (lock || typeof code === 'string') {
    if (!lock && !timingSafeEqual(Buffer.from(sign(code)),Buffer.from(sign(secret))))
      return fail(401,'Incorrect access code.')
    res.setHeader('Set-Cookie','__Host-ultron='+session+'; HttpOnly; Secure; Path=/; SameSite=Strict; Max-Age='+(lock?0:2592000))
    return res.json({unlocked:!lock})
  }
  if (!unlocked) return fail(401,'Unlock chat to continue.')
  if (!Array.isArray(messages) || !messages.length || messages.length>13 ||
      messages.some(m=>!['user','assistant'].includes(m?.role) || typeof m.content!=='string' || m.content.length>10000))
    return fail(400,'Shorten the message or start a new chat.')
  const {getVercelOidcToken} = await import("@vercel/oidc")
  const token = await getVercelOidcToken().catch(() => null)
  if (!token) return fail(503,'Vercel identity unavailable.')
  try {
    const response = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions',{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(45000),
      body:JSON.stringify({model:'openai/gpt-4.1-mini',max_tokens:1000,
        messages:[{role:'system',content:'You are Ultron, a composed, witty assistant. Address the user as Boss. Use concise plain text. You cannot access devices, notes or previous ChatGPT chats.'},...messages.map(({role,content})=>({role,content}))]})
    })
    if (!response.ok) {
      const details = await response.json().catch(()=>({}))
      const reason = String(details.error?.message || 'Check access and credits.')
        .replace(/[a-zA-Z0-9_.-]{36,}/g,'[redacted]').slice(0,350)
      return fail(502,'Vercel AI Gateway error '+response.status+'. '+reason)
    }
    const answer=(await response.json()).choices?.[0]?.message?.content
    if (!answer) return fail(502,'No reply received. Please retry.')
    return res.json({answer})
  } catch {return fail(502,'Connection interrupted. Please retry.')}
}
