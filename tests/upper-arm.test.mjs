import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {catalog,ids} from '../src/engine/catalog.ts'
import {Performer} from '../src/stage/tools.ts'
import {FIGURE,BODY_DEPTH,LENS} from '../src/stage/scale.ts'
import {createStudio} from '../tools/render.mjs'

// No WebGL, animation of the torso or display parallax. All observed motion
// must come from the shoulder and arm rig that the live camera renders.
function fixture(side,rear=false){
  const root=new T.Group(),body=new T.Group()
  root.scale.setScalar(.001)
  root.add(body)
  const k=(LENS+BODY_DEPTH)/LENS
  body.scale.setScalar(FIGURE*(rear?1.087:1))
  body.position.set(rear?FIGURE*1.087*.14:0,(rear?20:39)*k,-BODY_DEPTH)
  const h=new Performer(root,side,{})
  // Only the prop surface needs a DOM canvas. Keep the actual shafts, grip,
  // hand, joints, moving sleeve mesh, gold brooch and forearm.
  h.tools=catalog.map(()=>new T.Group())
  h.move=catalog.map(()=>()=>{})
  const studio=createStudio()
  const fields=studio.hands[side===-1?0:1].p
  let frame=0
  return function move(data){
    h.update({...fields,...data},++frame/60,rear,body,false)
    const a=h.hand,u=a.upper
    const mesh=u.mesh.geometry.getAttribute('position')
    const vertex=i=>new T.Vector3().fromBufferAttribute(mesh,i)
    const axis=a.elbow.clone().sub(a.pivot).normalize()
    const mm=d=>assert.ok(Math.abs(d)<.0001,'rig error '+d+' mm')
    mm(a.pivot.distanceTo(a.elbow)-176)
    mm(a.elbow.distanceTo(a.wrist)-148)
    mm(u.badge.position.distanceTo(u.pin))
    mm(u.pin.clone().sub(a.pivot).dot(axis)-74)
    mm(u.hem.distanceTo(a.shoulder))
    // Verify the rendered mesh, not just a pair of moving locator points.
    let skin=Infinity
    for(let j=0;j<mesh.count;j++)skin=Math.min(skin,u.pin.distanceTo(vertex(j)))
    assert.ok(skin>.7&&skin<1.7,'badge no longer rests on the sleeve: '+skin)
    const points=[a.socket,a.pivot,u.crest,u.pin,u.hem,a.elbow,a.wrist,vertex(6*49+24),vertex(20*49+24)]
    for(const q of points)assert.ok(q.toArray().every(Number.isFinite))
    return points.map(p=>p.clone())
  }
}
for(const [side,rear] of [[-1,false],[1,false],[-1,true]]){
  test('full shoulder, puff and brooch follow a reach, side '+side+' rear '+rear,()=>{
    const move=fixture(side,rear)
    let start,end
    for(let j=0;j<=72;j++){
      const t=j/72
      const p=move({tool:ids.indexOf('tofu'),technique:'shake',air:true,xyz:[side*(134+54*t),-23+63*t,-35+84*t]})
      if(!j)start=p
      end=p
    }
    const d=start.map((q,j)=>q.distanceTo(end[j]))
    assert.ok(d[0]<.00001,'torso must remain still in this test')
    for(const i of [1,2,3,4,5,6,7,8])assert.ok(d[i]>4,'station '+i+' is frozen: '+d.join(','))
  })
}
test('ear contact depth changes keep the swab hand continuous',()=>{
  const move=fixture(-1)
  let last,peak=0
  for(let j=0;j<120;j++){
    const zone=j<32?'rim':j<80?'canal':'bowl'
    const now=move({tool:ids.indexOf('swab'),technique:'sweep',air:false,zone,u:1,v:2,w:5})
    if(last)peak=Math.max(peak,now[6].distanceTo(last[6]))
    last=now
  }
  assert.ok(peak>0&&peak<8,'one-frame displacement '+peak)
})
