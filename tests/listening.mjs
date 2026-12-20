import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const base=process.argv[2]||'takes/逐件试听'
const url=pathToFileURL(base+'/试听室.html').href
const count=38+JSON.parse(fs.readFileSync(base+'/index.json','utf8')).length
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--mute-audio']})
try{
 const p=await b.newPage({viewport:{width:1390,height:896}})
 p.setDefaultTimeout(4400)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))})
 await p.goto(url+'#tofu',{waitUntil:'load'})
 if(errors.length)throw Error(errors[0])
 await p.waitForSelector('#tech button')
 assert.equal(await p.locator('#choices button').count(),38)
 assert.equal(await p.locator('#name').innerText(),'水豆腐')
 await p.click('#play')
 await p.waitForFunction(()=>document.querySelector('audio').currentTime>.6)
 await p.click('#prior')
 await p.waitForFunction(()=>!document.querySelector('audio').paused&&document.querySelector('audio').duration<13)
 const old=await p.evaluate(()=>document.querySelector('audio').currentTime)
 assert.ok(old>.46)
 await p.click('#current')
 await p.waitForFunction(()=>document.querySelector('audio').duration>=16)
 await p.click('#play')
 await p.screenshot({path:'.local/listening.png'})
 await p.fill('#find','捏单根')
 assert.equal(await p.locator('#choices button').count(),1)
 await p.locator('#choices button').click()
 assert.equal(await p.locator('#name').innerText(),'麦杆')
 await p.getByText('拧一束',{exact:true}).click()
 await p.waitForFunction(()=>decodeURI(document.querySelector('audio').src).includes('拧一束'))
 await p.fill('#find','')
 const result=await p.evaluate(async()=>{
   const records=[]
   const a=document.querySelector('audio')
   for(let i=0;i<items.length;i++){
     choose(i)
     for(const t of [...document.querySelectorAll('#tech button'),document.querySelector('#prior')]){
       const ready=new Promise((res,rej)=>{
         const onload=()=>{a.removeEventListener('error',failure);res()}
         const failure=()=>{a.removeEventListener('loadedmetadata',onload);rej(Error('load failed: '+a.src))}
         a.addEventListener('loadedmetadata',onload,{once:true})
         a.addEventListener('error',failure,{once:true})
       })
       t.click()
       await ready
       records.push({name:item.name,file,seconds:a.duration,links:document.querySelectorAll('#sources a').length})
     }
   }
   return records
 })
 assert.equal(result.length,count)
 assert.ok(result.every(t=>t.seconds>=11.99&&t.seconds<16.2&&t.links>=1))
 for(const [width,height] of [[1280,720],[820,950],[390,844],[320,640]]){
   await p.setViewportSize({width,height})
   await p.evaluate(()=>choose(7))
   await p.waitForTimeout(80)
   const overflow=await p.evaluate(()=>[document.body,document.querySelector('main'),document.querySelector('.listen')].some(e=>e.scrollWidth>e.clientWidth+1))
   assert.ok(!overflow,'overflow at '+width)
   if(width===390)await p.screenshot({path:'.local/listening-mobile.png'})
 }
 await p.click('#browse')
 await p.fill('#find','口腔音')
 await p.locator('#choices button').first().click()
 assert.ok(!await p.isVisible('#rail'))
 assert.equal(await p.locator('#issue').innerText(),'')
 assert.deepEqual(errors,[])
 console.log('A/B at the same timestamp, seekable media, '+count+' local clips, source links, search and four layouts passed.')
 fs.writeFileSync('.local/fit/media-check.json',JSON.stringify(result,null,2))
}finally{await b.close()}
