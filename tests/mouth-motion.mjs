import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'
import {sequences} from '../src/engine/pose-data.ts'
import {createStudio} from '../tools/render.mjs'
import {indexFor} from '../src/engine/catalog.ts'
import {mkdirSync} from 'node:fs'
const server=await createServer({server:{host:'127.0.0.1',port:43147,open:false,strictPort:true},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
const errors=[]
mkdirSync('.local/anim',{recursive:true})
const s=createStudio({tool:indexFor('lick')})
const l=new Float32Array(400),r=l.slice()
const samples=new Map(),near=new Map()
function segment(count,c){
  if(c)s.send({type:'settings',value:{...s.config,...c}})
  for(let i=0;i<count;i++){
    s.render(l,r)
    const f=s.frame(),p=f.lips
    if(p){
      if(p.cel&&p.cel<sequences[p.take].points.length-1)samples.set(p.take+'-'+p.cel,f)
      if(p.reach>.999&&(!near.has(p.side)||near.get(p.side).lips.opening<p.opening))near.set(p.side,f)
    }
  }
}
segment(350,{focus:'left'})
segment(550,{focus:'right'})
segment(210,{mode:'touch'})
segment(300,{mode:'auto',focus:'right'})
segment(144,{mode:'touch'})
segment(240,{mode:'auto',focus:'left'})
segment(144,{mode:'touch'})
const expected=Object.values(sequences).reduce((n,x)=>n+x.points.length-2,0)
assert.equal(samples.size,expected)
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())&&!m.text().includes('ReadPixels'))errors.push(m.text().slice(0,170))})
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(()=>window.stage)
  const result=await page.evaluate(async frames=>{
    const a=stage.actress,bank=a.motion
    stage.renderer.setAnimationLoop(null)
    stage.previous=0
    let maxError=0,peak=0,missed=0
    const initial=Array.from(a.portrait.geometry.attributes.position.array)
    let t=0
    for(const f of frames){
      await bank.prepare(f.lips)
      stage.frame=f
      stage.draw(t+=1000/30)
      if(!a.portrait.material.uniforms.cel.value||bank.selected!==f.lips.take+'-'+f.lips.cel)missed++
      const lip=a.root.localToWorld(a.lip.clone()).multiplyScalar(1000)
      maxError=Math.max(maxError,lip.distanceTo(lip.clone().fromArray(f.lips.xyz)))
      peak=Math.max(peak,stage.renderer.info.memory.textures)
      const pose=a.portrait.geometry.attributes.position.array
      if(initial.some((n,i)=>n!==pose[i]))throw Error('Actor surface changed')
    }
    return {maxError,missed,peak}
  },Array.from(samples.values()))
  assert.equal(result.missed,0)
  assert.ok(result.maxError<.15)
  assert.ok(result.peak<72)
  for(const [side,f] of near){
    await page.evaluate(frame=>{
      controls.hide(true);document.getElementById('reveal').hidden=true
      stage.frame=frame;stage.draw(stage.previous+30)
    },f)
    await page.screenshot({path:'.local/anim/side-'+side+'.png'})
  }
  await page.reload()
  await page.waitForFunction(()=>window.stage)
  await page.evaluate(end=>{
    const a=stage.actress
    const draw=a.animate.bind(a)
    window.strips={unique:[],delays:0,drawn:0,stalled:0}
    a.animate=(...args)=>{
      draw(...args)
      const f=args[4]
      if(!f||f.cel===0||f.cel===end[f.take])return
      const tag=f.take+'-'+f.cel
      if(a.motion.selected!==tag)strips.delays++
      if(a.portrait.material.uniforms.cel.value)strips.drawn++
      else strips.stalled++
      if(!strips.unique.includes(tag))strips.unique.push(tag)
    }
  },Object.fromEntries(Object.entries(sequences).map(([id,s])=>[id,s.points.length-1])))
  await page.click('#programs')
  await page.locator('#program-list button').filter({hasText:'靠近一点'}).click()
  await page.waitForFunction(()=>player.frame.time>7.4,undefined,{timeout:16000})
  const playback=await page.evaluate(()=>strips)
  console.log('All',samples.size,'cel positions and fixed mesh checked',result,'real time',playback.unique.length,'different cels,',playback.delays,'late ticks,',playback.stalled,'missed ticks')
  assert.ok(playback.unique.length>=22)
  assert.ok(playback.unique.filter(k=>k.startsWith('across-')).length>12,'One uninterrupted ear change')
  assert.ok(playback.stalled<10)
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await server.close()
}
