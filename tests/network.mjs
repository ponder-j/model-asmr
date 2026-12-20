// Verify the private HTTP player on the actual network adapters without
// sending audio to the speakers and without attaching to a host session.
import assert from 'node:assert/strict'
import http from 'node:http'
import {chromium} from 'playwright'
import {WebSocket} from 'ws'
import {status} from '../control/client.mjs'

const summary=await status()
const addresses=summary.network?.urls??[]
assert.ok(addresses.length,'Run node whale.mjs lan on with your adapter names before this test')
const get=(url,headers={},method='GET')=>new Promise((resolve,reject)=>{
  const r=http.request(url,{method,headers,timeout:4000},res=>{
    let body=''
    res.on('data',chunk=>body+=chunk)
    res.on('end',()=>resolve({code:res.statusCode,body}))
  })
  r.on('timeout',()=>r.destroy(Error('Timeout: '+url)))
  r.on('error',reject);r.end()
})
const noSocket=async url=>new Promise((resolve,reject)=>{
  const ws=new WebSocket(url.replace(/^http:/,'ws:')+'stage',{origin:new URL(url).origin,handshakeTimeout:3000})
  ws.on('open',()=>{ws.close();reject(Error('A guest opened the local control websocket'))})
  ws.on('error',()=>resolve())
})

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio','--no-proxy-server']})
const errors=[]
try{
  for(const [i,url]of addresses.entries()){
    // Short MagicDNS labels depend on the device search domains.
    if(!url.includes('.')&&!url.includes('['))continue
    const home=await get(url)
    assert.equal(home.code,200,url)
    assert.match(home.body,/whale-network/)
    assert.doesNotMatch(home.body,/whale-live/)
    assert.equal((await get(url+'api/state')).code,404)
    assert.equal((await get(url+'api/close',{},'POST')).code,405)
    assert.equal((await get(url+'api/cmd',{},'POST')).code,405)
    assert.equal((await get(url+'.local/studio-43127.json')).code,404)
    assert.equal((await get(url,{Host:'untrusted.invalid:43127'})).code,403)
    assert.equal((await get(url,{Origin:'http://untrusted.invalid'})).code,403)
    await noSocket(url)
    const page=await browser.newPage({viewport:i%2?{width:1440,height:900}:{width:390,height:844},hasTouch:true,acceptDownloads:true})
    page.setDefaultTimeout(12000)
    page.on('pageerror',e=>errors.push(e.message))
    page.on('requestfailed',req=>errors.push(req.url().slice(0,100)))
    page.on('websocket',()=>errors.push('Guest attempted a control connection'))
    await page.goto(url,{waitUntil:'load'})
    await page.waitForSelector('#play')
    assert.equal(await page.isVisible('#wish'),false)
    if(!await page.isVisible('#scope'))await page.click('#analyze')
    await page.click('#play')
    await page.waitForSelector('#play.playing')
    await page.waitForFunction(()=>document.querySelector('#clock').textContent==='00:01')
    const audio=await page.evaluate(()=>({
      secure:isSecureContext,
      rms:[0,1].map(i=>document.getElementById('meter-'+i).textContent),
      worker:typeof AudioWorkletNode
    }))
    await page.waitForFunction(()=>['meter-0','meter-1'].some(id=>document.getElementById(id).textContent!=='−∞'))
    await page.click('#record')
    await page.waitForTimeout(900)
    const download=page.waitForEvent('download')
    await page.click('#record')
    const wav=await download
    const stream=await wav.createReadStream()
    const chunks=[]
    for await(const chunk of stream)chunks.push(chunk)
    const data=Buffer.concat(chunks)
    let l=0,r=0
    for(let q=44;q+3<data.length;q+=4){
      l+=data.readInt16LE(q)**2
      r+=data.readInt16LE(q+2)**2
    }
    assert.ok(data.length>90000&&l>0&&r>0&&l!==r,'Recorded stereo output on '+url)
    assert.equal(data.readUInt32LE(24),48000)
    await page.click('#mute')
    await page.waitForFunction(()=>['meter-0','meter-1'].every(id=>document.getElementById(id).textContent==='−∞'))
    await page.click('#play')
    await page.waitForSelector('#play:not(.playing)')
    console.log(url,JSON.stringify(audio),data.length,'PCM bytes, L/R active, private controls isolated')
    await page.close()
  }
  assert.deepEqual(errors,[])
} finally {await browser.close()}
