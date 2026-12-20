import assert from 'node:assert/strict'
import fs from 'node:fs'
import {chromium} from 'playwright'
import {createHub} from '../control/hub.mjs'

const port=43139
const hub=createHub(port)
const url=await hub.listen()
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
const {key}=JSON.parse(fs.readFileSync('.local/studio-'+port+'.json','utf8'))
const state=async()=> (await (await fetch(url+'/api/state',{headers:{authorization:'Bearer '+key}})).json()).state
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true})
  page.on('pageerror',e=>errors.push(String(e)))
  page.setDefaultTimeout(8500)
  await page.goto(url)
  await page.waitForSelector('#scope:visible')
  await page.click('#play')
  await page.waitForFunction(()=>document.querySelector('#meter-0').textContent!=='−∞')
  const bars=async()=>page.evaluate(()=>['osc-0','osc-1','spectrum'].map(id=>{
    const c=document.getElementById(id)
    const x=c.getContext('2d').getImageData(0,0,c.width,c.height)
    let total=0
    for(let i=3;i<x.data.length;i+=4)total+=x.data[i]
    return total
  }))
  const a=await bars()
  assert.ok(a.every(v=>v>0))
  await page.waitForTimeout(415)
  assert.notDeepEqual(await bars(),a)
  await page.click('#plot-history')
  await page.waitForSelector('#time-ticks:visible')
  // Energy moves through the history, but need not rise monotonically.
  // Look for new measured energy near the right edge and shifting columns.
  const history=async()=>page.evaluate(()=>{
    const c=document.getElementById('spectrum')
    const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    const cols=new Array(c.width).fill(0)
    for(let i=3;i<a.length;i+=4)cols[(i>>2)%c.width]+=a[i]
    return cols.slice(-Math.floor(c.width*.47))
  })
  const first=await history()
  await page.waitForFunction(()=>{
    const c=document.getElementById('spectrum')
    const n=Math.floor(c.width*.33)
    const a=c.getContext('2d').getImageData(c.width-n,0,n,c.height).data
    const cols=new Set()
    for(let i=3;i<a.length;i+=4)if(a[i]>20)cols.add((i>>2)%n)
    return cols.size>=n*.28
  })
  await page.waitForTimeout(430)
  assert.notDeepEqual(await history(),first)
  await page.click('#mute')
  await page.waitForFunction(()=>['#meter-0','#meter-1'].every(e=>document.querySelector(e).textContent==='−∞'))
  const time=(await state()).time
  await page.waitForTimeout(390)
  assert.ok((await state()).time>time)
  await page.click('#mute')
  await page.keyboard.press('v')
  assert.ok(!await page.isVisible('#scope'))
  await page.keyboard.press('v')
  assert.ok(await page.isVisible('#scope'))
  await page.click('#settings')
  assert.ok(!await page.isVisible('#scope'))
  await page.keyboard.press('Escape')
  await page.click('#hide')
  assert.ok(!await page.isVisible('#scope'))
  await page.keyboard.press('Escape')
  await page.click('#programs')
  await page.locator('#program-list button').filter({hasText:'靠近一点'}).click()
  await page.waitForFunction(()=>document.querySelector('#forces').textContent.includes('间距'))
  await page.waitForTimeout(930)
  const close=(await state()).mouth
  assert.ok(close.side==='left'&&close.gapMm<36)
  await page.screenshot({path:'.local/observation.png'})
  await page.click('#cancel')
  await page.click('#library')
  await page.fill('#search','麦杆')
  await page.click('[data-item="26"]')
  await page.getByRole('button',{name:'打圈',exact:true}).click()
  await page.getByRole('button',{name:'耳道',exact:true}).click()
  await page.fill('#insertion','64')
  await page.waitForFunction(()=>document.querySelector('#forces').textContent.includes('mm  '))
  const views=[[1440,900],[1067,915],[768,1024],[844,390],[390,844],[360,680],[320,568]]
  for(const [width,height] of views){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(330)
    const sizes=await page.evaluate(()=>{
      const rect=id=>document.querySelector(id).getBoundingClientRect()
      const a=rect('#scope')
      const overlaps=id=>{
        const b=rect(id)
        return !!(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)
      }
      return {occlusion:['#method','header','.deck'].filter(overlaps),
        overflow:[...document.querySelectorAll('#scope,#forces>div,.actions')].some(x=>x.scrollWidth>x.clientWidth+2),
        contained:a.x>=0&&a.right<=innerWidth&&a.top>0&&a.bottom<innerHeight}
    })
    assert.deepEqual(sizes,{occlusion:[],overflow:false,contained:true},'panel layout '+width+'x'+height+': '+JSON.stringify(sizes))
  }
  await page.screenshot({path:'.local/observation-phone.png'})
  await page.setViewportSize({width:390,height:844})
  await page.click('#touch')
  await page.waitForTimeout(700)
  await page.mouse.move(131,423)
  await page.mouse.down()
  await page.waitForTimeout(390)
  const aimed=await state()
  assert.ok(aimed.left.forceN>0&&aimed.right.forceN<.005,'phone panel pointer')
  await page.mouse.up()
  await page.click('#analyze')
  await page.reload()
  await page.waitForSelector('#analyze')
  assert.ok(!await page.isVisible('#scope'))
  await page.click('#analyze')
  assert.ok(await page.isVisible('#time-ticks'))
  assert.deepEqual(errors,[])
  console.log('Stereo PCM meter, spectrum, six-second history, mute, performance, touch, persistence and seven layouts passed.')
}finally{ await browser.close();hub.close() }
