import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {progress} from '../src/engine/score.ts'
import {parseScore,totalSeconds} from '../control/schema.mjs'
import {full,chapters,previewLength} from '../tools/night/show.mjs'
import highlights from '../tools/night/highlights.json' with {type:'json'}
import deployed from '../examples/whale-night.json' with {type:'json'}
import {createStudio} from '../tools/render.mjs'

test('the editable programme, live player and 30 minute delivery use a single cue list',()=>{
  assert.deepEqual(deployed,full)
  assert.equal(chapters.length,15)
  assert.equal(highlights.length*4,previewLength)
  assert.equal(1800,totalSeconds(full)+previewLength)
  assert.equal(full.steps.length,160)
  assert.equal(highlights[0].chapter,3)
  assert.equal(highlights.at(-1).chapter,14)
  for(const shot of highlights){
    const ch=chapters[shot.chapter-1]
    assert.ok(shot.seconds>=2 && shot.seconds+4<=ch.end-ch.start)
    assert.ok(Math.abs(shot.seconds*60-Math.round(shot.seconds*60))<1e-7)
  }
  assert.equal(new Set(full.steps.flatMap(c=>[c.left?.tool,c.right?.tool,c.tail?.tool].filter(Boolean))).size,21)
})
test('relative speed integration preserves endpoints and respects maximum gesture cadence',()=>{
  const rates=[.6,1.18,.81,1.36,1.01]
  let last=0,min=100,max=-1
  for(let i=1;i<=1000;i++){
    const q=progress(i/1000,rates)
    const slope=1000*(q-last)
    min=Math.min(slope,min);max=Math.max(slope,max)
    assert.ok(slope>0)
    last=q
  }
  assert.equal(last,1)
  assert.ok(max/min>1.86)
  const invalid=t=>assert.throws(()=>parseScore({steps:[{seconds:1,left:t}]}))
  invalid({tool:'brush',timing:rates})
  invalid({tool:'brush',cycles:5,timing:rates})
  invalid({tool:'kiss',cycles:1,timing:[.02,1]})
})
test('dedicated shoulder turns leave both hands at rest, then enter the fin in phase',()=>{
  const s=createStudio()
  const x=new Float32Array(24000),y=x.slice()
  const steps=[{seconds:1.5,turn:'away'},{seconds:4,tail:{side:'left',cycles:2}},{seconds:1.5,turn:'home'}]
  s.send({type:'score',score:parseScore({steps}),append:false})
  s.render(x,y)
  const f=s.frame()
  assert.deepEqual(f.visible,[false,false])
  assert.equal(f.tail,null)
  assert.equal(f.turn.take,'away')
  assert.ok(Math.abs(f.turn.progress-1/3)<.002)
  assert.equal(x.some(Boolean)||y.some(Boolean),false)
  for(let j=0;j<4;j++)s.render(x,y)
  assert.equal(s.frame().tail.side,-1)
  assert.equal(s.frame().turn,null)
  assert.equal(f.turn.take,'away')
  for(let j=0;j<7;j++)s.render(x,y)
  assert.equal(s.frame().turn.take,'home')
  assert.throws(()=>parseScore({steps:[{seconds:1,turn:'home',tail:{side:'right'}}]}))
})

test('the second tail solo and its preview use no handheld sources',()=>{
  assert.deepEqual(chapters.filter(c=>c.focus==='tail').map(c=>c.number),[3,14])
  for(const cue of full.steps)if(cue.tail){
    assert.ok(!cue.left&&!cue.right)
    assert.ok(!/羽毛|合奏/.test(cue.label))
  }
  assert.equal(highlights[8].chapter,14)
  let t=0
  for(const step of chapters[13].score.steps){
    const cut=highlights[8]
    if(t<=cut.seconds&&t+step.seconds>=cut.seconds+4){
      assert.equal(step.tail.side,'left')
      assert.equal(step.tail.motion,'circle')
      return
    }
    t+=step.seconds
  }
  assert.fail('The highlight must fit inside one uninterrupted tail cue')
})
