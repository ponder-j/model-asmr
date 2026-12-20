import type {RubPlane} from './rub.ts'
import {buildTool} from './collection.ts'
import {catalog} from '../engine/catalog.ts'
import * as T from 'three'
import {add, canvasMap, cylinder, group, lathe, mat, PI, random, tube} from './helpers.ts'
import {Arm} from './arm.ts'
import {clamp, materials, position} from '../engine/models.ts'
import type {Pose, Side, Vec3} from '../engine/models.ts'

const handle=mat(0x212042,.25,.25)
const rose=mat(0xe39284,.79,.20)
const gold=mat(0xf1ba74,.74,.21)
const violet=mat(0xd5b9ff,.16,.31)

type Move=(pose:Pose,t:number)=>void
const idle:Move=()=>{}
function grip(root:T.Object3D,length:number,matte:T.Material=handle,thickness=3.6,base=0) {
  cylinder(root,thickness,length-base,matte,0,-(length+base)/2,0,thickness*.89)
  cylinder(root,thickness+.25,2,gold,0,-length+2)
  cylinder(root,thickness+.13,.65,gold,0,-length+5)
}

function bristles(root:T.Object3D,cotton:boolean):Move {
  const rand=random(118)
  const verts=[],colors=[],idx=[],flexes=[]
  const color=new T.Color()
  const n=cotton?560:2150
  const steps=8
  for(let i=0;i<n;i++) {
    const theta=2*PI*rand()
    const r=Math.sqrt(rand())
    const jitter=(rand()-.5)*(cotton?1.5:3.3)
    const width=rand()*(cotton?.17:.33)+(cotton?.055:.11)
    const tuft=1+.024*Math.cos(17*theta)+rand()*.06
    const tint=.78+rand()*.32
    const tilt=(rand()-.5)*(cotton?.68:2.4)
    const start=verts.length/3
    for(let j=0;j<=steps;j++) {
      const a=j/steps
      const radius=cotton?(2.12+1.78*Math.sin(a*PI))*r:(7.8+7.2*Math.sin(a*1.67)+1.1*Math.sin(a*PI))*r
      const x=radius*Math.cos(theta)*tuft
      const z=radius*Math.sin(theta)*tuft
      const y=cotton ? -8.8+(18-3.3*r*r+jitter)*a : -26+(42-8.8*r*r+jitter)*a
      const f=width*(1.01-.88*a**5)
      if(cotton) color.set(0xbab3d8).lerp(new T.Color(0xfff9f0),.6+.4*a)
      else {
        color.set(0xb77376).lerp(new T.Color(0xfff2da),clamp(a*2.9))
        color.lerp(new T.Color(0xff8eb5),clamp((a-.52)*1.91))
      }
      color.multiplyScalar(tint*(.69+.26*Math.sin(theta)+.22*a+.13*Math.cos(theta)))
      const xx=x+tilt*a*a
      verts.push(xx-f,y,z,xx+f,y,z)
      for(let k=0;k<2;k++) {
        colors.push(color.r,color.g,color.b)
        flexes.push(a*a)
      }
      if(j>0){
        const k=start+j*2
        idx.push(k-2,k-1,k,k-1,k+1,k)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('weight',new T.Float32BufferAttribute(flexes,1))
  geo.setIndex(idx)
  const material=new T.ShaderMaterial({
    uniforms:{flex:{value:0},bend:{value:0}},
    side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      attribute float weight;
      uniform float flex;
      uniform float bend;
      varying vec3 vColor;
      void main(){
        vec3 p=position;
        p.x+=weight*(bend+flex*.05*p.x);
        p.y-=weight*flex*.39;
        vColor=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec3 vColor;
      void main(){
        gl_FragColor=vec4(vColor,1.);
        #include <colorspace_fragment>
      }`
  })
  add(root,geo,material)
  const tuft=add(root,new T.SphereGeometry(1,38,26),mat(cotton?0xfff6f5:0xffb9c2,0,.95),0,cotton?0:-4.4)
  tuft.scale.set(cotton?3.38:12.8,cotton?8:16.9,cotton?3.3:12.8)
  return (p:Pose)=>{
    const bend=-p.bend*(cotton?.18:1.08)
    const flex=p.flex*(cotton?.23:1)
    material.uniforms.bend.value=bend
    material.uniforms.flex.value=flex
    tuft.position.x=bend*.38
    tuft.scale.x=(cotton?3.38:12.8)+flex*.34
    tuft.scale.y=(cotton?8:16.9)-flex*.26
  }
}

function brush(root:T.Object3D,length:number) {
  grip(root,length)
  lathe(root,rose,[[0,-52],[4.1,-52],[4.7,-50.8],[4.7,-47],[5.5,-46.4],[5.6,-45],[5.1,-44.1],[5.4,-39],[7.3,-30],[8.8,-27.4],[8.5,-25.5],[0,-25.5]])
  for(const y of [-48,-42,-26]) cylinder(root,y===-48?4.91:y===-42?5.48:8.76,.71,gold,0,y)
  return bristles(root,false)
}
function swab(root:T.Object3D,length:number) {
  grip(root,length,handle,3.18,length*.71)
  cylinder(root,3.14,3.2,gold,0,-length*.71)
  cylinder(root,1.86,.72*length,violet,0,-.354*length,0)
  return bristles(root,true)
}
function feather(root:T.Object3D,length:number) {
  grip(root,length,handle,2.98,length-11)
  lathe(root,gold,[[0,-length+.4],[3.6,-length+.6],[3.4,-length+7],[2.2,-length+11],[1.9,-length+14],[0,-length+15]])
  cylinder(root,1.31,11,gold,0,-60)
  const shape=group(root)
  const spine=(t:number)=>new T.Vector3(5*Math.sin(t*PI*.84)+2*t,-58+73*t,.72*Math.sin(3*t))
  const pts=Array.from({length:16},(_,i)=>spine(i/15).toArray())
  tube(shape,mat(0xffda96,.38,.3),pts,.61)
  const rand=random(418)
  const base=new T.Color(0x3972b1),crest=new T.Color(0xbcffff)
  const vertices=[],colors=[],indices=[]
  for (const side of [-1,1]) for(let i=0;i<245;i++) {
    const t=(i+rand()*.5)/245
    const v=spine(t*.8+.07)
    const len=(.28*Math.sin(t*PI*2)+.96)*Math.sin(PI*t)**.62*(.82+rand()*.2)
    const fluffy=(t<.25)?.74+rand()*.55:1
    const reach=len*12.4*fluffy*(side<0?.87:1)
    const light=.81+rand()*.27
    const start=vertices.length/3
    for(let j=0;j<=7;j++) {
      const a=j/7
      const k=t+a*.18
      const x=v.x+side*reach*(a+.18*Math.sin(a*PI))
      const z=v.z-.4-a*2.1+Math.sin(t*14)*a*.3
      const y=v.y+a*len*17.7+1.8*Math.sin(a*PI)-3.7*a*(1-t)
      const width=(.55-.48*a**3)*fluffy
      vertices.push(x,y-width,z,x,y+width,z)
      const paint=base.clone().lerp(crest,clamp(k*.76+a*.25)).multiplyScalar(light)
      for(let l=0;l<2;l++) colors.push(paint.r,paint.g,paint.b)
      const n=start+j*2
      if(j)indices.push(n-2,n-1,n,n-1,n+1,n)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  add(shape,geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
  return (p:Pose,t:number)=>{
    shape.rotation.z=.028*Math.sin(t*2)+p.bend*.012
    shape.position.x=-Math.sin(shape.rotation.z)*58
    shape.rotation.y=.2*Math.sin(t*1.5)
  }
}

function sponge(root:T.Object3D,length:number) {
  const stick=group(root)
  grip(stick,length)
  cylinder(stick,5.8,6,gold,0,-20,0,7.1)
  const rand=random(63)
  const map=canvasMap(1024,512,ctx=>{
    ctx.fillStyle='#ffc258'
    ctx.fillRect(0,0,1024,512)
    for(let i=0;i<5100;i++){
      const x=1024*rand(),y=512*rand(),r=.6+rand()**3*9
      const spot=ctx.createRadialGradient(x,y,0,x,y,r)
      spot.addColorStop(0,'#b75e27');spot.addColorStop(.35,'#cd722d')
      spot.addColorStop(.68,'#f8a538');spot.addColorStop(.83,'#ffe692');spot.addColorStop(1,'#ffcc58')
      ctx.fillStyle=spot
      ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.fill()
    }
  })
  const ball=add(root,new T.SphereGeometry(17.2,76,54),mat(0xfffae6,.01,.94,{map,bumpMap:map,bumpScale:.12}))
  return (p:Pose,t:number)=>{
    stick.visible=!p.air
    const f=p.air?.38*p.grip:Math.min(.34,p.flex/32)
    ball.scale.set(1+f*.56,1-f,1+f*.42)
    ball.rotation.z=p.bend*.014
    ball.rotation.y=.32*Math.sin(t*.91)
  }
}
function mallet(root:T.Object3D,length:number) {
  const rand=random(39)
  const map=canvasMap(512,512,ctx=>{
    ctx.fillStyle='#cf834b'
    ctx.fillRect(0,0,512,512)
    for(let i=0;i<1600;i++){
      const x=rand()*512,l=100+440*rand(),y=rand()*612-140
      ctx.beginPath();ctx.moveTo(x,y)
      ctx.bezierCurveTo(x+23,y+45,x-19,y+l*.67,x+6,y+l)
      ctx.lineWidth=rand()*2
      ctx.strokeStyle=rand()>.48?'#ffe0a934':'#68240a2a';ctx.stroke()
    }
    const glint=ctx.createLinearGradient(0,0,512,0)
    glint.addColorStop(0,'#39130c44')
    glint.addColorStop(.54,'#ffdb8c29')
    glint.addColorStop(1,'#39130c55')
    ctx.fillStyle=glint
    ctx.fillRect(0,0,512,512)
  })
  const wood=mat(0xfff2de,.034,.32,{map})
  grip(root,length,mat(0x7b361d,.05,.36),4.1)
  const head=group(root)
  head.rotation.z=-PI*.5
  head.rotation.x=.29
  head.rotation.y=.47
  lathe(head,wood,[[0,-19],[9.2,-19],[11.2,-17.5],[11.2,-14.1],[10.3,-13.2],[11.02,-12.5],[11.02,12.5],[10.3,13.2],[11.2,14.1],[11.2,17.5],[9.2,19],[0,19]])
  for (const side of [-1,1]) {
    cylinder(head,10.58,.79,gold,0,side*13.2)
    cylinder(head,8.64,.3,wood,0,side*19.1)
  }
  return idle
}

function crystal(root:T.Object3D,length:number) {
  grip(root,length)
  lathe(root,gold,[[0,-22],[4.1,-22],[4.1,-18],[5.4,-16.3],[5.4,-14.2],[7.8,-11],[9.6,-10],[9.6,-8.8],[0,-9]])
  const shader=new T.ShaderMaterial({
    uniforms:{t:{value:0}},
    vertexShader:`varying vec3 n;
      void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 n;
      uniform float t;
      float star(vec2 p,float sz){
        vec2 q=abs(p/sz);
        return clamp(1.-sqrt(q.x)-sqrt(.83*q.y),0.,1.)*2.;
      }
      void main(){
        vec3 v=normalize(n);
        vec2 p=v.xy;
        vec3 color=mix(vec3(.56,.34,1.),vec3(.135,.031,.414),smoothstep(-1.,.53,v.y));
        color+=vec3(.31,.25,.64)*pow(1.-abs(v.z),1.9);
        color+=vec3(.34,.23,.9)*exp(-abs(.4*sin(p.x*3.+.2*t)+p.y)*7.);
        color+=.94*pow(max(0.,dot(v,normalize(vec3(-.39,.61,.64)))),49.);
        color+=.69*pow(max(0.,dot(v,normalize(vec3(.66,-.49,.49)))),24.);
        for(int i=0;i<18;i++) {
          float j=float(i)*5.22;
          vec2 q=p-vec2(.65*sin(j*11.+.14*t),.67*cos(j*9.));
          color+=vec3(1.,.9,.68)*star(q,.11+.068*sin(t+j));
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  })
  add(root,new T.SphereGeometry(13.2,64,40),shader)
  return (_p:Pose,t:number)=>{shader.uniforms.t.value=t}
}

const builders=[brush,feather,swab,sponge,mallet,crystal]
const lengths=[68,77,62,59,63,63]
export class Performer {
  root:T.Group
  shaft:T.Group
  private butt:T.Group
  hand:Arm
  gripPoint:T.Group
  tools:T.Group[]=[]
  move:Move[]=[]
  side:Side
  private pos:Vec3=[0,0,0]
  private lastStamp=0
  private lastTool=-1
  private pitch=0
  private pitchRate=0
  // An ear-zone change is a goal for the wrist. Rotate the shaft about
  // the contact end with an analytic critically damped step.
  private aimPitch(i:number,target:number,t:number) {
    const dt=t-this.lastStamp
    if(this.lastTool!==i||dt<=0||dt>.32){
      this.pitch=target
      this.pitchRate=0
    }else{
      const omega=13,decay=Math.exp(-omega*dt)
      const x=this.pitch-target,k=this.pitchRate+omega*x
      this.pitch=target+(x+k*dt)*decay
      this.pitchRate=(this.pitchRate-omega*k*dt)*decay
    }
    this.lastStamp=t
    this.lastTool=i
    return this.pitch
  }
  constructor(parent:T.Object3D,side:Side,paints:ConstructorParameters<typeof Arm>[2]) {
    this.side=side
    this.root=group(parent)
    this.root.scale.x=-side
    this.shaft=group(this.root)
    this.gripPoint=group(this.shaft)
    this.butt=group(this.shaft)
    cylinder(this.butt,2.96,13,handle,0,-8.3,0,2.84)
    cylinder(this.butt,3.01,.92,gold,0,-14)
    cylinder(this.butt,2.7,1.7,handle,0,-15.1)
    this.hand=new Arm(parent,side,paints)
  }

  update(p:Pose,t:number,rear:boolean,body:T.Group,paired:boolean,plane?:RubPlane) {
    const i=p.tool
    const m=catalog[i]
    const palm=m.player==='palm'
    const n=palm?3:(m.stem??lengths[i]??59)
    const direct=(p.air&&(m.id==='sponge'||m.id==='tube'))||['sand','sachet','wipe','tape','cards','ridge','crinkle','soup','candy','tofu','sakura','spikes','heart','red','snow','goo','cone'].includes(m.visual)
    if(!this.tools[i]) {
      const g=this.tools[i]=group(this.shaft)
      this.move[i]=i<6 ? builders[i](g,n) : buildTool(g,m,n)
    }
    const r=materials[i].radius
    const w=p.w+clamp(p.flex*.4,0,r*.29)
    position(this.pos,this.side,p.u,p.v,w)
    this.root.position.fromArray(p.air?p.xyz:this.pos)
    if(paired) {
      this.root.position.y-=p.swap*24
      this.shaft.visible=false
      this.gripPoint.position.set(0,0,0)
      this.shaft.rotation.set(0,0,0)
      const writing=this.side===1&&(p.technique==='pierce'||p.technique==='scrape'&&m.id!=='cone'||p.technique==='stir')
      this.hand.place(body,this.gripPoint,0,-.13+.085*p.slosh,rear,writing?'grip':'pinch',t)
      return
    }
    this.shaft.visible=true
    if(palm&&!p.air){
      this.root.position.x-=this.side*(m.id==='cover'?22:20)
      this.root.position.y-=m.id==='cover'?6:4
      this.root.position.z+=13
    }
    this.root.position.y=Math.max(-49,this.root.position.y-p.swap*16)
    const rub=palm&&p.technique==='rub'&&!!plane
    const angle=palm?-.31:p.air?(p.lean-.53)*.72:clamp(-.098+(p.lean-.53)*.32+p.v*.003-.12*p.swap,-.26,.24)
    const pitch=this.aimPitch(i,p.air?direct?-.065:.43:p.zone==='canal'?-.81:p.zone==='bowl'?-.58:i===2?-.42:.10,t)
    const bottle=m.id==='sakura'
    const clock=m.id==='stream'
    const turn=bottle?(p.air?p.turn:.5+angle):clock?0:angle
    this.shaft.rotation.set(pitch,-.04,turn-PI*.5,'ZXY')
    this.shaft.scale.setScalar(1)
    const cradle=m.id==='sponge'&&p.air||['red','snow','spikes','heart','tofu','sand','wipe','crinkle','goo'].includes(m.visual)
    const tofu=m.id==='tofu'
    // Follow the held edge of the water bag (same squeeze and inertial
    // offset as the bag surface); the free edge can still overshoot.
    const compression=tofu?(p.technique==='squeeze'?p.grip:p.air?.49*p.grip:clamp(p.flex/16)):0
    const offset=tofu?-.51*p.lagY+2.1*compression-2.1:m.id==='heart'?-2.3:0
    this.gripPoint.position.x=cradle?offset:bottle?-25:0
    const anchor=tofu?1.2-.43*p.lagX+3.6*compression:m.id==='red'||m.id==='heart'?.55+2.6*p.grip:.45
    const span=cradle?anchor:bottle?0:clock?20:m.id==='tube'&&p.air?22:direct?11:n-3.4
    const hold=rub?'rub':palm?'palm':cradle?'cradle':direct||clock?'pinch':'grip'
    this.butt.visible=hold==='grip'
    this.butt.position.y=-span
    this.hand.place(body,this.gripPoint,span,angle,rear,hold,t,rub?plane:undefined,p.force)
    this.tools.forEach((tool,k)=>tool.visible=k===i)
    this.tools[i].rotation.y=p.air?0:p.turn
    this.move[i](p,t)
  }
}
