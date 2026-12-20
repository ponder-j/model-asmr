import test from 'node:test'
import assert from 'node:assert/strict'
import {createStudio} from '../tools/render.mjs'
import {ids} from '../src/engine/catalog.ts'
import {Oral} from '../src/engine/oral.ts'
import {RATE,STEP} from '../src/engine/studio.ts'

test('a tongue click and a blown kiss hover clear of the capsule on both sides',()=>{
  const s=createStudio()
  const left=new Float32Array(800),right=left.slice()
  const steps=['mouth','kiss','mouth','kiss'].map((tool,i)=>({
    seconds:3,[i===0||i===3?'left':'right']:{tool,cycles:6,x:.65,y:-1,distance:70,pressure:.93}
  }))
  s.send({type:'score',score:{steps,fadeOut:.25,end:'pause'},append:false})
  const seen=new Set()
  let floor=Infinity
  for(let j=0;j<720;j++){
    s.render(left,right)
    const f=s.frame(),p=f.lips
    if(!p||p.reach<.985)continue
    const index=+(p.side>0),h=f.hands[index]
    // A hand track already faded out retains its last snapshot while the
    // head is travelling to the other side. Only test the radiating side.
    if(!f.visible[index]||h.energy<.12)continue
    seen.add(p.side+'/'+ids[h.tool])
    floor=Math.min(floor,p.xyz[1]-36)
    assert.equal(h.w,p.gap)
    assert.equal(h.force,0)
    assert.equal(f.trace.sources[index].friction,0)
    assert.equal(h.insertion,0)
    assert.ok(p.gap>12,'lip aperture touched the upper rim')
  }
  assert.equal(seen.size,4)
  assert.ok(floor>7,'a downward cue dropped the lips onto the microphone')
})

test('idle off-axis breath stays low and lip releases are still distinct',()=>{
  for(const id of ['mouth','kiss']){
    const o=new Oral(RATE,284)
    o.reset(id)
    const p={energy:.8,grip:0,hit:0,stroke:.6,flow:.48,slide:0,w:16,technique:id==='kiss'?'press':'circle'}
    let floor=0,high=0,last=0,burst=0
    for(let i=0;i<RATE*3;i++){
      if(i%STEP===0)o.control(p,STEP)
      const v=o.sample()
      floor+=v*v
      high+=(v-last)**2
      last=v
    }
    o.control({...p,hit:.77,slide:-.18},STEP)
    for(let i=0;i<4800;i++){
      if(i&&i%STEP===0)o.control(p,STEP)
      burst+=o.sample()**2
    }
    assert.ok(floor/(RATE*3)<1e-7,'excess continuous air in '+id)
    assert.ok(high/(RATE*3)<2e-8,'persistent hiss in '+id)
    assert.ok(burst/4800>1000*floor/(RATE*3),'release lost in '+id)
  }
})
