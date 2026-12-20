import test from 'node:test'
import assert from 'node:assert/strict'
import {createStudio} from '../tools/render.mjs'
import {indexFor,sharedGrip,catalog} from '../src/engine/catalog.ts'
import {parseScore,totalSeconds} from '../control/schema.mjs'
import {RATE} from '../src/engine/studio.ts'
import {radii} from '../src/engine/bowl.ts'
import close from '../examples/close.json' with {type:'json'}
import study from '../examples/study.json' with {type:'json'}
const studio=(id,opt={})=>createStudio({tool:indexFor(id),...opt})
function tick(s,seconds){
  const left=new Float32Array(Math.round(seconds*RATE)),right=left.slice()
  s.render(left,right)
  return [left,right]
}
const power=x=>x.reduce((v,n)=>v+n*n,0)/x.length
const send=(s,steps)=>s.send({type:'score',score:parseScore({steps}),append:false})
const set=(s,settings)=>s.send({type:'settings',value:{...s.config,...settings}})
const grab=(s,i,x,y,g=.76)=>s.send({type:'gesture',index:i,data:{u:0,v:0,gap:0,strength:g,xyz:[x,y,92]}})
const ratio=([l,r])=>10*Math.log10(power(l)/power(r))
test('both requested mouth tracks produce one travelling aperture with a quiet crossover',()=>{
  const s=studio('kiss',{wet:0})
  const intro=s.frame().time
  tick(s,.65)
  assert.ok(s.frame().lips.xyz[0]<-85&&s.frame().lips.gap<20)
  assert.ok(ratio(tick(s,3))>6)
  let far=false,switched=false
  for(let j=0;j<82;j++){
    tick(s,.04)
    const {lips,hands}=s.frame()
    assert.ok(!hands[0].energy||!hands[1].energy,'two mouths')
    if(lips.gap>90){
      far=true
      assert.ok(Math.max(hands[0].energy,hands[1].energy)<.12)
    }
    if(lips.side>0&&lips.gap<20)switched=true
  }
  assert.ok(far&&switched&&s.frame().time>intro+6.8)
  assert.ok(ratio(tick(s,2))< -6)
})
test('mouth distance and movement share a single pose in touch and score modes',()=>{
  const s=studio('mouth',{mode:'touch'})
  assert.equal(power(tick(s,.4)[0]),0)
  s.send({type:'gesture',index:1,data:{u:2,v:5,strength:.72,gap:0}})
  tick(s,.8)
  const near=s.frame().lips
  assert.equal(near.side,1)
  assert.ok(near.gap<24)
  assert.deepEqual(s.frame().hands[1].xyz,near.xyz)
  s.send({type:'gesture',index:1,data:null})
  tick(s,.8)
  assert.ok(s.frame().lips.gap>127)
  assert.ok(power(tick(s,.3)[1])<1e-9)
  send(s,[{seconds:4,left:{tool:'mouth',distance:-46}}])
  tick(s,1.5)
  assert.ok(s.frame().lips.gap>near.gap+31)
})
test('a paired grip translates without clicking. Tube release follows extension, then dies away',()=>{
  const s=studio('tube',{mode:'touch',wet:0})
  tick(s,.4)
  grab(s,0,-61,6);grab(s,1,55,6)
  tick(s,1)
  grab(s,0,-51,6);grab(s,1,65,6)
  const moved=power(tick(s,.34)[0])
  const first=s.frame().hands[0].stroke
  grab(s,1,138,6)
  const pulled=power(tick(s,.34)[0])
  assert.ok(s.frame().hands[0].stroke>first+.22)
  assert.ok(pulled>moved*15&&pulled>1.e-7)
  tick(s,.9)
  assert.ok(power(tick(s,.3)[1])<1e-10)
})
test('the snapshot reflects two independent hands until gestures and props match',()=>{
  const s=studio('brush')
  send(s,[{seconds:1.5,left:{tool:'tube'},right:{tool:'tape'}},{seconds:2,left:{tool:'straw',motion:'twist'},right:{tool:'straw',motion:'twist'}}])
  tick(s,1)
  assert.ok(s.frame().hands.every(p=>!p.paired))
  tick(s,1.2)
  const [a,b]=s.frame().hands
  assert.ok(a.paired&&b.paired&&a.stroke===b.stroke)
  assert.ok(sharedGrip('straw','twist'))
  send(s,[{seconds:2,right:{tool:'麦秆',zone:'canal',depth:.7}}])
  tick(s,.9)
  assert.ok(!s.frame().hands[1].air&&s.frame().hands[1].insertion>.34)
})
test('liquid flow produces successive parcels and closed vessels exhibit different rates',()=>{
  const totals=[]
  for(const id of ['stream','sakura']){
    const s=studio(id)
    let last=0
    for(let i=0;i<55;i++){
      tick(s,.1)
      const p=s.frame().hands[0]
      assert.ok(p.flow>=0&&p.flow<=1&&p.fill>=0&&p.fill<=1&&p.beads>=last)
      last=p.beads
    }
    assert.ok(last>3)
    totals.push(last)
  }
  assert.ok(totals[0]>totals[1]*1.6)
})
test('beads stay inside the bowl, move relative to it, and snapshots are immutable',()=>{
  const s=studio('soup')
  tick(s,.72)
  const before=s.frame().hands[0].bowl.positions
  const copy=before.slice()
  assert.equal(before.length,radii.length*3)
  let movement=0
  for(let k=0;k<32;k++){
    tick(s,.08)
    const p=s.frame().hands[0].bowl.positions
    for(let i=0;i<radii.length;i++){
      assert.ok(Math.hypot(p[i*3],p[i*3+2])+radii[i]<27.81)
      movement+=Math.abs(p[i*3]-copy[i*3])
    }
  }
  assert.ok(movement>60)
  assert.deepEqual(before,copy)
})
test('candy continues dissolving after the packet stops. Both pressure and motion release to rest',()=>{
  const s=studio('candy')
  let delayed=false
  for(let i=0;i<64;i++){
    tick(s,.05)
    const p=s.frame().hands[0]
    if(p.flow===0&&p.candy.wet>.05)delayed=true
  }
  assert.ok(delayed)
  set(s,{mode:'touch'})
  tick(s,4)
  assert.equal(s.frame().hands[0].candy.wet,0)
  assert.ok(power(tick(s,.5)[0])<1e-8)
})
test('gestures switch through release and pause retains the new request',()=>{
  const s=studio('tofu')
  tick(s,.55);set(s,{technique:'press'})
  tick(s,.12)
  assert.ok(s.frame().change>.3&&s.frame().hands[0].air)
  s.send({type:'run',value:false})
  tick(s,.33)
  assert.equal(s.frame().hands[0].technique,'press')
  assert.ok(!s.frame().hands[0].air)
})
test('demo plans use the public score format and cover all featured gestures',()=>{
  assert.equal(totalSeconds(parseScore(study)),68)
  assert.equal(totalSeconds(parseScore(close)),28)
  for(const m of catalog)for(const technique of m.options){
    assert.equal(parseScore({steps:[{seconds:2,...(m.id==='tail'?{tail:{side:'right',motion:technique}}:{left:{tool:m.id,motion:technique}})}]}).steps.length,1)
  }
})
test('mouth motion is continuous when a touch is released in the middle of an ear change',()=>{
  const s=studio('lick',{mode:'touch'})
  let last,maximum=0
  const got=new Set(),l=new Float32Array(32),r=l.slice()
  for(const [side,seconds]of [[0,.97],[1,.54],[-1,1.15],[1,.82],[0,.32],[-1,1.32]]){
    for(let j=0;j<2;j++)s.send({type:'gesture',index:j,data:side===j?{u:0,v:0,strength:.6,gap:0}:null})
    for(let j=0;j<seconds*1500;j++){
      s.render(l,r)
      const p=s.frame().lips
      got.add(p.take)
      if(last)maximum=Math.max(maximum,Math.hypot(...p.xyz.map((n,i)=>n-last.xyz[i])))
      last=p
    }
  }
  assert.ok(got.has('across')&&got.has('riseR'))
  assert.ok(last.gap>165)
  assert.ok(maximum<12,'displacement in mm '+maximum)
})
test('a new mouth track never reveals an inactive hand from an earlier cue',()=>{
  const s=studio('brush')
  send(s,[{seconds:2,left:{tool:'mouth'}},{seconds:3,right:{tool:'kiss'}}])
  tick(s,2.07)
  const f=s.frame()
  assert.equal(f.lips.take,'across')
  assert.equal(f.hands[1].tool,indexFor('kiss'))
  assert.equal(f.visible[0],false)
})
