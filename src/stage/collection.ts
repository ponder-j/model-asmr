import {radii} from '../engine/bowl.ts'
import {pouch,sakura,hourglass} from './vessels.ts'
import * as T from 'three'
import type { Instrument } from '../engine/catalog.ts'
import type { Pose } from '../engine/models.ts'
import { clamp } from '../engine/models.ts'
import { add,box,canvasMap,cylinder,decal,disk,drawWhale,fourPoint,group,lathe,mat,PI,random,tube } from './helpers.ts'

type Animate=(p:Pose,t:number)=>void
const brass=mat(0xffc68b,.70,.24)
const ebony=mat(0x212044,.24,.32)
const honey=mat(0xb96d38,.02,.45)
const white=mat(0xfff2dc,.03,.48)
function orb(parent:T.Object3D,m:T.Material,x:number,y:number,z:number,rx:number,ry=rx,rz=rx) {
  const mesh=add(parent,new T.SphereGeometry(1,24,16),m,x,y,z)
  mesh.scale.set(rx,ry,rz)
  return mesh
}

function porous(color:number) {
  const rand=random(135)
  const tex=canvasMap(256,256,ctx=>{
    ctx.fillStyle='#fffffc';ctx.fillRect(0,0,256,256)
    for(let i=0;i<1320;i++) {
      const x=rand()*256,y=rand()*256,r=.65+rand()**3*4
      const g=ctx.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,'#9e715c');g.addColorStop(.58,'#cdc4b9');g.addColorStop(1,'#ffffff')
      ctx.fillStyle=g
      ctx.beginPath();ctx.arc(x,y,r,0,PI*2);ctx.fill()
    }
  })
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  return mat(color,.01,.82,{map:tex,bumpMap:tex,bumpScale:.064})
}

function fibers(parent:T.Object3D,shade:number,r:number,shape:number,length:number) {
  const pos=[],col=[],rng=random(730)
  const c=new T.Color(shade)
  for(let i=0;i<4100;i++) {
    const az=rng()*2*PI,z=rng()*2-1,x=Math.sqrt(1-z*z)*Math.cos(az),y=Math.sqrt(1-z*z)*Math.sin(az)
    const width=r+length*rng()
    const lean=.17*length*rng()
    pos.push(x*(r-.8),y*(r-.8)*shape,z*(r-.8),x*width+lean,(y*width+1.2*lean)*shape,z*width)
    const f=.62+z*.26+rng()*.25
    col.push(c.r*f,c.g*f,c.b*f,c.r*(f+.36),c.g*(f+.33),c.b*(f+.29))
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3))
  parent.add(new T.LineSegments(geo,new T.LineBasicMaterial({vertexColors:true})))
  orb(parent,mat(shade,0,1),0,0,0,r,r*shape,r)
}

function stem(root:T.Group,n:number,m:T.Material=ebony,radius=2.9,end=13) {
  cylinder(root,radius,n-end,m,0,-(n+end)*.5,0,radius*.74)
  cylinder(root,radius+.41,2,brass,0,-n+2.4)
  cylinder(root,radius+.34,.76,brass,0,-n+6)
  cylinder(root,radius*1.19,3.2,brass,0,-end-.7)
}

function beads(parent:T.Object3D,n:number,geo:T.BufferGeometry,material:T.Material,fn:(o:T.Object3D,i:number)=>void) {
  const out=new T.InstancedMesh(geo,material,n)
  const o=new T.Object3D()
  for(let i=0;i<n;i++) {
    fn(o,i);o.updateMatrix();out.setMatrixAt(i,o.matrix)
  }
  parent.add(out)
  return out
}

