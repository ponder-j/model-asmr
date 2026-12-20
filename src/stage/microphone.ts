import * as T from 'three'
import { add, box, canvasMap, cylinder, decal, disk, drawWhale, fourPoint, glow, group, lathe, mat, PI, random, tube } from './helpers.ts'
import { catalog } from '../engine/catalog.ts'
import { clamp, EAR_X, EAR_Z, SIDE_ANGLE } from '../engine/models.ts'
import type { Frame } from '../engine/models.ts'
import earUrl from '../assets/pinna.bin?url'

export async function earMesh() {
  const data=await (await fetch(earUrl)).arrayBuffer()
  const [nv,nf]=new Uint32Array(data,0,2)
  const v=new Int16Array(data,8,nv*4)
  const pos=new Float32Array(nv*3)
  const color=new Float32Array(nv*3)
  for(let i=0;i<nv;i++) {
    const u=v[4*i]/100, h=v[4*i+1]/100, w=v[4*i+2]/100
    const ao=v[4*i+3]/1e4
    const contact=clamp((w+7)/19)
    pos.set([u,h,w],3*i)
    const light=(.24+.76*ao**1.45)*(.83+contact*.17)
    color.set([light,light*(.76+.16*ao),light*(.82+.17*ao)],3*i)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('color',new T.BufferAttribute(color,3))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(data,8+nv*8,nf*3),1))
  geo.computeVertexNormals()
  return geo
}

function anodized() {
  const noise=random(619)
  const map=canvasMap(768,384,ctx=>{
    ctx.fillStyle='#ffffff'
    ctx.fillRect(0,0,768,384)
    for(let i=0;i<18000;i++) {
      ctx.fillStyle='rgba(15,22,41,'+noise()*.13+')'
      ctx.fillRect(noise()*768,noise()*384,noise()*15,.75)
    }
  })
  return mat(0x242738,.56,.38,{map})
}

function branding() {
  return canvasMap(1440,600,ctx=>{
    ctx.translate(720,300)
    ctx.save()
    ctx.translate(-106,-101)
    ctx.scale(2,2)
    drawWhale(ctx,'#f4eddf','#24283c')
    ctx.fillStyle='#f9e4ba'
    fourPoint(ctx,73,4,6)
    fourPoint(ctx,95,2,3)
    ctx.restore()
    ctx.fillStyle='#f2eadf'
    ctx.textAlign='center'
    ctx.font='bold 40px "Nunito Variable",sans-serif'
    ctx.letterSpacing='8px'
    ctx.fillText('WHALE',4,91)
    ctx.fillStyle='#c4c8dc'
    ctx.letterSpacing='0px'
    ctx.font='bold 51px "Nunito Variable",sans-serif'
    ctx.fillText('L',-492,-54)
    ctx.fillText('R',492,-54)
    ctx.fillStyle='#a1a5bc'
    for(const side of [-1,1]) {
      const x=side*492
      for(let i=-3;i<=3;i++) {
        ctx.beginPath()
        const a=i*PI/6
        ctx.arc(x+98*Math.sin(a),68-98*Math.cos(a),i===0?4.3:3,0,2*PI)
        ctx.fill()
      }
    }
    ctx.fillStyle='#52576e'
    for(let j=0;j<2;j++) {
      const x=(j*2-1)*283
      for(let k=-3;k<=3;k++) ctx.fillRect(x+14*k,-191,7,4)
    }
  })
}

