import test from 'node:test'
import assert from 'node:assert/strict'
import {createStudio,atlas,envelope} from '../tools/render.mjs'
import {RATE} from '../src/engine/studio.ts'
import {catalog,ids,indexFor,TAIL} from '../src/engine/catalog.ts'
import {Pinna} from '../src/engine/models.ts'
import {parseScore} from '../control/schema.mjs'
import example from '../examples/whale.json' with {type:'json'}

function render(s,seconds) {
  const l=new Float32Array(Math.round(RATE*seconds)),r=l.slice()
  s.render(l,r)
  return [l,r]
}
const energy=y=>y.reduce((a,x)=>a+x*x,0)/y.length
const ratio=(l,r)=>10*Math.log10(energy(l)/energy(r))
const play=(s,v)=>s.send({type:'run',value:v})
const touch=(s,index=0,u=3,v=0)=>s.send({type:'gesture',index,data:{u,v,gap:0,strength:.91}})
const release=(s,index=0)=>s.send({type:'gesture',index,data:null})
const score=(s,value,append=false)=>s.send({type:'score',score:parseScore(value),append})

test('catalog resolves every item from the supplied menu, in Chinese and by stable id',()=>{
  assert.equal(new Set(ids).size,catalog.length)
  const menu='口腔音所有 黑洞 搓手 松塔 化妆刷 宽胶带 舔耳 沙包 棉签 海绵擦 海绵针 捂耳 香包 卡牌 伸缩管 雪绒球 木勺 麦杆 亲亲 刮刮板 跳跳糖 海绵心 水豆腐 红绵绵 流水线 鹅毛棒 雪糕棍 响纸球 樱花瓶 木头汤 刺刺球 睫毛刷 粘稠音'
  for(const name of menu.split(' ')) {
    const i=indexFor(name)
    assert.ok(i>=0,name)
    assert.equal(parseScore({steps:[{seconds:1,left:{tool:name}}]}).steps[0].left.tool,ids[i])
  }
  assert.equal(indexFor('尾鳍'),TAIL)
  assert.equal(atlas.length,72*19*130)
  assert.equal(envelope.length,65*81*6)
  const p=new Pinna(envelope)
  assert.ok(p.height(3,-4,0)>p.height(2,-4,0))
})

