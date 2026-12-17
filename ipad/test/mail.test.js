const test = require('node:test')
const assert = require('node:assert/strict')
process.env.ULTRON_ACCESS='mock'
process.env.GOOGLE_CLIENT_ID='mock'
process.env.GOOGLE_CLIENT_SECRET='mock'
const mail = require('../lib/mail')
test('state validation, encrypted account, read-only pagination and body extraction',async t=>{
  let cookies,location
  const res={setHeader(name,value){if(name==='Set-Cookie') cookies=value},redirect(path){location=path}}
  const url=new URL(mail.start(res))
  assert.equal(url.searchParams.get('scope'),'https://www.googleapis.com/auth/gmail.readonly')
  const req={cookies:{'__Host-oauth':cookies.split(';')[0].split('=')[1]},query:{state:'invalid',code:'fake'}}
  await mail.callback(req,res)
  assert.equal(location,'/?mail=cancelled')
  req.query.state=url.searchParams.get('state')
  t.mock.method(global,'fetch',async (path,args)=>{
    if(path==='https://oauth2.googleapis.com/token')return Response.json({refresh_token:'test-only-token',access_token:'mock',scope:url.searchParams.get('scope')})
    assert.equal(args.method,undefined)
    assert.ok(path.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages'))
    if(path.includes('messages?')){
      assert.equal(new URL(path).searchParams.get('q'),'is:unread')
      return Response.json({messages:[{id:'abc'}],nextPageToken:'next'})
    }
    return Response.json({payload:{headers:[{name:'Subject',value:'Demo'}],parts:[{mimeType:'text/plain',body:{data:Buffer.from('Appointment').toString('base64url')}}]}})
  })
  await mail.callback(req,res)
  assert.equal(location,'/?mail=connected')
  assert.ok(!cookies[1].includes('test-only-token'))
  const account=mail.open(cookies[1].split(';')[0].split('=')[1])
  const result=await mail.read(account,'is:unread')
  assert.equal(result.next,'next')
  assert.equal(result.emails[0].text,'Appointment')
  assert.equal(result.emails[0].subject,'Demo')
})