function softTool(root:T.Group,m:Instrument,n:number):Animate {
  const puff=group(root)
  const id=m.visual
  const body=mat(m.tint,.015,.76)
  if(['goose','lash','pin'].includes(id))stem(root,n,ebony,3.3,id==='goose'?17:14)
  if(id==='goose') {
    fibers(puff,m.tint,8.4,2.4,3.32)
    cylinder(root,2.16,12,white,0,-20)
  }else if(id==='lash') {
    cylinder(root,1.12,41,ebony,0,-2)
    const positions=[]
    for(let i=0;i<820;i++) {
      const k=i/820,r=4.3-1.5*k**4+1.13*Math.sin(k*PI*21),a=k*PI*45
      const x=r*Math.sin(a),z=r*Math.cos(a)
      positions.push(0,k*28-12,0,x,k*28-11.5,z)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    puff.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:0x322041})))
    cylinder(root,3.8,n*.50,mat(0xe17895,.48,.29),0,-n*.69)
    cylinder(root,4,2,brass,0,-n*.44)
  } else if(id==='snow'||id==='red') {
    fibers(puff,m.tint,id==='snow'?16.4:15.2,1.06,id==='snow'?4.6:2.1)
  } else if(id==='wipe') {
    box(puff,34,25,24,5,porous(0xffebb2),0,-5)
    box(puff,34.35,9.6,24.3,3,porous(m.tint),0,10)
    puff.rotation.y=.24
  } else if(id==='pin') {
    box(puff,31,31,29,3,porous(0xffdcf1),0,2,0)
    cylinder(puff,6.3,2,brass,0,-13)
    cylinder(root,.7,28,mat(0xcdcdd8,.77,.19),0,-7)
    orb(root,brass,0,-17,0,3.6)
  } else if(id==='spikes') {
    orb(puff,body,0,0,0,14.5)
    const dir=new T.Vector3(),up=new T.Vector3(0,1,0)
    beads(puff,85,new T.CapsuleGeometry(1.55,3.7,3,7),body,(o,i)=>{
      const k=i/84,angle=2.399963*i,r=Math.sqrt(1-(k*2-1)**2)
      dir.set(Math.cos(angle)*r,k*2-1,Math.sin(angle)*r)
      o.position.copy(dir).multiplyScalar(15)
      o.quaternion.setFromUnitVectors(up,dir)
    })
  } else {
    const path=new T.Shape()
    path.moveTo(0,8)
    path.bezierCurveTo(-9,22,-28,7,0,-15)
    path.bezierCurveTo(28,7,9,22,0,8)
    const geo=new T.ExtrudeGeometry(path,{depth:9,bevelEnabled:true,bevelSegments:7,steps:1,bevelSize:2.7,bevelThickness:3})
    const foam=porous(m.tint)
    foam.map!.repeat.set(.033,.033)
    add(puff,geo,foam,0,0,-4).rotation.z=1.22
  }
  return (p,t)=>{
    const give=id==='heart'?.44:id==='wipe'?.24:id==='red'?.34:.22
    const k=p.air?clamp(p.grip)*give:clamp(p.flex*.029,0,.27)
    puff.scale.set(1+.53*k,1-k,1+.39*k)
    puff.position.y=p.air?-11*k:0
    puff.rotation.z=-p.bend*.021
    puff.rotation.y=p.air?.1*Math.sin(t*1.4)+k*.33:.04*Math.sin(t*1.97)
    if(id==='pin')puff.position.y=1.1*p.flex-4.6
  }
}

