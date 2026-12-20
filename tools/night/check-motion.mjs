// Offline pose audit for the exact states recorded during the show.
// Runs the original transforms and wrist solver. Skip remeshing, shading,
// prop detail and drawing, which cannot affect the joint landmarks.
import fs from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {loadChapter} from './capture.mjs'
import {chapters} from './show.mjs'
import assert from 'node:assert/strict'
const root=process.argv[2]||'.local/concert'
const server=await createServer({server:{host:'127.0.0.1',port:43177,strictPort:true,open:false,watch:null,hmr:false},logLevel:'error'})
await server.listen()
const b=await chromium.launch({channel:'msedge',headless:true,args:[...(process.env.WHALE_SOFTWARE?['--use-angle=swiftshader','--disable-gpu-compositing']:[]),'--enable-unsafe-swiftshader','--mute-audio']})
try{
  const page=await b.newPage({viewport:{width:960,height:540}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  await page.goto(server.resolvedUrls.local[0]);await page.waitForFunction(()=>!!window.stage)
  await page.evaluate(async()=>{
    const {catalog}=await import('/src/engine/catalog.ts')
    const {TABLE}=await import('/src/stage/scale.ts')
    const {contactPlane}=await import('/src/stage/rub.ts')
    stage.renderer.setAnimationLoop(null)
    for(const arm of stage.hands){
      arm.tools=catalog.map(()=>arm.root.clone(false))
      arm.move=catalog.map(()=>()=>{})
      arm.hand.upper.update=arm.hand.lower.update=()=>{}
    }
    const root=stage.actress
    const near=stage.hands[1].hand
    const far=stage.hands[0].hand
    const vector=far.wrist.clone()
    const inverse=near.fore.matrixWorld.clone()
    const surface=far.palmRig.shape.children[0].geometry
    const pad=surface.boundingBox.min.z
    const other=vector.clone()
    const old=[null,null]
    let lastFin
    const swaps=[]
    const travel={frames:0,pivot:0,sleeve:0,elbow:0,wrist:0,peak:{pivot:0,sleeve:0,elbow:0,wrist:0}}
    const stats=window.motionCount={travel,frames:0,arms:0,covered:0,sliding:0,rigErrors:0,tailFrames:0,restsBroken:0,restingRms:0,swaps,paired:0,maxTilt:0,maxSlipError:0,maxAngle:0,linkError:0,floor:1e3,margin:1e3,gap:1e3,angleAt:0,gapAt:0}
    window.solveFrames=frames=>{
      for(const f of frames){
        stats.frames++
        const t=f.time
        stage.pan+=((f.levels[1]-f.levels[0])*6-stage.pan)*.04
        if(f.tail){
          stats.tailFrames++
          if(f.visible.some(Boolean)||f.lips)stats.restsBroken++
          stats.restingRms=Math.max(stats.restingRms,f.trace.sources[0].rms,f.trace.sources[1].rms)
          if(f.tail.swap>.85){
            root.animate(t,false,true,stage.pan,null)
            const fin=stage.fluke
            fin.update(f.tail,t,root.back)
            fin.fin.computeBoundingBox()
            const top=fin.fin.boundingBox.max.y
            const anchor=fin.curve.v0.x*f.tail.side
            if(lastFin&&t-lastFin.t<.02&&lastFin.side!==f.tail.side){
              swaps.push({at:t,clearance:TABLE-Math.max(top,lastFin.top),lateralStep:Math.abs(anchor-lastFin.anchor)})
            }
            lastFin={t,side:f.tail.side,top,anchor}
          }
        }
        if(f.turn||f.lips||!f.visible[0]&&!f.visible[1])continue
        const back=!!f.tail&&!(f.visible[0]&&f.visible[1])
        const body=back?root.back:root.root
        const contact=contactPlane(...f.hands)
        root.animate(t,false,true,stage.pan,null)
        if(back){
          const turn=f.visible[0]?1:-1
          body.scale.x=Math.abs(body.scale.x)*turn
          body.position.x=Math.abs(body.position.x)*turn
        }
        let palms=0,covered=false
        for(const side of [0,1]){
          const p=f.hands[side]
          if(!f.visible[side]||!['palm','hand'].includes(catalog[p.tool].player))continue
          const h=stage.hands[side],a=h.hand
          h.update(p,t,back,body,false,contact)
          stats.arms++
          if(catalog[p.tool].player==='palm'){
            const rig=a.palmRig
            palms++
            if(catalog[p.tool].id==='cover')covered=true
            if(rig.tips.length!==5||!rig.shape.visible||!rig.band.visible||
               rig.shape.children[0].geometry!==surface||Object.values(a.skin).filter(k=>k.visible).length!==1||
               rig.skin.uniforms.cupping.value===!!contact)stats.rigErrors++
          }
          // Measure the proximal section relative to an immobilized socket.
          // Never count deliberate off-stage prop swaps as shoulder travel.
          const joints={pivot:a.pivot.clone().sub(a.socket),sleeve:a.shoulder.clone().sub(a.socket),elbow:a.elbow.clone(),wrist:a.wrist.clone()}
          const prev=old[side]
          if(prev&&p.swap<.09&&prev.swap<.09&&prev.tool===p.tool&&back===prev.back&&t-prev.t<.019){
            travel.frames++
            for(const [name,v] of Object.entries(joints)){
              const step=v.distanceTo(prev.joints[name])
              travel[name]+=step
              travel.peak[name]=Math.max(travel.peak[name],step)
            }
          }
          old[side]={t,joints,back,swap:p.swap,tool:p.tool}
          const angle=a.along.angleTo(vector.subVectors(a.wrist,a.elbow))*180/Math.PI
          if(angle>stats.maxAngle){stats.maxAngle=angle;stats.angleAt=t}
          stats.linkError=Math.max(stats.linkError,Math.abs(a.wrist.distanceTo(a.elbow)-148),Math.abs(a.pivot.distanceTo(a.elbow)-176))
          stats.floor=Math.min(stats.floor,a.elbow.y-21-TABLE,a.cuff.y-12-TABLE)
          for(const q of [a.wrist,a.cuff,a.elbow]){
            stats.margin=Math.min(stats.margin,271-(Math.abs(q.x)+24)*755/(755-q.z))
          }
        }
        if(covered)stats.covered++
        if(palms&&contact)stats.sliding++
        if(contact&&f.hands.every((h,i)=>f.visible[i]&&h.swap<.1)){
          stats.paired++
          far.fore.updateWorldMatrix(true,false);near.fore.updateWorldMatrix(true,false)
          inverse.copy(near.fore.matrixWorld).invert().multiply(far.fore.matrixWorld)
          // The source table is the actual minimum z of the continuous
          // hand, so this is a lower bound for the two opposed volumes.
          const gap=pad-vector.set(0,0,pad).applyMatrix4(inverse).z
          if(gap<stats.gap){stats.gap=gap;stats.gapAt=t}
          const angle=vector.set(0,0,1).transformDirection(inverse).angleTo(other.set(0,0,-1))
          stats.maxTilt=Math.max(stats.maxTilt,angle)
          const tangent=vector.set(-Math.sin(contact.yaw)*Math.sin(contact.pitch),Math.cos(contact.pitch),Math.cos(contact.yaw)*Math.sin(contact.pitch))
          const slip=other.setFromMatrixPosition(near.fore.matrixWorld).sub(far.fore.position.clone().setFromMatrixPosition(far.fore.matrixWorld)).dot(tangent)*1000
          stats.maxSlipError=Math.max(stats.maxSlipError,Math.abs(slip-contact.stroke))
        }
      }
    }
  })
  for(const ch of chapters){
    const frames=loadChapter(root,ch)
    for(let i=0;i<frames.length;i+=250){
      await page.evaluate(frames=>window.solveFrames(frames),frames.slice(i,i+250).map(x=>JSON.parse(x)))
    }
  }
  const stats=await page.evaluate(()=>window.motionCount)
  fs.writeFileSync(root+'/kinematics.json',JSON.stringify(stats,null,2))
  console.log(stats)
  assert.equal(stats.frames,105840)
  assert.ok(stats.arms>100000&&stats.paired>3000)
  assert.ok(stats.covered>6500&&stats.sliding>3000)
  assert.equal(stats.rigErrors,0,'an open hand did not use the sole five-digit rig')
  assert.ok(stats.tailFrames>13000)
  assert.equal(stats.restsBroken,0,'Unexpected hand or prop during a seated tail pass')
  assert.ok(stats.restingRms<1e-9,'an active handheld source is audible during a tail pass')
  const changes=chapters.reduce((n,c)=>n+c.score.steps.filter((cue,i)=>i&&cue.tail&&c.score.steps[i-1].tail&&cue.tail.side!==c.score.steps[i-1].tail.side).length,0)
  assert.equal(stats.swaps.length,changes)
  assert.ok(stats.swaps.every(s=>s.clearance>8&&s.lateralStep<1),'tail switched above the desk or jumped across the waist')
  assert.ok(stats.maxAngle<26&&stats.linkError<.01&&stats.floor>0&&stats.margin>0)
  assert.ok(stats.travel.pivot>100&&stats.travel.sleeve>1000,'frozen upper arm')
  assert.ok(stats.gap>=0&&stats.gap<.1,'palm surfaces must approach without overlap')
  assert.ok(stats.maxTilt<.00001&&stats.maxSlipError<.001,'hand axes drift from the sound model')
  assert.deepEqual(errors,[])
}finally{await b.close();await server.close()}
