// Validate the actual projection and joint solution, sharing the same
// landmarks and motion snapshots as the live WebGL renderer.
import {strict as assert} from 'node:assert'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {createStudio} from '../tools/render.mjs'
import {catalog,earTools} from '../src/engine/catalog.ts'
import {handUnit,registration,TABLE,PALM_BREADTH,LENS} from '../src/stage/scale.ts'
import fs from 'node:fs'

const sizes=[[1440,900],[1067,915],[390,844],[844,390],[320,640],[768,1024]]
const units=Object.fromEntries(Object.keys(registration).map(k=>[k,handUnit(k)]))
const vite=await createServer({server:{port:43135,host:'127.0.0.1',strictPort:true,open:false},logLevel:'error'})
await vite.listen()
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:[...(process.env.WHALE_SOFTWARE?['--use-angle=swiftshader','--disable-gpu-compositing']:[]),'--enable-unsafe-swiftshader','--mute-audio']})
const rows=[]
const errors=[]
const step=6000
const buf=new Float32Array(step),bufR=buf.slice()
const extreme=(tool,technique,zone='roam')=>{
  const s=createStudio({tool,technique,zone,insertion:1,mode:'touch',force:1})
  const frames=[]
  const pts=[[198,74,16],[218,-66,115],[19,-66,-91],[216,100,-91],[19,100,115],[80,-42,95],[212,-22,-57],[180,26,88]]
  for(let j=0;j<pts.length;j++){
    for(let k=0;k<2;k++) {
      const [x,y,z]=pts[k?(j+3)%pts.length:j]
      s.send({type:'gesture',index:k,data:{gap:0,strength:.86,xyz:[(k?1:-1)*x,y,z],u:(x-110)/5,v:y*.27}})
    }
    s.render(buf,bufR);s.render(buf,bufR);s.render(buf,bufR)
    frames.push(s.frame())
  }
  return frames
}
const sample=(tool,technique,zone='roam',duration=4)=>{
  const s=createStudio({tool,technique,zone,insertion:.88})
  const frames=[]
  for(let j=0;j<duration*8;j++){
    s.render(buf,bufR)
    frames.push(s.frame())
  }
  return frames
}
try{
  const page=await b.newPage({viewport:{width:1440,height:900}})
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(vite.resolvedUrls.local[0])
  await page.waitForFunction(()=>!!window.stage)
  await page.evaluate(()=>{
    stage.renderer.setAnimationLoop(null)
    stage.renderer.render=()=>stage.scene.updateMatrixWorld()
    stage.pausedMotion=true
    stage.previous=0
  })
  const switching=createStudio(),l=new Float32Array(1920),r=l.slice()
  for(const [tool,m]of catalog.entries()){
    const jobs=m.options.map(a=>[a,'roam'])
    if(earTools.includes(m.id))jobs.push([m.id==='straw'?'circle':m.action,'canal'])
    for(const [motion,zone] of jobs){
      const name=m.id+'/'+motion+(zone==='canal'?'/canal':'')
      const frames=[...sample(tool,motion,zone,m.player==='mouth'?8:4),...extreme(tool,motion,zone)]
      if(zone==='roam'){
        switching.send({type:'settings',value:{...switching.config,tool,technique:motion}})
        for(let t=0;t<19;t++){
          switching.render(l,r)
          frames.push(switching.frame())
        }
      }
      const measures=await page.evaluate(({frames,name,units,registration,palm,lens})=>{
        let count=0,minW=9,maxW=0,maxAngle=0,maxX=0,minY=500,maxZ=-999,minZ=999,maxLink=0,maxLip=0,at=0
        for(const f of frames){
          stage.frame=f;stage.draw(stage.previous+33)
          if(f.lips?.reach>.25){
            const a=stage.actress
            const root=a.root
            const lip=root.localToWorld(a.lip.clone()).multiplyScalar(1000)
            maxLip=Math.max(maxLip,lip.distanceTo(lip.clone().fromArray(f.lips.xyz)))
          }
          for (const actor of stage.hands) {
            if(!actor.root.visible)continue
            count++
            const h=actor.hand
            const style=Object.keys(h.skin).find(x=>h.skin[x].visible)
            const s=registration[style],k=units[style]
            const atPalm=h.grip.clone()
            if(style==='rub')atPalm.set(0,-7,9)
            else atPalm.set((s.palmX-s.x)*(style==='palm'?-k:k),(s.y-s.palmY)*k,0)
            const vertex=dx=>h.fore.localToWorld(atPalm.clone().add(atPalm.clone().set(dx,0,0))).project(stage.camera)
            const a=vertex(-.5*palm),b=vertex(.5*palm)
            const gate=stage.fovHeight
            let span=Math.hypot((b.x-a.x)*stage.camera.aspect,b.y-a.y)*gate*.5/palm
            if(h.rubbing.shape.visible){
              // The edge-on pose foreshortens the width. Check true size
              // against the other hands, then measure its camera scale at
              // the hand's actual depth. Keep the projected bound as well.
              const box=h.rubbing.shape.children[0].geometry.boundingBox
              const width=box.max.x-box.min.x
              if(Math.abs(width-palm)>.045*palm||span<.40||span>1.25)throw Error('Rubbing hand breadth '+[width,span])
              const centre=h.fore.localToWorld(h.grip.clone().set(0,-7,9))
              const bound=dx=>centre.clone().add(centre.clone().set(dx*.001,0,0)).project(stage.camera)
              span=Math.abs(bound(.5*width).x-bound(-.5*width).x)*stage.camera.aspect*gate*.5/palm
            }
            minW=Math.min(minW,span)
            maxW=Math.max(maxW,span)
            const angle=h.along.angleTo(h.wrist.clone().sub(h.elbow))*180/Math.PI
            if(angle>maxAngle){maxAngle=angle;at=f.time}
            minY=Math.min(minY,h.cuff.y-12,h.elbow.y-21)
            maxZ=Math.max(maxZ,h.cuff.z);minZ=Math.min(minZ,h.cuff.z)
            const distal=h.wrist.distanceTo(h.elbow),proximal=h.pivot.distanceTo(h.elbow)
            maxLink=Math.max(maxLink,Math.abs(distal-148),Math.abs(proximal-176))
            for(const v of [h.cuff,h.elbow,h.wrist]){
              maxX=Math.max(maxX,(Math.abs(v.x)+24)*lens/(lens-v.z))
            }
            maxX=Math.max(maxX,gate*.5*stage.camera.aspect*Math.max(Math.abs(a.x),Math.abs(b.x)))
          }
        }
        return {name,count,minW,maxW,maxAngle,maxX,minY,minZ,maxZ,maxLink,maxLip,at}
      },{frames,name,units,registration,palm:PALM_BREADTH,lens:LENS})
      rows.push(measures)
    }
  }
  const frames=[0,2,12,16,22,28,29,31,37].map(i=>sample(i,catalog[i].action,'roam',1)[6])
  let reference=null
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    const result=await page.evaluate(frames=>{
      stage.resize()
      return frames.map(f=>{
        stage.frame=f;stage.draw(stage.previous+33)
        const h=stage.hands[0].hand
        return [stage.actress.root.scale.x,h.fore.position.x,h.wrist.y,h.elbow.x,h.cuff.y]
      })
    },frames)
    if(reference)assert.deepEqual(result,reference,'body and hands must share a fixed scale')
    reference=result
  }
  assert.deepEqual(errors,[])
  fs.mkdirSync('.local',{recursive:true})
  fs.writeFileSync('.local/fit-audit.json',JSON.stringify(rows,null,1))
  const visible=rows.filter(r=>r.count)
  const max=key=>Math.max(...visible.map(r=>r[key]))
  const min=key=>Math.min(...visible.map(r=>r[key]))
  console.log('frames',visible.reduce((s,m)=>s+m.count,0),'hand poses',rows.length,'methods/zones',sizes.length,'screens')
  console.log('wrist max',max('maxAngle').toFixed(1),'palm scale',min('minW').toFixed(2),max('maxW').toFixed(2),'reach',max('maxX').toFixed(1),'floor',min('minY').toFixed(1),'link',max('maxLink').toFixed(1),'lip error',Math.max(...rows.map(r=>r.maxLip)).toFixed(4))
  for(const a of rows)assert.ok(a.maxLip<.15,'mouth landmark '+a.name)
  assert.ok(min('minY')>TABLE-1)
  assert.ok(min('minW')>.82&&max('maxW')<1.25)
  assert.ok(max('maxAngle')<26,'wrist flexion')
  assert.ok(max('maxX')<=269,'portrait framing')
  assert.ok(max('maxLink')<.1,'upper arm and forearm lengths')
}finally{
  await b.close()
  await vite.close()
}
