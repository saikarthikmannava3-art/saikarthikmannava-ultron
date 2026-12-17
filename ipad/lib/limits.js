async function balance(token){
  try {
    const r=await fetch('https://ai-gateway.vercel.sh/v1/credits',{
      headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(4000)
    })
    if(!r.ok) return null
    const {balance}=await r.json()
    if(typeof balance!=='number' && typeof balance!=='string')return null
    return String(balance).trim() && Number.isFinite(Number(balance)) ? Number(balance) : null
  } catch {return null}
}
function stop(res){
  console.error('ULTRON_CREDIT_STOP')
  return res.status(402).json({paused:true,error:'Ultron paused. Vercel AI credits or budget exhausted. Stop using AI until you check the balance.'})
}
module.exports={balance,stop}
