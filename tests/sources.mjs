import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
const vite=await createServer({server:{host:'127.0.0.1',port:43174,strictPort:true},logLevel:'error'})
await vite.listen()
const b=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
const errors=[]
try{
for(const kind of ['web','file','http']){
 const url=kind==='web'?vite.resolvedUrls.local[0]:pathToFileURL('鲸眠-离线版.html').href
 const p=await b.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(12000)
 if(kind==='http')await p.addInitScript(()=>Object.defineProperty(BaseAudioContext.prototype,'audioWorklet',{get:()=>undefined}))
 const fixtures=[]
 p.on('request',req=>{if(req.resourceType()==='media'||/\.(wav|mp3|ogg|opus|m4a|aac)(?:$|\?)/.test(req.url()))fixtures.push(req.url().slice(0,90))})
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(url)
 await p.waitForSelector('#source-open')
 if(kind==='web'){
   await p.click('#play')
   await p.waitForFunction(()=>player.frame.time>.6)
 }
 await p.click('#source-open')
 await p.waitForSelector('#trace-live:visible')
 if(kind==='web'){
   await p.waitForFunction(()=>document.querySelector('#signal-value-2').textContent.includes('dBFS'))
   await p.click('#pick-1')
   assert.equal(await p.locator('#pick-1').getAttribute('aria-pressed'),'true')
   await p.click('#source-data')
   await p.waitForFunction(()=>Number(document.querySelector('#count-motion').textContent.replaceAll(',',''))>1000)
   assert.match(await p.innerText('#size-ear'),/contact.bin/)
   assert.match(await p.innerText('#size-hrir'),/ku100.bin/)
 }
 await p.click('#source-compare')
 await p.waitForFunction(()=>!document.querySelector('#trial-play-1').disabled)
 assert.match(await p.innerText('#trial-same'),/3,000/)
 assert.match(await p.innerText('#trial-check'),/85,439/)
 await p.click('#trial-wood')
 await p.waitForFunction(()=>document.querySelector('#trial-check').textContent.includes(' 0 帧不同'))
 await p.fill('#trial-loss','190')
 await p.waitForFunction(()=>document.querySelector('#trial-mode-1').textContent.includes('54 ms'))
 assert.doesNotMatch(await p.innerText('#trial-check'),/ 0 帧不同/)
 await p.click('#trial-repeat')
 await p.waitForFunction(()=>document.querySelector('#trial-check').textContent.includes('重算 B'))
 assert.match(await p.innerText('#trial-check'),/ 0 帧不同/)
 await p.click('#trial-play-0')
 await p.waitForSelector('#trial-play-0[aria-label^=停止]')
 if(kind==='web'){
   await p.waitForFunction(()=>player.trial&&player.output.gain.value<.15)
   const start=await p.evaluate(()=>player.frame.time)
   await p.click('#trial-play-1')
   await p.waitForFunction(()=>!!player.trial&&player.frame.time>1)
   await p.click('#mute')
   await p.waitForFunction(()=>!player.trial&&player.config.muted&&player.output.gain.value>.95)
   await p.click('#mute')
   await p.click('#trial-play-1')
   await p.waitForFunction(()=>!!player.trial)
   await p.waitForFunction(()=>!player.trial&&player.output.gain.value>.99)
   assert.ok(await p.evaluate(()=>player.frame.time)>start+2)
   const dl=p.waitForEvent('download')
   await p.click('#trial-save')
   const path=await (await dl).path()
   execFileSync(process.execPath,['tools/replay-experiment.mjs',path])
   await p.click('#trial-play-0')
   await p.waitForFunction(()=>!!player.trial)
   await p.keyboard.press('Escape')
   await p.waitForFunction(()=>!player.trial&&player.output.gain.value>.99)
   await p.click('#source-open')
   for(const id of ['tofu','tail','kiss','palms','wood','swab']){
     await p.evaluate(id=>controls.choose(id,false),({tofu:29,tail:6,kiss:37,palms:15,wood:4,swab:2})[id])
     await p.waitForTimeout(740)
     const item=await p.innerText('#source-note')
     assert.ok(item&&!/NaN|undefined/.test(item))
     console.log(id,item)
   }
 }else{
   await p.waitForSelector('#trial-play-0[aria-label^=试听]')
   assert.ok(!(await p.locator('#play').evaluate(e=>e.classList.contains('playing'))))
 }
 for(const [w,h] of [[1920,1080],[1440,900],[1067,915],[844,390],[390,844],[320,568]]){
   await p.setViewportSize({width:w,height:h})
   await p.waitForTimeout(120)
   for(const tab of ['live','data','compare']){
     await p.click('#source-'+tab)
     const limits=await p.evaluate(()=>{
       const panel=document.querySelector('#scope'),r=panel.getBoundingClientRect()
       return [r.left>=0,r.right<=innerWidth+.1,r.top>0,r.bottom<=innerHeight,panel.scrollWidth<=panel.clientWidth+1]
     })
     assert.ok(limits.every(Boolean),kind+' '+w+' '+h+' '+tab+' '+limits)
   }
 }
 await p.click('#scope-back')
 await p.waitForSelector('#source-open:visible')
 await p.setViewportSize({width:1360,height:800})
 await p.click('#programs')
 assert.equal(await p.locator('#concert-section option').count(),16)
 assert.match(await p.innerText('#concert-duration'),/29:24/)
 await p.selectOption('#concert-section',{index:3})
 await p.click('#play-concert')
 await p.waitForFunction(()=>document.querySelector('#cue-label').textContent.includes('鲸尾初见'))
 await p.waitForFunction(()=>document.querySelector('#forces').textContent.includes('鲸尾'))
 await p.click('#cancel')
 await p.click('#programs')
 await p.selectOption('#concert-section',{index:0})
 await p.click('#play-concert')
 await p.waitForFunction(()=>document.querySelector('#cue-label').textContent.includes('月光落在刷尖'))
 if(kind==='web'){
   const state=await p.evaluate(()=>player.frame.score)
   assert.equal(state.count,160)
   assert.ok(state.remaining>1758&&state.remaining<=1764)
 }
 assert.deepEqual(fixtures,[])
 await p.close()
 console.log(kind,'source, experiment, replay, playback restoration and six layouts passed')
}
assert.deepEqual(errors,[])
}finally{await b.close();await vite.close()}