function paper(root:T.Group,m:Instrument,n:number):Animate {
  const g=group(root)
  const id=m.visual
  const rand=random(113)
  const body=mat(m.tint,.10,.46)
  if(id==='tube')g.position.y=(n-12)/2
  if(id==='cone') {
    const leaf=mat(0xb86839,.07,.47)
    orb(g,honey,0,-1,0,8,19,8)
    beads(g,62,new T.SphereGeometry(1,11,8),leaf,(o,i)=>{
      const f=i/61,a=i*2.4,r=9.5*(1-f*.49)*Math.pow(Math.sin(f*PI),.24)
      o.position.set(Math.sin(a)*r,36*f-18,Math.cos(a)*r)
      o.scale.set(4.3-f*1.5,6.55-f,2.32)
      o.rotation.set(.64,a,0,'YXZ')
    })
  } else if(id==='tape') {
    const roll=group(g)
    roll.rotation.y=-.32;roll.rotation.x=.52
    const ring=new T.Shape()
    ring.absarc(0,0,17,0,2*PI,false)
    const hollow=new T.Path()
    hollow.absarc(0,0,10.4,0,2*PI,true)
    ring.holes.push(hollow)
    const shape=new T.ExtrudeGeometry(ring,{depth:17,bevelThickness:.65,bevelSegments:3,bevelSize:.39,curveSegments:48})
    add(roll,shape,mat(0xe5b664,.31,.15),0,0,-8.5)
    const paper=new T.CylinderGeometry(10.35,10.35,17.4,52,1,true)
    add(roll,paper,mat(0xffddbc,.0,.82,{side:T.DoubleSide})).rotation.x=PI*.5
    const fold=box(roll,24,1.12,17,.38,mat(0xf8d084,.18,.13,{transparent:true,opacity:.87}),10,13.8,0)
    fold.rotation.z=-.28
    const folds=group(g)
    const film=mat(0xffc379,.18,.32,{side:T.DoubleSide,transparent:true,opacity:.86})
    for(let i=0;i<7;i++){
      const a=i*2.399
      const arc=add(folds,new T.CylinderGeometry(7+i*.45,9,16,13,1,true,0,PI*1.74),film,Math.cos(a)*5,Math.sin(a)*6,0)
      arc.rotation.set(a+.33,1.1*a,a*.52)
    }
    return (p)=>{
      folds.visible=p.technique==='crush'
      roll.visible=!folds.visible
      const c=p.grip
      folds.scale.set(1+.14*c,1-.47*c,1+.19*c)
      folds.position.y=-4.4*c
      folds.rotation.set(.13*p.slosh,.5*c,.16*c)
      fold.rotation.z=-.28-p.grip*.4
    }
  } else if(id==='cards') {
    const pattern=canvasMap(300,435,c=>{
      c.fillStyle='#172054';c.fillRect(0,0,300,435)
      c.lineWidth=5;c.strokeStyle='#f0c185';c.strokeRect(12,12,276,411)
      c.fillStyle='#ecc58c'
      for(let i=0;i<28;i++)fourPoint(c,20+rand()*260,25+rand()*389,rand()*8+3)
      c.translate(50,146);c.scale(2,2);drawWhale(c,'#ffdb9d','#192751')
    })
    for(let i=-1;i<=1;i++) {
      const card=group(g,0,-14,2*i)
      box(card,30,42,1,.44,white,0,16)
      decal(card,pattern,29.4,41.4,0,16,.65)
    }
    g.rotation.z=1.19
    return (p)=>{
      g.children.forEach((card,i)=>{card.rotation.z=(i-1)*(.09+.59*p.grip+.09*p.slosh)})
    }
  } else if(id==='tube') {
    const bell=group(g)
    const length=n-12
    cylinder(bell,8.6,length,body,0,-length/2)
    const ribs=mat(0x5fc5d8,.035,.25)
    beads(bell,19,new T.TorusGeometry(9.3,1.61,9,24),ribs,(o,i)=>{
      o.position.set(0,-i*length/19,0)
      o.rotation.x=PI*.5
    })
    cylinder(bell,10.65,4.9,body)
    cylinder(bell,8.75,1,ebony,0,2.5)
    return (p,t)=>{
      const d=clamp(p.flex*.052,0,.39)
      bell.scale.y=1-d
      bell.position.y=-length*d*.5
      g.rotation.y=.27*Math.sin(t)
    }
  } else if(id==='ridge') {
    box(g,33,40,4.1,1.96,honey,0,-1,0)
    for(let i=0;i<9;i++){
      const tooth=cylinder(g,1.9,28,body,0,i*4.2-18,2.7)
      tooth.rotation.z=PI/2
    }
    for(const i of [-1,1])box(g,4.6,42,8,2,body,15.1*i,-1,1)
  } else {
    const geo=new T.IcosahedronGeometry(16.4,4)
    const a=geo.getAttribute('position')
    const c=new T.Vector3()
    for(let i=0;i<a.count;i++) {
      c.fromBufferAttribute(a,i)
      c.multiplyScalar(.94+.21*Math.sin(c.x*4.6+c.y*.9)*Math.sin(c.z*1.13))
      a.setXYZ(i,c.x,c.y,c.z)
    }
    geo.computeVertexNormals()
    add(g,geo,mat(0xd7d7ed,.25,.42,{flatShading:true}))
  }
  return (p,t)=>{
    g.rotation.y=.44*Math.sin(t*1.6)+p.bend*.067
    g.rotation.z=.21*Math.cos(t*.91)
    if(id==='crinkle'){
      const yieldAmount=p.air?p.grip*.45:clamp(p.flex*.036,0,.31)
      g.scale.set(1+.23*yieldAmount,1-yieldAmount,1+.15*yieldAmount)
      g.position.y=-8*yieldAmount
    }
  }
}

