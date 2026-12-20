import * as T from 'three'
import {GRAINS} from '../engine/candy.ts'
import {add,box,canvasMap,cylinder,decal,disk,drawWhale,fourPoint,group,mat,PI,random,tube} from './helpers.ts'
import {buildTool} from './collection.ts'
import {catalog,indexFor} from '../engine/catalog.ts'
import {clamp,type Pose} from '../engine/models.ts'

// The left grip is the origin. All moving tips are computed in that frame.
// The same relative travel drives the discrete releases in Particles.
export class PairedTools {
  root:T.Group
  private needle:T.Group
  private pad:T.Mesh
  private sweets:T.Group
  private pack:T.Group
  private grains:T.Mesh[]=[]
  private holder:T.Group
  private rake:T.Group
  private straw:T.Group
  private reeds:T.Mesh<T.CylinderGeometry>[]=[]
  private cone:T.Group
  private coneMotion:(p:Pose,t:number)=>void
  private board:T.Group
  private tip=new T.Vector3()
  private dir=new T.Vector3()
  private pinAxis=new T.Vector3(-1,0,0)
  private cards:T.Group
  private slips:T.Group[]=[]
  private bundle:T.Group
  private sticks:T.Mesh[]=[]
  private count=0
  private rng=random(1401)
  constructor(parent:T.Group){
    this.root=group(parent)
    const bronze=mat(0xe8ae6e,.64,.2)
    const wood=mat(0xb96b3b,.04,.41)
    const cream=mat(0xffefcf,.05,.65)
    const metal=mat(0xc4d1ff,.74,.17)
    const lacquer=mat(0x25254f,.13,.31)
    this.holder=group(this.root)
    const pores=canvasMap(256,256,c=>{
      c.fillStyle='#fff7f4';c.fillRect(0,0,256,256)
      for(let i=0;i<2600;i++){
        const x=this.rng()*256,y=this.rng()*256
        c.fillStyle=i%2?'#b4abc448':'#ffe5f4'
        c.beginPath();c.arc(x,y,.58+this.rng()*1.12,0,2*PI);c.fill()
      }
    })
    this.sweets=group(this.root)
    this.pack=group(this.sweets)
    const sponge=mat(0xffa2b6,.06,.78,{map:pores,bumpMap:pores,bumpScale:.17})
    cylinder(this.sweets,23.7,21.5,sponge,23.45,-3,0,25)
    cylinder(this.sweets,24.2,3.1,mat(0x8e5ca5,.22,.29),23.45,-14.2)
    const sachet=mat(0xf76478,.36,.28)
    box(this.pack,24,37,10,3.9,sachet,0,14,0)
    for(const y of [-4,31])box(this.pack,25,2.3,7,1,bronze,0,y)
    const print=canvasMap(200,250,c=>{
      c.fillStyle='#ffd58a'
      for(let i=0;i<26;i++)fourPoint(c,10+this.rng()*180,10+this.rng()*228,2+this.rng()*7)
      c.translate(16,64);c.scale(1.8,1.8)
      drawWhale(c,'#fff6dd','#b43b61')
    })
    decal(this.pack,print,21,29,0,14,5.1)
    const colors=[0xffdb82,0xeb6992,0xfff2da,0x93c8f7].map(t=>mat(t,.1,.21))
    const sugar=new T.DodecahedronGeometry(1,0)
    for(let i=0;i<GRAINS;i++)this.grains.push(add(this.sweets,sugar,colors[i%4]))
    this.pad=box(this.holder,34,34,29,2.8,mat(0xffefff,0,.91,{map:pores,bumpMap:pores,bumpScale:.08}),14,-2,-1)
    this.pad.rotation.x=.18
    this.pad.rotation.y=-.21
    this.needle=group(this.holder)
    cylinder(this.needle,1.8,14,lacquer,0,0).rotation.z=PI*.5
    cylinder(this.needle,2.13,1.55,bronze,-5,0).rotation.z=PI*.5
    add(this.needle,new T.SphereGeometry(3.52,21,12),mat(0xff87af,.21,.2),6.3)
    cylinder(this.needle,.49,87,metal,-49).rotation.z=PI*.5

    this.straw=group(this.root)
    const cane=[0xe9c589,0xd69e5c,0xffe8b5].map(c=>mat(c,.035,.49,{side:T.DoubleSide}))
    for(let i=0;i<13;i++){
      this.reeds.push(add(this.straw,new T.CylinderGeometry(1,1,1,9,16,true),cane[i%3]))
    }
    this.rake=group(this.root)
    cylinder(this.rake,2.13,74,wood,-32).rotation.z=PI*.5
    for(const x of [-6,-9])cylinder(this.rake,2.36,.96,bronze,x).rotation.z=PI*.5
    add(this.rake,new T.SphereGeometry(2.33,16,10),cream,-69)
    this.cone=group(this.root,13,-1,0)
    this.coneMotion=buildTool(this.cone,catalog[indexFor('cone')],57)
    this.board=group(this.root,33,-3,0)
    box(this.board,71,34,5.3,2.4,wood)
    for(let i=0;i<11;i++){
      cylinder(this.board,2.13,26,mat(i%2?0xe1a869:0xecbe85,.04,.36),-25+i*5,0,3)
    }
    for(const side of [-1,1]){
      box(this.board,64,4.5,7,2,wood,0,side*14,2)
      disk(this.board,1.3,4,bronze,side*31,0,2)
    }
    this.cards=group(this.root,4,-4,-6)
    const cardArt=canvasMap(264,372,c=>{
      c.fillStyle='#1b2b60';c.fillRect(0,0,264,372)
      c.lineWidth=5;c.strokeStyle='#f3c484';c.strokeRect(12,12,240,348)
      for(let i=0;i<28;i++)fourPoint(c,20+this.rng()*224,25+this.rng()*318,this.rng()*7+4)
      c.translate(36,120);c.scale(1.95,1.95);drawWhale(c,'#ffdcaa','#23365d')
    })
    const ink=mat(0x536498,.08,.54)
    for(let j=0;j<17;j++){
      const card=group(this.cards,0,0,j*.53)
      box(card,37,52,.48,.23,j%2?ink:cream,18,0,0)
      if(j===16||j%4===0)decal(card,cardArt,36.6,51.6,18,0,.27)
      this.slips.push(card)
    }
    this.bundle=group(this.root,37,-5,-4)
    this.count=16
    const sticks=[0xcf8958,0xe6ac75,0xffd395,0xeab67e].map(c=>mat(c,.04,.59))
    for(let i=0;i<this.count;i++){
      const slip=box(this.bundle,74,2.44,11,1.16,sticks[i%4],0,(i-7.5)*2.57,0)
      this.sticks.push(slip)
    }
    for(const x of [-8,-6]){
      tube(this.bundle,mat(0x69394b,.06,.43),[[x,-20,-6],[x,20,-6],[x,20.2,6.1],[x,0,6.4],[x,-20.2,6.1],[x,-20,-6]],.86)
    }
  }
  update(a:Pose,d:T.Vector3,id:string) {
    const candy=a.technique==='pour'&&id==='candy'
    const pin=a.technique==='pierce'
    const straw=a.technique==='twist'||a.technique==='pinch'
    const scrape=a.technique==='scrape'
    const deck=a.technique==='riffle'
    const wood=a.technique==='rake'
    this.root.visible=pin||scrape||deck||wood||straw||candy
    if(!this.root.visible)return false
    this.sweets.visible=candy
    if(candy){
      this.pack.position.copy(d)
      this.pack.rotation.z=a.candy?.angle??.68
      this.grains.forEach((o,i)=>{
        const p=a.candy?.grains
        o.visible=!!p&&p[i*4+3]>.015
        if(o.visible&&p){
          o.position.fromArray(p,4*i)
          o.scale.setScalar(p[4*i+3])
          o.rotation.set(i*4.71,i*1.52,i*3.34)
        }
      })
    }
    this.holder.visible=pin
    this.rake.visible=scrape&&id!=='cone'
    this.cone.visible=scrape&&id==='cone'
    this.board.visible=scrape&&!this.cone.visible
    this.cards.visible=deck
    this.bundle.visible=wood
    const q=a.stroke
    this.straw.visible=straw
    if(straw){
      this.straw.quaternion.setFromUnitVectors(this.pinAxis,this.dir.copy(d).normalize().negate())
      const n=a.technique==='pinch'?1:13
      const span=d.length()
      for(let i=0;i<this.reeds.length;i++) {
        const mesh=this.reeds[i]
        mesh.visible=i<n
        if(i>=n)continue
        const pos=mesh.geometry.getAttribute('position') as T.BufferAttribute
        const gap=1.87*Math.sqrt(i)
        for(let j=0;j<=16;j++){
          const t=j/16,wave=Math.sin(t*PI)
          const curl=i*2.39996+(t-.5)*(q-.5)*2.69
          const pinch=q*Math.exp(-((t-.76)**2)*44)
          const rad=n===1?1.93:1.36
          for(let k=0;k<=9;k++){
            const w=k*PI*2/9
            pos.setXYZ(j*10+k,t*(span+14+i%4)-7,
              gap*Math.cos(curl)+Math.cos(w)*rad*(1+.23*pinch)-wave*q*6,
              gap*Math.sin(curl)+Math.sin(w)*rad*(1-.61*pinch))
          }
        }
        pos.needsUpdate=true
        mesh.geometry.computeVertexNormals()
        mesh.frustumCulled=false
      }
    }
    if(pin){
      const compression=clamp((q-.07)*4.2)*(1-q)*.09
      this.pad.scale.x=1-compression
      this.pad.position.x=14-17*compression
      this.needle.position.copy(d)
      this.tip.set(30,-1+2*a.slosh,1)
      const delta=this.dir.subVectors(this.tip,d)
      const reach=delta.length()+25*q+Math.min(0,(q-.05)*90)
      this.needle.quaternion.setFromUnitVectors(this.pinAxis,delta.normalize())
      const shaft=this.needle.children[3]
      shaft.scale.y=Math.max(.04,(reach-5)/87)
      shaft.position.x=-(reach+5)/2
    }
    if(scrape){
      if(this.cone.visible){
        this.coneMotion(a,a.phase)
        this.cone.rotation.y=q*.86
        this.cone.rotation.z=.1*q-.05
        this.cone.scale.set(1.45,1.25,1.21)
        this.tip.set(15,-16+31*q,10)
      }else this.tip.set(8+50*q,-2+4*a.slosh,7.1)
      this.rake.position.copy(d)
      const delta=this.dir.subVectors(this.tip,d)
      this.rake.scale.x=1.075
      this.rake.quaternion.setFromUnitVectors(this.pinAxis,delta.normalize())
    }
    if(deck){
      for(let i=0;i<this.slips.length;i++){
        const slip=this.slips[i]
        const v=clamp((q-i/17)*20)
        slip.rotation.z=-.33+.60*i/16+.11*(v-.5)
        slip.rotation.y=.098-.18*v
      }
      this.cards.scale.x=clamp((d.x-4)/41,.78,1.72)
      this.cards.rotation.z=.11*a.slosh
    }
    if(wood){
      this.bundle.scale.x=clamp(d.x/72,.71,1.45)
      this.bundle.position.x=d.x*.5
      for(const [i,slip] of this.sticks.entries()){
        const around=(q-i/15)*13
        const flick=Math.exp(-around*around)
        slip.rotation.z=.024*flick
        slip.position.z=flick*3
        slip.position.x=2.3*flick
      }
    }
    return true
  }
}
