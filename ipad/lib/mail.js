const crypto = require('node:crypto')
const redirect = 'https://saikarthikmannava-ultron.vercel.app/api/google'
const scope = 'https://www.googleapis.com/auth/gmail.readonly'
const id = process.env.GOOGLE_CLIENT_ID
const client = process.env.GOOGLE_CLIENT_SECRET
const ready = Boolean(id && client)

function seal(value) {
  const iv=crypto.randomBytes(12)
  const cipher=crypto.createCipheriv('aes-256-gcm',key(),iv)
  const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64url')
}
function key() {
  return crypto.createHmac('sha256',process.env.ULTRON_ACCESS).update('google').digest()
}
function open(cookie) {
  try {
    const data=Buffer.from(cookie,'base64url')
    const decipher=crypto.createDecipheriv('aes-256-gcm',key(),data.subarray(0,12))
    decipher.setAuthTag(data.subarray(12,28))
    const payload=JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]))
    if (payload.until>Date.now()) return payload
  } catch {}
}
const cookie=(name,value,seconds)=>'__Host-'+name+'='+value+'; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='+seconds
const clear=cookie('mail','',0)
function start(res) {
  const state=crypto.randomBytes(32).toString('hex')
  res.setHeader('Set-Cookie',cookie('oauth',seal({state,until:Date.now()+600000}),600))
  return 'https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({
    client_id:id,redirect_uri:redirect,response_type:'code',scope,state,access_type:'offline',prompt:'consent'
  })
}
async function tokens(params) {
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',
    body:new URLSearchParams({client_id:id,client_secret:client,...params}),signal:AbortSignal.timeout(10000)})
  if (!response.ok) throw Error('Reconnect Gmail.')
  return response.json()
}
async function callback(req,res) {
  const attempt=open(req.cookies['__Host-oauth'])
  res.setHeader('Set-Cookie',cookie('oauth','',0))
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  if (!ready || !attempt?.state || attempt.state!==req.query.state || !req.query.code) return res.redirect('/?mail=cancelled')
  try {
    const account=await tokens({grant_type:'authorization_code',redirect_uri:redirect,code:req.query.code})
    if (!account.refresh_token || !account.scope?.split(' ').includes(scope)) throw Error()
    const encrypted=seal({refresh:account.refresh_token,until:Date.now()+2592000000})
    res.setHeader('Set-Cookie',[cookie('oauth','',0),cookie('mail',encrypted,2592000)])
    return res.redirect('/?mail=connected')
  } catch {return res.redirect('/?mail=failed')}
}
function body(part) {
  if (part.filename) return ''
  if (part.mimeType==='text/plain' && part.body?.data) return Buffer.from(part.body.data,'base64url').toString().slice(0,5000)
  return (part.parts||[]).map(body).filter(Boolean).join('\n').slice(0,5000)
}
async function read(account,q,pageToken) {
  const {access_token}=await tokens({grant_type:'refresh_token',refresh_token:account.refresh})
  async function get(path) {
    const r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/'+path,{
      headers:{Authorization:'Bearer '+access_token},signal:AbortSignal.timeout(15000)})
    if(!r.ok) throw Error('Gmail unavailable.')
    return r.json()
  }
  const page=await get('messages?'+new URLSearchParams({q:q||'in:inbox',maxResults:8,...(pageToken?{pageToken}:{})}))
  const emails=await Promise.all((page.messages||[]).map(async ({id})=>{
    const m=await get('messages/'+encodeURIComponent(id)+'?format=full&fields=id,labelIds,snippet,payload')
    const header=name=>m.payload.headers.find(h=>h.name.toLowerCase()===name)?.value?.slice(0,300)
    return {from:header('from'),subject:header('subject'),date:header('date'),unread:m.labelIds?.includes('UNREAD'),text:body(m.payload)||m.snippet}
  }))
  return {emails,next:page.nextPageToken}
}
module.exports={callback,ready,open,start,read,clear}
