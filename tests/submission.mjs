import {chromium} from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {release,all,movie,preview,solo,hands} from '../tools/night/edition.mjs'
if(!solo&&!process.argv.includes('--review'))throw Error('Use --review')
const onlyIntro=process.argv.includes('--preview')
const dir=hands?'.local/five-fingers/page':solo?'.local/tail-solo/page':'.local/review-cut/page'
fs.mkdirSync(dir,{recursive:true})
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--disable-gpu','--mute-audio']})
try{
 const errors=[]
 const p=await b.newPage({viewport:{width:1480,height:940}})
 p.setDefaultTimeout(14000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push('Not local')})
 await p.goto(pathToFileURL(path.join(release,'开始审片.html')).href)
 await p.waitForFunction(()=>document.getElementById('film').readyState>0)
 assert.equal(await p.locator('#list button').count(),16)
 const probe=()=>p.locator('video').evaluate(v=>[v.paused,v.duration,v.videoWidth,v.videoHeight])
 assert.deepEqual(await probe(),[true,hands?1800:36,2560,1440])
 assert.equal(await p.locator('#cover').evaluate(el=>el.naturalWidth),1672)
 const text=fs.readFileSync(path.join(release,'今夜有鲸-B站标题与简介.txt'),'utf8').replace(/^\ufeff/,'').replaceAll('\r\n','\n').trim()
 assert.equal([await p.locator('#title').textContent(),await p.locator('#intro').textContent()].join('\n\n'),text)
 for(const [w,h] of [[1480,940],[960,730],[390,844],[320,668]]){
  await p.setViewportSize({width:w,height:h})
  await p.waitForTimeout(100)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+w)
  if([1480,390].includes(w))await p.screenshot({path:path.join(dir,w+'.jpg'),type:'jpeg',quality:93})
 }
 await p.setViewportSize({width:1480,height:940})
 if(!onlyIntro){
  const files=await p.evaluate(()=>[...info.files,...[...document.links].filter(a=>a.protocol==='file:').map(a=>a.getAttribute('href'))])
  for(const filename of files)assert.ok(fs.existsSync(path.join(release,filename)),'missing '+filename)
  assert.equal(files[0],preview)
  assert.equal(files[2],movie)
  if(hands){
    assert.equal(await p.locator('#full-file').textContent(),movie)
    for(const trigger of await p.locator('[data-at]').all()){
      const at=Number(await trigger.getAttribute('data-at'))
      await trigger.click()
      await p.waitForFunction(t=>film.paused&&!film.seeking&&film.readyState>=2&&Math.abs(film.currentTime-t)<.03,at)
      assert.equal(await p.locator('video').evaluate(v=>decodeURIComponent(v.currentSrc.split('/').pop())),movie)
    }
  }
  await p.locator('nav button').nth(1).click()
  await p.waitForFunction(seconds=>film.readyState>1&&film.duration===seconds,solo&&!hands?120:30)
  await p.locator('video').evaluate(v=>v.pause())
  if(hands){
    await p.locator('video').evaluate(v=>{v.currentTime=8.5})
    await p.waitForFunction(()=>film.readyState>=2&&!film.seeking)
    await p.locator('#from-clip').click()
    await p.waitForFunction(()=>film.paused&&film.duration===1800&&!film.seeking&&film.readyState>=2&&Math.abs(film.currentTime-707.5)<.03)
  }
  for(const [i,c] of all.entries()){
    await p.locator('#list button').nth(i).click()
    await p.waitForFunction(t=>film.readyState>=2&&film.duration===1800&&!film.seeking&&film.currentTime>=t&&film.currentTime<t+1.5,c.start)
    await p.locator('video').evaluate(v=>v.pause())
    assert.equal(await p.locator('#list [aria-current=true] strong').textContent(),c.name)
  }
  await p.locator('nav button').nth(0).click()
  await p.waitForFunction(()=>film.readyState>1&&film.duration===36)
  await p.locator('video').evaluate(v=>v.pause())
 }
 assert.ok(await p.locator('#fail').isHidden())
 assert.deepEqual(errors,[])
 console.log(onlyIntro?'Preview ready':'All 3 local players and 16 chapter links OK','· 4 layouts · no external requests')
}finally{await b.close()}
