import {test} from 'node:test'
import assert from 'node:assert/strict'
import {experiment,difference} from '../src/engine/experiment.ts'
import {createStudio,envelope,atlas} from '../tools/render.mjs'
import {observation} from '../src/engine/observations.ts'
import {catalog,ids} from '../src/engine/catalog.ts'
import {parseScore} from '../control/schema.mjs'
import {RATE,STEP} from '../src/engine/studio.ts'

const tables=[envelope,atlas]
test('a pair of physical taps, one trajectory and two modal responses, is exactly repeatable',()=>{
  const a=experiment(tables,'wood',1),b=experiment(tables,'glass',1),c=experiment(tables,'glass',1)
  assert.equal(a.impact.filter(q=>q>.01).length,2)
  assert.equal(a.left.length,96000)
  assert.equal(difference(a,b).ticks,0)
  assert.ok(difference(a,b).frames>30000)
  assert.deepEqual(difference(b,c),{ticks:0,frames:0})
  const fast=experiment(tables,'glass',2.35)
  assert.equal(difference(fast,c).ticks,0)
  assert.equal(fast.frequency,c.frequency)
  assert.ok(fast.decay<c.decay)
  const tail=x=>x.left.slice(48000,60000).reduce((v,n)=>v+n*n,0)
  assert.ok(tail(fast)<tail(c)*.5)
  assert.throws(()=>experiment(tables,'glass',0))
})
test('observed input, excitation and source RMS are finite for every supported technique',()=>{
  const x=new Float32Array(1024),y=x.slice()
  for(const [index,item] of catalog.entries()){
    for(const technique of item.options){
      const s=createStudio({tool:index,technique})
      for(let k=0;k<38;k++){
        s.render(x,y)
        const f=s.frame(),p=f.tail??f.hands[0],t=f.trace.sources[f.tail?2:0]
        assert.equal(f.trace.frames,(k+1)*x.length)
        assert.equal(f.trace.ticks,f.trace.frames/STEP)
        assert.ok(Object.values(t).every(Number.isFinite))
        const o=observation(p,t)
        assert.ok(o.note&&o.motion)
        for(const lane of o.lanes)assert.ok(lane.amount>=0&&lane.amount<=1,item.id+' '+technique+' '+lane.label)
      }
    }
  }
})
test('tap RMS matches the actual radiation signal, before HRIR and mute, and reads are non-destructive',()=>{
  const s=createStudio({muted:true}),ref=createStudio()
  const x=new Float32Array(1024),y=x.slice()
  const filter=s.filters[0],apply=filter.sample.bind(filter)
  let sum=0
  filter.sample=q=>{sum+=q*q;apply(q)}
  for(let i=0;i<55;i++){
    sum=0
    s.render(x,y)
    const trace=s.frame().trace
    assert.deepEqual(trace,s.frame().trace)
    assert.equal(trace.sources[0].rms,Math.sqrt(sum/1024))
    assert.ok(!x.some(Boolean)&&!y.some(Boolean))
    ref.render(x,y)
    assert.deepEqual(trace.sources,ref.frame().trace.sources)
  }
  assert.ok(sum>0)
})
test('mouth and kiss variants produce independent pressure releases and a timed lip opening',()=>{
  for(const [tool,techniques] of [['mouth',['circle','patter']],['kiss',['press','peck']]]){
    const counts=[]
    for(const technique of techniques){
      const s=createStudio({tool:ids.indexOf(tool),technique,focus:'left'})
      const x=new Float32Array(320),y=x.slice()
      let events=0,prev=0,open=0,pr=0
      for(let k=0;k<8*RATE/x.length;k++){
        s.render(x,y)
        const f=s.frame(),p=f.hands[0]
        assert.equal(f.hands[1].energy,0)
        if(p.hit>prev+.008)events++
        prev=p.hit;open=Math.max(open,f.lips.opening);pr=Math.max(pr,f.lips.pressure)
      }
      assert.ok(open>.51&&pr>.27&&events>5)
      counts.push(events)
    }
    assert.ok(counts[1]>counts[0]*1.28)
  }
  assert.throws(()=>parseScore({steps:[{seconds:1,left:{tool:'brush',motion:'patter'}}]}))
})
test('the cue mix follows audio time, affects both ears and never changes listener settings',()=>{
  const s=createStudio({wet:.2,spread:.86})
  const score=parseScore({steps:[{seconds:2,left:{tool:'brush'},mix:{wet:.7,spread:.3,ramp:.7,gainDb:-4}},{seconds:2,right:{tool:'brush'}}]})
  s.send({type:'score',score,append:false})
  const x=new Float32Array(RATE),y=x.slice()
  s.render(x,y)
  assert.ok(Math.abs(s.frame().trace.wet-.7)<.01)
  assert.ok(Math.abs(s.frame().trace.spread-.3)<.01)
  assert.equal(s.config.wet,.2)
  assert.equal(s.config.spread,.86)
  s.render(x,y);s.render(x,y)
  assert.ok(Math.abs(s.frame().trace.wet-.2)<.001)
  assert.throws(()=>parseScore({steps:[{seconds:2,mix:{gainDb:30}}]}))
})