function woodAndFabric(root:T.Group,m:Instrument,n:number):Animate {
  const id=m.visual
  const g=group(root)
  const surface=mat(m.tint,.03,.45)
  const rand=random(827)
  if(id==='spoon') {
    stem(root,n,honey,3.76,10)
    const bowl=new T.SphereGeometry(1,32,20,0,2*PI,0,PI*.55)
    const obj=add(g,bowl,mat(m.tint,.0,.38,{side:T.DoubleSide}))
    obj.scale.set(11,5.4,16.3)
    obj.rotation.x=-PI*.57
    g.rotation.y=-.42
    g.rotation.z=.14
  } else if(id==='stick') {
    box(g,12.5,n+10,4,1.86,surface,0,-(n-10)/2)
    for(let i=0;i<8;i++) {
      box(g,.28,rand()*35+18,.4,.13,honey,(rand()-.5)*11,-n*.39+rand()*9,1.88)
    }
    disk(g,6.1,3.9,surface,0,10,0)
  } else if(id==='straw') {
    const reed=lathe(g,surface,[[1.15,-n-5],[1.74,-n-5],[1.64,5],[1.21,5],[1.15,-n-5]])
    cylinder(g,1.79,1.1,honey,0,-n*.31)
    return p=>{
      reed.scale.x=1-clamp(p.grip*.54)
      reed.scale.z=1+.37*p.grip
      g.rotation.y=p.turn
    }
  } else if(id==='soup') {
    // A turned wooden bowl, free beads, and a stirrer with its own axis.
    const bowl=group(g,0,7)
    bowl.rotation.set(.49,0,PI*.5,'ZXY')
    lathe(bowl,honey,[[0,-13],[13,-13],[17,-11],[22,-5],[24,1],[24,8],[23,9],[21,8],[20,2],[16,-6],[12,-8],[0,-8]])
    const rolling=group(bowl)
    rolling.scale.setScalar(.74)
    const wood=[0xe4ae72,0xd69751,0xb66b3e].map(c=>mat(c,.06,.33))
    for(let i=0;i<radii.length;i++)orb(rolling,wood[i%3],0,0,0,radii[i])
    const dipper=group(rolling)
    cylinder(dipper,2.12,45,honey,0,17)
    orb(dipper,honey,0,0,0,4.8,6.68,4.1)
    return p=>{
      if(!p.bowl)return
      for(let i=0;i<radii.length;i++)rolling.children[i].position.fromArray(p.bowl.positions,i*3)
      dipper.visible=p.bowl.stir
      dipper.position.fromArray(p.bowl.spoon)
      dipper.rotation.z=-.43+.13*p.slosh
      bowl.rotation.x=.49+.16*p.slosh
    }
  } else {
    const weave=canvasMap(384,384,ctx=>{
      ctx.fillStyle='#e7e5ef'
      ctx.fillRect(0,0,384,384)
      for(let i=0;i<384;i+=4) {
        ctx.fillStyle='rgba(31,29,51,.18)'
        ctx.fillRect(0,i,384,1);ctx.fillRect(i,0,1,384)
      }
      for(let i=0;i<4700;i++) {
        ctx.fillStyle='rgba(255,255,241,.54)'
        ctx.fillRect(rand()*384,rand()*384,1,2)
      }
      if(id==='sachet')for(let i=0;i<43;i++) {
        ctx.fillStyle='#fff7dc'
        fourPoint(ctx,rand()*384,rand()*384,rand()*8+4)
      }
    })
    const fabric=mat(m.tint,0,.83,{map:weave,bumpMap:weave,bumpScale:.13})
    if(id==='sand') {
      box(g,33,34,23,8,fabric)
      box(g,36,37,3.1,1.55,fabric)
      g.rotation.x=.23
      for(let i=-3;i<=3;i++) {
        box(g,2.2,.75,.88,.34,white,4*i,16.3,2.1)
        box(g,2.2,.75,.88,.34,white,4*i,-16.3,2.1)
      }
    }else{
      lathe(g,fabric,[[0,-18],[9,-17],[14,-16],[16,-12],[15,0],[12,9],[8,13],[7,15],[12,19],[10,22],[0,19]])
      cylinder(g,8,2.2,brass,0,14)
      for(const side of [-1,1]) {
        tube(g,brass,[[0,14,8],[12*side,17,7],[14*side,12,7],[0,14,8],[side*9,6,13],[side*12,-2,13]],.63)
        orb(g,brass,side*12,-2,13,1.46)
      }
      g.rotation.z=PI*.46
    }
  }
  return (p,t)=>{
    g.rotation.y=.3*Math.sin(t*1.51)+p.bend*.05
    if(id==='sand'){
      g.scale.set(1+.11*p.grip,1-.26*p.grip,1-.17*p.grip)
      g.position.y=-3*p.grip
      g.rotation.z=.29*p.slosh
    }
    if(id==='sachet'){
      g.scale.set(1-.25*p.grip,1+.075*p.grip,1-.22*p.grip)
      g.rotation.z=PI*.48+.17*p.slosh
    }
  }
}