test('fixed-step sound is independent of display FPS and buffer partition',()=>{
  const a=createStudio(),b=createStudio()
  score(a,example);score(b,example)
  const [l,r]=render(a,1.5)
  let n=0
  for(const len of [107,512,1023,2733,9681,57944]) {
    const x=new Float32Array(len),y=x.slice()
    b.render(x,y)
    assert.deepEqual(x,l.subarray(n,n+len))
    assert.deepEqual(y,r.subarray(n,n+len))
    n+=len
  }
  assert.equal(n,l.length)
})
test('no contact produces silence, a stationary brush settles, strokes resume, lift decays',()=>{
  const s=createStudio({mode:'touch'})
  assert.equal(energy(render(s,.6)[0]),0)
  touch(s)
  assert.ok(energy(render(s,.15)[0])>1e-6)
  render(s,.7)
  assert.ok(energy(render(s,.4)[0])<1e-10)
  touch(s,0,9,20)
  assert.ok(energy(render(s,.12)[0])>1e-5)
  release(s)
  render(s,.75)
  assert.ok(energy(render(s,.4)[0])<1e-10)
})
test('the left and right measurements reverse when the listener turns around',()=>{
  const s=createStudio({focus:'left',wet:0})
  const stereo=ratio(...render(s,3))
  assert.ok(stereo>6,'expected left dominance '+stereo)
  s.send({type:'listener',rotation:[0,1,0,0]})
  assert.ok(ratio(...render(s,3)) < -6)
  assert.ok(ratio(...render(createStudio({focus:'right'}),3))<-6)
  const [l,r]=render(createStudio({spread:0,wet:0}),2)
  assert.ok(Math.abs(ratio(l,r))<.1)
})
test('extra pressure changes contact force and energy',()=>{
  const data=[0,1].map(force=>{
    const s=createStudio({mode:'touch',force})
    touch(s)
    render(s,.35)
    const f=s.hands[0].p.force
    touch(s,0,11,-17)
    return [f,energy(render(s,.15)[0])]
  })
  assert.ok(data[1][0]>data[0][0]*2)
  assert.ok(data[1][1]>data[0][1])
})
test('every instrument is audible, finite and peak-limited at both volume extremes',()=>{
  for(const [i,m] of catalog.entries()) {
    const s=createStudio({tool:i,force:1,tempo:1.52,volume:1})
    const [l,r]=render(s,2.35)
    for(const c of [l,r]) {
      const peak=c.reduce((p,x)=>Math.max(p,Math.abs(x)),0)
      assert.ok(peak>.001&&peak<=.680001,m.id+' peak '+peak)
      assert.ok(energy(c)>1e-7,m.id+' too quiet')
    }
    s.send({type:'settings',value:{...s.config,muted:true}})
    render(s,.23)
    assert.ok(energy(render(s,.05)[0])<1e-12,m.id)
  }
})
test('legacy mixed scores park both props during a tail pass and preserve the queue',()=>{
  const s=createStudio()
  const cue={seconds:2,left:{tool:'brush'},right:{tool:'wood',cycles:3},tail:{side:'left',motion:'circle'}}
  score(s,{steps:[cue]})
  render(s,.88)
  const f=s.frame()
  assert.equal(f.tail.side,-1)
  assert.equal(f.hands[1].tool,4)
  assert.equal(f.hands[0].tool,0)
  assert.deepEqual(f.visible,[false,false])
  for(let side=0;side<2;side++){
    assert.equal(f.hands[side].swap,1)
    assert.equal(f.trace.sources[side].rms,0)
    assert.equal(f.hands[side].force,0)
  }
  assert.ok(f.tail.force>0)
  score(s,{steps:[{seconds:1.7,tail:{side:'right'}}],end:'rest'},true)
  assert.ok(s.frame().score.remaining>2.7)
  render(s,2)
  assert.equal(s.frame().tail.side,1)
  render(s,1.4)
  assert.ok(s.frame().score.waiting)
  assert.ok(s.running)
  score(s,{steps:[{seconds:.91,right:{tool:'glass'}}]},true)
  render(s,1.23)
  assert.ok(!s.running)
})
test('sleep timer measures audio time and pauses to silence',()=>{
  const s=createStudio()
  s.send({type:'timer',seconds:1.5})
  render(s,.5)
  play(s,false)
  render(s,.85)
  assert.ok(Math.abs(s.frame().left-1)<.001)
  play(s,true)
  const [y]=render(s,1.5)
  assert.equal(s.frame().left,0)
  assert.ok(!s.running)
  assert.equal(energy(y.subarray(RATE+2)),0)
})
test('invalid schedules, tool ids, overspeed, non-monotonic paths and out-of-range values fail closed',()=>{
  const bad=[{seconds:1,left:{tool:'bad'}},{seconds:0},{seconds:1,left:{tool:'tail'}},
    {seconds:1,right:{tool:'wood',cycles:6}},{seconds:1,left:{tool:'wood',pressure:-1}},
    {seconds:1,left:{tool:'brush',path:[[0,0,0,0],[.5,0,0,0],[.4,0,0,0],[1,0,0,0]]}},
    {seconds:1,left:{tool:'brush',path:[[0,0,0,0],[1,Infinity,0,0]]}}]
  for(const entry of bad)assert.throws(()=>parseScore({steps:[entry]}))
})
test('a quick wood click still produces one bounded impact',()=>{
  const s=createStudio({mode:'touch',tool:4})
  touch(s)
  release(s)
  assert.ok(energy(render(s,.4)[0])>1e-6)
  assert.ok(s.hands[0].p.force<.001)
})
test('water movement produces sound in free space and loses energy at rest',()=>{
  const s=createStudio({tool:indexFor('tofu'),mode:'touch'})
  const start=render(s,.3)
  assert.ok(energy(start[0])<1e-10)
  s.send({type:'gesture',index:0,data:{xyz:[-198,74,16],u:0,v:0,gap:0,strength:.64}})
  const l=render(s,.28)[0]
  assert.ok(energy(l)>1e-6)
  const p=s.frame().hands[0]
  assert.equal(p.force,0)
  assert.ok(p.air && p.xyz[0]<-185 && p.xyz[1]>69)
  render(s,3.5)
  assert.ok(energy(render(s,.15)[0])<1e-9)
})
test('waveguide and thumb pressure are independent. Equal cadence, different canal response',()=>{
  const tones=[]
  for(const depth of [.1,.9]) {
    const s=createStudio()
    score(s,{steps:[{seconds:4,left:{tool:'swab',motion:'circle',zone:'canal',depth,cycles:3,pressure:.55}}]})
    render(s,1)
    const y=render(s,2)[0]
    const h=s.frame().hands[0]
    assert.ok(Math.abs(h.insertion-depth)<.01)
    assert.ok(h.force>0)
    let diff=0
    for(let i=1;i<y.length;i++)diff+=(y[i]-y[i-1])**2
    tones.push(diff/y.length/energy(y))
  }
  assert.ok(tones[0]>tones[1]*3, JSON.stringify(tones))
})
test('3D path uses actual orientation and ends close to a requested position',()=>{
  const s=createStudio()
  score(s,{steps:[{seconds:3,right:{tool:'水豆腐',motion:'shake',path3d:[[0,166,-4,-72,.21],[.5,75,44,85,.54],[1,76,45,86,.44]]}}]})
  render(s,1.75)
  const p=s.frame().hands[1]
  assert.ok(p.air&&Math.abs(p.xyz[0]-75)<3&&p.xyz[2]>81)
  assert.ok(p.grip>.3)
  assert.throws(()=>parseScore({steps:[{seconds:1,right:{tool:'swab',motion:'shake'}}]}))
})
test('normalization and soft limits are stable across every menu technique',()=>{
  for(const [tool,m] of catalog.entries())for(const technique of m.options){
    const s=createStudio({tool,technique})
    const [l,r]=render(s,2.2)
    const peak=l.reduce((v,x,i)=>Math.max(v,Math.abs(x),Math.abs(r[i])),0)
    assert.ok(peak<.681&&peak>.0001,m.id+' '+technique+' peak '+peak)
    const frame=s.frame()
    assert.ok(Number.isFinite(frame.hands[0].mmPerSecond??frame.hands[0].speed))
  }
})
