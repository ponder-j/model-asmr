import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {handSurface,fingertipPositions,palmBreadth} from '../src/stage/hand-surface.ts'
import {RubbingHand,contactPlane} from '../src/stage/rub.ts'
import {PALM_BREADTH} from '../src/stage/scale.ts'

test('fingertips, knuckles and bare wrist share a single joined skin',()=>{
  const g=handSurface(),pos=g.getAttribute('position')
  assert.ok(g===handSurface())
  assert.equal(fingertipPositions.length,5)
  const box=g.boundingBox
  assert.ok(Math.abs(palmBreadth(g)-PALM_BREADTH)<.04*PALM_BREADTH)
  assert.ok(box.min.y< -55&&box.max.y>41)
  const parent=Uint32Array.from({length:pos.count},(_,i)=>i)
  function root(i){
    while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  const indices=g.index.array
  for(let i=0;i<indices.length;i+=3){
    const main=root(indices[i])
    parent[root(indices[i+1])]=main
    parent[root(indices[i+2])]=main
  }
  assert.equal(new Set(parent.map((_,i)=>root(i))).size,1,'detached piece of skin')
  for(let i=0;i<pos.count;i++)assert.ok(pos.getZ(i)>.025,'pad crosses the contact plane')
})

test('the two hands slide parallel through the same plane over a full stroke',()=>{
  const sides=[-1,1].map(side=>{
    const base=new T.Group(),fore=new T.Group()
    base.scale.x=-side;base.add(fore)
    const rig=new RubbingHand(fore,base,null,null,side)
    return {fore,rig,base}
  })
  for(let step=0;step<=64;step++){
    const stroke=step-32
    const p={paired:true,technique:'rub',grip:.68,phase:.17*step}
    const plane=contactPlane({...p,xyz:[-4,6-stroke*.5,78]},{...p,xyz:[4,6+stroke*.5,103]})
    for(const {fore,rig,base} of sides){
      rig.place(fore,plane,new T.Vector3(),new T.Vector3())
      base.updateMatrixWorld(true)
    }
    const [a,b]=sides
    const local=b.fore.matrixWorld.clone().invert().multiply(a.fore.matrixWorld)
    const n=new T.Vector3(0,0,1).transformDirection(local)
    assert.ok(n.distanceTo(new T.Vector3(0,0,-1))<1e-7)
    const tangent=new T.Vector3(-Math.sin(plane.yaw)*Math.sin(plane.pitch),Math.cos(plane.pitch),Math.cos(plane.yaw)*Math.sin(plane.pitch))
    const travel=new T.Vector3().setFromMatrixPosition(b.fore.matrixWorld).sub(new T.Vector3().setFromMatrixPosition(a.fore.matrixWorld))
    assert.ok(Math.abs(travel.dot(tangent)-stroke)<.00001)
    const fingers=new T.Vector3(0,1,0).transformDirection(local)
    assert.ok(Math.abs(fingers.angleTo(new T.Vector3(0,1,0))-2*plane.fan)<.00001)
    const front=handSurface().boundingBox.min.z
    const gap=front-new T.Vector3(0,0,front).applyMatrix4(local).z
    assert.ok(gap>=0&&gap<.01,'missing or interpenetrating contact')
  }
})

test('a real first web space and continuous dorsal profile under the knuckles',()=>{
  const g=handSurface()
  const surface=new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide}))
  const ray=new T.Raycaster()
  const thickness=(x,y)=>{
    ray.set(new T.Vector3(x,y,48),new T.Vector3(0,0,-1))
    const hits=ray.intersectObject(surface,false)
    return hits[0]?.point.z
  }
  // The thumb and first finger have separate silhouettes above the web.
  assert.ok(thickness(-27,3)>6)
  assert.ok(thickness(-12,3)>6)
  assert.equal(thickness(-20,3),undefined)
  assert.ok(thickness(-20,-12)>6)
  // The view-facing side of each knuckle must approach the next segment
  // gradually. The previous construction added an extra ridge here.
  for(const x of [-11.7,-2,7.5,16.1]){
    const profile=Array.from({length:8},(_,i)=>thickness(x,14-i*3.5))
    assert.ok(profile.every(Number.isFinite))
    const slopes=profile.slice(1).map((h,j)=>Math.atan2(h-profile[j],3.5))
    const delta=slopes.slice(1).map((v,i)=>Math.abs(v-slopes[i]))
    assert.ok(Math.max(...delta)<.41,'abrupt ridge at '+x+' mm: '+slopes)
  }
  surface.material.dispose()
})