export class Microphone {
  root:T.Group
  private meters:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>[][]=[[],[]]
  private pulses:T.Sprite[]=[]
  private ears:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[]=[]
  private undeformed:Float32Array
  private light:T.MeshBasicMaterial
  constructor(parent:T.Object3D,mesh:T.BufferGeometry) {
    const chassis=this.root=group(parent)
    const black=mat(0x0d0e19,.25,.39)
    const alloy=mat(0x393e50,.72,.26)
    const champagne=mat(0xe7b98a,.75,.24)
    const chrome=mat(0xdee2ec,.78,.27)
    const rubber=mat(0x14151f,.08,.69)
    const white=mat(0xfff4ee,.025,.59)
    const silicone=mat(0xfff9f6,.015,.55,{vertexColors:true,side:T.DoubleSide})
    const face=anodized()
    this.undeformed=(mesh.getAttribute('position').array as Float32Array).slice()
    // Rounded powder-coated housing and detachable brushed faceplate.
    box(chassis,130,57,56,7,alloy)
    box(chassis,127,56,56,6.5,black,0,0,1.6)
    box(chassis,124.7,54.6,13,5.5,face,0,0,24.5)
    box(chassis,119.5,49.2,6.2,2.9,alloy,0,0,28.3)
    box(chassis,118.7,48.4,5.8,2.7,face,0,0,28.85)
    decal(chassis,branding(),116,48.33,0,0,31.8)
    this.light=new T.MeshBasicMaterial({color:0x7bbcff})
    disk(chassis,1.32,.5,black,0,-15.6,32)
    disk(chassis,.94,.56,this.light,0,-15.6,32.1)
    const central=glow(chassis,10,0x6cb8ff,0,-15.6,32.8)
    central.material.opacity=.55
    for (const side of [-1,1]) {
      const j=side<0?0:1
      const mount=group(chassis,side*EAR_X,0,EAR_Z)
      mount.rotation.y=side*SIDE_ANGLE
      mount.scale.x=side
      disk(mount,31,18,black,0,0,-19)
      disk(mount,36,11,alloy,0,0,-12.7)
      disk(mount,36.2,1.2,champagne,0,0,-10.4)
      disk(mount,36,4,rubber,0,0,-7.8)
      const base=lathe(mount,white,[[0,-8],[34,-8],[35,-7.1],[35.5,-5],[35.4,-3.4],[34.4,-2.3],[32,-1.9],[28,-1.9],[25,-2.8],[21,-5.1],[12,-7.1],[0,-7.1]])
      base.rotation.x=PI/2
      const ear=add(mount,mesh.clone(),silicone)
      const positions=ear.geometry.getAttribute('position') as T.BufferAttribute
      positions.setUsage(T.DynamicDrawUsage)
      this.ears.push(ear)
      // Tactile volume knobs with a white setting marker.
      const knob=group(chassis,side*39.6,-5.35,31.84)
      disk(knob,7.64,1.2,black,0,0,.56)
      disk(knob,7.19,1.02,champagne,0,0,1.13)
      disk(knob,6.66,3.8,alloy,0,0,3.2)
      disk(knob,6.3,1.19,black,0,0,5.1)
      disk(knob,5.43,.48,face,0,0,5.68)
      const tick=box(knob,.76,3.33,.46,.21,white,0,3.9,5.83)
      tick.position.x=.98
      tick.rotation.z=-.25
      for(const sign of [-1,1]) {
        const screw=group(chassis,side*53.4,sign*18.4,31.88)
        disk(screw,1.66,.44,black,0,0,0)
        disk(screw,1.20,.58,chrome,0,0,.16)
        const slot=box(screw,1.74,.33,.27,.12,rubber,0,0,.45)
        slot.rotation.z=side*sign*.75
      }
      box(chassis,5.8,24,.92,.43,black,side*22.7,0,31.86)
      for(let k=0;k<11;k++) {
        const lamp=new T.MeshBasicMaterial({color:0x435071})
        const bar=add(chassis,new T.PlaneGeometry(3.65,1.08),lamp,side*22.7,k*1.84-9.2,32.55)
        this.meters[j].push(bar)
      }
      this.pulses.push(glow(chassis,14,0x80c9ff,side*22.7,-7,32.95))
      // A locking connector and fabric cable, visible under each ear.
      const cable=group(chassis,side*47,-28,-7)
      cylinder(cable,5,5,black,0,0,0)
      cylinder(cable,4.1,6,chrome,0,-4,0)
      cylinder(cable,4.7,11,black,0,-11,0)
      cylinder(cable,3.8,1.5,champagne,0,-16.3,0)
      cylinder(cable,3,6,rubber,0,-20,0)
      // Tuck both leads into the strain relief on the rear of the pedestal.
      tube(cable,rubber,[[0,-21,0],[0,-30,-2],[-side*3,-44,-9],[-side*15,-60,-18],
        [-side*32,-73,-19],[-side*39,-86,-13],[-side*42,-99,-10],[-side*42,-116,-14],[-side*42,-129,-42]],1.52)
    }
    // The stand, shock collar, and padded foot.
    lathe(chassis,black,[[0,-40],[15,-40],[17,-37.8],[17,-28],[18,-26],[0,-26]])
    cylinder(chassis,15.2,2.6,champagne,0,-39.2)
    cylinder(chassis,14.2,5.2,alloy,0,-42.7)
    cylinder(chassis,10.8,96,black,0,-92)
    cylinder(chassis,11.4,3,alloy,0,-49.3)
    cylinder(chassis,11.4,3,alloy,0,-134)
    cylinder(chassis,11.5,7,rubber,0,-122,-11)
    lathe(chassis,face,[[0,-158],[49,-158],[51,-154],[50,-151],[45,-149],[16,-145],[14,-142],[14,-136],[0,-136]])
  }

  update(frame:Frame) {
    const lit=frame.running
    this.light.color.set(lit ? 0x8bf8ec : 0x84baff)
    for(let j=0;j<2;j++) {
      const meter=this.meters[j]
      const l=frame.levels[j]
      const amount=lit?clamp((20*Math.log10(l+1e-5)+61)/48):0
      for(let i=0;i<meter.length;i++) {
        const color=i>8 ? 0xffd8af : i>4?0x98dcff:0x729aff
        meter[i].material.color.set(i<Math.max(meter.length*amount,lit?1:2)?color:0x343b54)
      }
      this.pulses[j].material.opacity=.17+.56*amount
      this.pulses[j].position.y=-8+amount*13
      const p=(frame.tail && (frame.tail.side<0?0:1)===j)?frame.tail:frame.hands[j]
      const attr=this.ears[j].geometry.getAttribute('position') as T.BufferAttribute
      const a=this.undeformed
      const strength=Math.min(4.4,p.force*6.8)
      const size=[290,110,54,380,184,210][catalog[p.tool].basis]
      for(let i=0;i<a.length;i+=3) {
        const u=a[i]-p.u,v=a[i+1]-p.v
        const weight=strength*Math.exp(-(u*u+v*v)/size)*clamp((a[i+2]+6)*.099)
        attr.array[i+1]=a[i+1]-p.bend*.10*weight
        attr.array[i+2]=a[i+2]-weight
      }
      attr.needsUpdate=true
    }
  }
}
