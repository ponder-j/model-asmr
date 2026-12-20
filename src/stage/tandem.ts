import {radii} from '../engine/bowl.ts'
import {PairedTools} from './paired.ts'
import * as T from 'three'
import {add,box,cylinder,group,mat,lathe,PI} from './helpers.ts'
import {catalog} from '../engine/catalog.ts'
import type {Frame} from '../engine/models.ts'

// A paired action spans the two physical grips. Both the rest length
// and the emitting strain change as the hands move apart.
export class Tandem {
  readonly root:T.Group
  private pairs:PairedTools
  private tape:T.Group
  private tapeRoll:T.Group
  private band:T.Mesh
  private tube:T.Group
  private gel:T.Group
  private syrup:T.Mesh
  private carrier:T.Mesh
  private rings:T.Mesh[]=[]
  private bowl:T.Group
  private spoon:T.Group
  private wood:T.Group
  private span=new T.Vector3()
  private to=new T.Vector3()
  private start=new T.Vector3()
  private axis=new T.Vector3(1,0,0)
  private up=new T.Vector3(0,1,0)
  constructor(parent:T.Object3D) {
    this.root=group(parent)
    this.pairs=new PairedTools(this.root)
    this.tape=group(this.root)
    this.tapeRoll=group(this.tape,9,-11,0)
    const tape=mat(0xf5c371,.28,.23)
    const rim=new T.Shape()
    rim.absarc(0,0,20,0,2*PI,false)
    const hole=new T.Path()
    hole.absarc(0,0,11,0,2*PI,true)
    rim.holes.push(hole)
    add(this.tapeRoll,new T.ExtrudeGeometry(rim,{depth:19,bevelSegments:3,bevelSize:.47,bevelThickness:.52,curveSegments:46}),tape,0,0,-9.5)
    add(this.tapeRoll,new T.CylinderGeometry(10.9,10.9,20,30,1,true),mat(0xfff1db,0,.73,{side:T.DoubleSide})).rotation.x=PI*.5
    this.tapeRoll.rotation.x=.55
    this.band=box(this.tape,1,11,1.2,.37,mat(0xffcd87,.2,.21,{transparent:true,opacity:.79}))
    this.tube=group(this.root)
    this.carrier=cylinder(this.tube,10,1,mat(0x57b6c5,.12,.41))
    this.carrier.rotation.z=PI*.5
    const teal=mat(0x78e0ec,.045,.26)
    for(let j=0;j<34;j++) {
      const rib=add(this.tube,new T.TorusGeometry(10.1,1.44,8,22),teal)
      rib.rotation.y=PI*.5
      this.rings.push(rib)
    }
    this.gel=group(this.root)
    this.syrup=add(this.gel,new T.SphereGeometry(1,35,18),mat(0xc897ff,.1,.14,{transparent:true,opacity:.88}))
    this.bowl=group(this.root)
    const clay=mat(0xad6234,.06,.31)
    const pot=group(this.bowl,18,-3,0)
    pot.rotation.x=.5
    lathe(pot,clay,[[0,-18],[21,-18],[26,-11],[32,2],[32,10],[30,12],[28,10],[23,-6],[12,-9],[0,-9]])
    this.wood=group(pot)
    const balls=[0xf4c884,0xd38d55,0xe9ac68].map(c=>mat(c,.08,.21))
    for(let i=0;i<radii.length;i++) {
      const a=i*2.4,r=Math.sqrt(i)*5.18
      add(this.wood,new T.SphereGeometry(radii[i],18,14),balls[i%3],r*Math.sin(a),9+2*Math.cos(3.8*a),r*Math.cos(a))
    }
    this.spoon=group(this.bowl)
    cylinder(this.spoon,2.53,1,clay,0,.5)
    add(this.spoon,new T.SphereGeometry(1,17,12),clay).scale.set(6,8,5)
  }

  update(f:Frame) {
    const [a,b]=f.hands, id=catalog[a.tool].id
    const paired=f.visible[0]&&f.visible[1]&&a.paired&&b.paired
    const peeling=paired&&a.technique==='peel', pulling=paired&&a.technique==='extend'
    const stir=paired&&a.technique==='stir'
    this.root.visible=paired&&a.technique!=='rub'
    if(!this.root.visible)return false
    this.tape.visible=peeling
    this.tube.visible=pulling&&id==='tube'
    this.gel.visible=pulling&&id==='goo'
    this.bowl.visible=stir
    this.root.position.fromArray(a.xyz)
    this.root.position.y-=a.swap*24
    this.span.fromArray(b.xyz).sub(this.root.position)
    this.span.y-=b.swap*24
    this.root.quaternion.identity()
    if(this.pairs.update(a,this.span,id))return true
    const d=Math.max(1,this.span.length())
    if(stir) {
      this.root.quaternion.identity()
      if(a.bowl) {
        this.wood.children.forEach((bead,i)=>bead.position.fromArray(a.bowl!.positions,i*3))
        this.start.fromArray(a.bowl.spoon).applyQuaternion(this.wood.parent!.quaternion).add(this.wood.parent!.position)
      } else this.start.set(20,6,4)
      this.to.subVectors(this.span,this.start)
      this.spoon.position.copy(this.start)
      this.spoon.children[0].scale.y=this.to.length()+9
      this.spoon.children[0].position.y=(this.to.length()+9)*.5
      this.spoon.quaternion.setFromUnitVectors(this.up,this.to.normalize())
    } else {
      this.root.quaternion.setFromUnitVectors(this.axis,this.span.normalize())
      if(peeling) {
        this.tapeRoll.rotation.z=-d/20
        this.band.position.set((d+9)/2,4,-.6)
        this.band.scale.x=Math.max(1,d-9)
        this.band.rotation.z=-7/d
      } else if(this.tube.visible) {
        this.carrier.scale.y=d
        this.carrier.position.x=d/2
        this.rings.forEach((r,i)=>{r.position.x=d*i/33;r.scale.z=Math.min(1.25,d/108)})
      } else {
        this.syrup.position.x=d/2
        const r=13*Math.sqrt(92/d)
        this.syrup.scale.set(d/2+8,r,r)
      }
    }
    return true
  }
}
