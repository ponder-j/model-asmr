import type {LipPose} from './mouth.ts'
import {clamp,mix,smooth,type Side} from './models.ts'
import {sequences,type Take} from './pose-data.ts'

// The camera gate and the 1536 x 1024 drawings share this world scale.
// Each pose is a complete drawing. Move its origin as a rigid object,
// adding the measured lip offset once to derive the acoustic aperture.
export const HEIGHT_MM=416
const mmPerPixel=HEIGHT_MM/1024
type Stop=Side|0
const duration:Record<Take,number>={left:.69,right:.72,riseL:.76,riseR:.79,across:1.22}
const nearX=(side:Stop,x:number)=>side?x*side:9
const nearY=(side:Stop,y:number)=>side?y:80
const nearZ=(side:Stop,z:number)=>side?z:-164

export class Approach {
  private take:Take='left'
  private u=0
  private aim=0
  private reconnect=false
  private correction=[0,0,0]
  private settle=0
  private x=94
  private y=36
  private z=-14
  private transition(from:Stop,to:Stop){
    this.take=from===0?(to<0?'left':'right'):to===0?(from<0?'riseL':'riseR'):'across'
    this.u=from===sequences[this.take].start?0:1
    this.aim=1-this.u
  }
  get resting(){
    const c=sequences[this.take]
    return this.u===0&&c.start===0||this.u===1&&c.end===0
  }
  private target(to:Stop){
    const c=sequences[this.take]
    const at=this.u===0?c.start:this.u===1?c.end:null
    if(at!==null){
      if(to!==at)this.transition(at,to)
      else this.aim=this.u
    }else if(to===c.end)this.aim=1
    else if(to===c.start)this.aim=0
    else if(this.take!=='across')this.aim=c.start===0?0:1
    else {
      // A release in transit finishes at the lowered gaze, then lifts
      // through the matching pose on the return strip.
      this.aim=.5
      if(this.u===.5){
        this.take='riseR'
        this.u=21/(sequences.riseR.points.length-1)
        this.aim=1
        this.reconnect=true
      }
    }
  }
  step(p:LipPose,to:Stop,dt:number,x:number,y:number,z:number){
    this.target(to)
    const take=p.take=this.take,c=sequences[take]
    const step=dt/duration[take]
    this.u+=clamp(this.aim-this.u,-step,step)
    if(Math.abs(this.u-this.aim)<1e-8)this.u=this.aim
    const span=c.points.length-1
    const frame=p.cel=Math.round(this.u*span)
    const first=c.points[0],last=c.points[span],current=c.points[frame]
    const f=smooth(this.u)
    const across=take==='across'
    const weight=across?Math.abs(2*f-1):c.start===0?f:1-f
    const pSide=across?(f<.5?-1:1):c.start||c.end
    p.side=pSide as Side
    p.reach=weight
    p.progress=this.u
    const lag=1-Math.exp(-dt*14)
    this.x+=lag*(x-this.x);this.y+=lag*(y-this.y);this.z+=lag*(z-this.z)
    const lift=across?4*f*(1-f):0
    const [px,py,pz]=p.xyz
    p.xyz[0]=mix(nearX(c.start,this.x),nearX(c.end,this.x),f)
      +(current[0]-mix(first[0],last[0],f))*mmPerPixel
    p.xyz[1]=mix(nearY(c.start,this.y),nearY(c.end,this.y),f)+lift*28
      -(current[1]-mix(first[1],last[1],f))*mmPerPixel
    p.xyz[2]=mix(nearZ(c.start,this.z),nearZ(c.end,this.z),f)-lift*(this.z+144)
    if(this.reconnect){
      // The two drawings share the same lowered gaze but were captured
      // at different depths. Join their rigid origins, then ease to rest.
      this.correction[0]=px-p.xyz[0]
      this.correction[1]=py-p.xyz[1]
      this.correction[2]=pz-p.xyz[2]
      this.settle=1
      this.reconnect=false
    }
    if(this.settle>0){
      const offset=smooth(this.settle)
      for(let i=0;i<3;i++)p.xyz[i]+=this.correction[i]*offset
      this.settle=Math.max(0,this.settle-dt/.285)
    }
  }
}