function liquid(root:T.Group,m:Instrument):Animate {
  const id=m.visual,rng=random(957)
  if(id==='tofu')return pouch(root)
  if(id==='sakura')return sakura(root)
  if(id==='stream')return hourglass(root)
  const gel=mat(m.tint,.17,.16,{transparent:true,opacity:.87})
  const g=group(root)
  if(id==='candy') {
    const pot=group(g)
    pot.rotation.set(.45,0,PI*.5,'ZXY')
    lathe(pot,mat(0xffb5c6,.26,.28),[[0,-12],[15,-11],[19,-7],[24,6],[23,7],[21,6],[15,-7],[0,-8]])
    for(let k=0;k<4;k++) {
      const candy=mat([0xc79cff,0xff7a99,0x7adfff,0xffac45][k],.14,.19,{flatShading:true})
      beads(pot,19,new T.DodecahedronGeometry(2.9),candy,(o,i)=>{
        const a=i*2.4+k*1.57,r=18*Math.sqrt(rng())
        o.position.set(r*Math.cos(a),7+rng()*5-.26*r,r*Math.sin(a));o.rotation.set(a,r,.7)
      })
    }
    return (p,t)=>{
      pot.rotation.x=.47+.14*Math.sin(t*3.63)
      pot.rotation.z=PI*.5+p.bend*.034
    }
  } else {
    const mass=add(g,new T.SphereGeometry(1,42,30),gel)
    const xyz=mass.geometry.getAttribute('position') as T.BufferAttribute
    const rest=Float32Array.from(xyz.array)
    g.rotation.z=PI*.5
    return p=>{
      const q=p.grip
      const stretch=1-.38*q
      for(let i=0;i<xyz.count;i++){
        const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2]
        const w=Math.sin(6*x+2*q)*Math.sin(5*y+3*z)
        const crest=1+(.11+.16*q)*w
        const pinch=.24*Math.max(-x,0)**3
        xyz.setXYZ(i,(18*x*crest+13)*stretch-13+1.2*p.lagX,
          17*y*crest/Math.sqrt(stretch)-5*(1-y*y)+1.28*p.lagY,16*z*crest*(1-pinch))
      }
      xyz.needsUpdate=true
      mass.geometry.computeVertexNormals()
    }
  }
}

export function buildTool(root:T.Group,m:Instrument,n:number):Animate {
  if(['goose','lash','snow','red','wipe','pin','heart','spikes'].includes(m.visual))return softTool(root,m,n)
  if(['cone','tape','cards','tube','ridge','crinkle'].includes(m.visual))return paper(root,m,n)
  if(['sand','sachet','spoon','stick','straw','soup'].includes(m.visual))return woodAndFabric(root,m,n)
  if(['sakura','candy','tofu','stream','goo'].includes(m.visual))return liquid(root,m)
  if(m.player==='palm')return ()=>{}
  return softTool(root,m,n)
}
