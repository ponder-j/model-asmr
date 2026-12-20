import * as T from 'three'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Whale} from '../src/stage/whale.ts'
import {BODY_DEPTH,FIGURE,LENS,TABLE} from '../src/stage/scale.ts'
import {createStudio} from '../tools/render.mjs'
import {parseScore} from '../control/schema.mjs'

test('the two sides share one seated tail root and cross below the desk',()=>{
  const parent=new T.Group(),back=new T.Group()
  parent.scale.setScalar(.001)
  parent.add(back)
  back.scale.setScalar(FIGURE*1.087)
  back.position.set(back.scale.x*.14,20*(LENS+BODY_DEPTH)/LENS,-BODY_DEPTH)
  const model=new Whale(parent,new T.Texture())
  const studio=createStudio()
  const steps=['right','left','right'].map(side=>({
    seconds:2.5,ease:.72,tail:{side,cycles:1,pressure:.72,dy:.7}
  }))
  studio.send({type:'score',score:parseScore({steps}),append:false})
  const l=new Float32Array(800),r=l.slice()
  let previous,turns=0,seen=new Set()
  for(let j=0;j<450;j++){
    studio.render(l,r)
    const frame=studio.frame(),fin=frame.tail
    if(!fin)continue
    model.update(fin,frame.time,back)
    model.fin.computeBoundingBox()
    const top=model.fin.boundingBox.max.y
    const root=model.curve.v0.x*fin.side
    const tangent=model.curve.v1.x*fin.side
    assert.deepEqual(frame.visible,[false,false])
    assert.ok(Math.abs(root-back.position.x-.013*back.scale.x)<1e-5)
    if(fin.swap===0&&top>0)seen.add(fin.side)
    if(previous&&previous.side!==fin.side){
      turns++
      assert.ok(Math.max(previous.top,top)<TABLE-8,'a mirrored fin is visible while swapping sides')
      assert.ok(Math.abs(previous.tangent-tangent)<.05,'the tail root kicked sideways')
    }
    previous={side:fin.side,top,tangent}
  }
  assert.equal(turns,2)
  assert.equal(seen.size,2)
})
