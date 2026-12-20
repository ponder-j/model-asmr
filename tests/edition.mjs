import {chromium} from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import {movie,release,preview,all} from '../tools/night/edition.mjs'
const rehearsal=process.argv.includes('--preview')
const file=path.join(release,'今夜有鲸-声源回看.html')
const screen=path.resolve(process.argv.includes('--hands')?'.local/five-fingers/view':process.argv.includes('--solo')?'.local/tail-solo/view':process.argv.includes('--review')?'.local/air-gap/view':process.argv.includes('--ui')?'.local/ui-take/view':'.local/concert/view')
fs.mkdirSync(screen,{recursive:true})
const tmp=path.join(screen,'trial.html')
if(rehearsal)fs.writeFileSync(tmp,fs.readFileSync(file,'utf8')
 .replace(movie,pathToFileURL(path.join(release,preview)).href)
 .replace('poster="今夜有鲸-投稿封面.jpg"','poster="'+pathToFileURL(path.join(release,'今夜有鲸-投稿封面.jpg')).href+'"'))
const browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio']})
try{
  const p=await browser.newPage({viewport:{width:1480,height:900}})
  p.setDefaultTimeout(12000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('blob:'))errors.push(r.url().slice(0,90))})
  await p.goto(pathToFileURL(rehearsal?tmp:file).href)
  await p.waitForFunction(()=>document.querySelector('#video').readyState>0)
  const duration=await p.locator('video').evaluate(v=>v.duration)
  assert.ok(Math.abs(duration-(rehearsal?36:1800))<.05)
  assert.equal(await p.locator('#chapters button').count(),16)
  const seek=async t=>{
    await p.evaluate(t=>{const v=document.querySelector('video');v.pause();v.currentTime=t},t)
    await p.waitForFunction(t=>{
      const v=document.querySelector('video')
      return !v.seeking&&Math.abs(v.currentTime-t)<.1&&v.readyState>=2
    },t)
    await p.waitForTimeout(110)
    const panel=await p.locator('aside').innerText()
    assert.doesNotMatch(panel,/NaN|undefined/)
  }
  for(const sec of [2,6,10,14,18,22,26,30,34]){
    await seek(sec)
    if(sec===34){
      await p.click('#p2')
      const hint=await p.locator('#mechanism').innerText()
      assert.match(hint,/尾鳍/)
      await p.screenshot({path:screen+'/preview.jpg',quality:87})
    }
  }
  if(!rehearsal){
    for(const chapter of all.slice(1)){
      await p.locator('#chapters button').nth(chapter.number).click()
      await p.waitForFunction(t=>document.querySelector('video').currentTime>=t&&document.querySelector('video').currentTime<t+1.5,chapter.start)
      await seek(chapter.start+5.05)
      assert.equal(await p.locator('#current').innerText(),chapter.name)
    }
    await seek(750+59)
    assert.match(await p.locator('#path').innerText(),/耳道/)
    await p.evaluate(()=>window.scrollTo(0,0))
    await p.screenshot({path:screen+'/canal.jpg',quality:92})
  }
  for(const [width,height]of [[1920,1080],[1366,768],[860,900],[390,844],[320,568]]){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(120)
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width)
    if(width===390)await p.screenshot({path:screen+'/phone.jpg',quality:90})
  }
  assert.ok(await p.isHidden('#fallback'),'No missing-file alert after cancelling playback')
  assert.deepEqual(errors,[])
  console.log('Review panel',duration,'seconds, chapter timing and five viewports passed')
}finally{await browser.close()}
