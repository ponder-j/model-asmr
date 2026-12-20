import {Approach} from './approach.ts'
import type {Take} from './pose-data.ts'
import {cadence} from './catalog.ts'
import type {Hand} from './gesture.ts'
import type {Directive} from './score.ts'
import {clamp,materials,smooth,TAU,type Settings,type Side,type Vec3} from './models.ts'

export interface LipPose {
  take:Take
  cel:number
  progress:number
  side:Side
  tool:number
  xyz:Vec3
  reach:number
  gap:number
  opening:number
  pressure:number
}

// One performer, one acoustic aperture. Both side tracks can request
// voice, but there cannot be two mouths. The transit passes behind the mic.
export class Mouth {
  state:LipPose={take:'left',cel:0,progress:0,side:-1,tool:-1,xyz:[9,80,-164],reach:0,gap:0,opening:0,pressure:0}
  private t=0
  private phase=0
  private prev=0
  private breath=0
  private shape=0
  private lean=0
  private recovery=0
  private prior=0
  private age=0
  private next=5.6
  private dx=0
  private passage=new Approach()
  private nominal:Side=-1
  private manual:Side=-1
  private active=false
  private release=0
  private focus=-1
  get snapshot(){
    const p=this.state
    return !this.active&&this.passage.resting?null:{...p,xyz:[...p.xyz] as Vec3}
  }
  step(a:Hand,b:Hand,c:Settings,dt:number,da?:Directive,db?:Directive){
    const left=materials[a.tool].player==='mouth'&&(!da||da.active)
    const right=materials[b.tool].player==='mouth'&&(!db||db.active)
    const p=this.state
    if(!left&&!right&&!this.active&&this.passage.resting)return
    if(!this.active&&(left||right)){
      this.t=this.age=this.phase=this.prev=this.prior=this.release=this.recovery=this.lean=0
      this.next=c.focus==='alternate'?3.52:5.6
      this.nominal=c.focus==='right'?1:-1
    }
    this.active=left||right
    const elapsed=dt*c.tempo
    this.age+=elapsed
    this.t+=elapsed
    const touch=!da&&(c.mode==='touch'||!!a.override||!!b.override)
    if(a.override)this.manual=-1
    if(b.override)this.manual=1
    if(this.age>=this.next){
      this.nominal=this.nominal===1?-1:1
      this.age=0
      this.next=(c.focus==='alternate'?3.85:6.15)+.59*Math.sin(2.31*this.t)
    }
    const desired=left&&!right?-1:right&&!left?1:touch?this.manual:
      c.focus==='right'?1:c.focus==='left'?-1:this.nominal
    const h=desired<0?a:b
    const d=desired<0?da:db
    const tool=materials[h.tool]
    const id=tool.id
    const emit=this.active&&(!touch||!!h.override)
    const swap=emit?h.p.swap:1
    const focus=clamp(d?d.power:h.override?.strength??.8,0,1.5)
    const u=h.override?.u??d?.u??0
    const v=h.override?.v??d?.v??0
    const away=clamp((d?.gap??h.override?.gap??0)*.96,0,22)+clamp(-(d?.distance??0),-3,84)
    const tongue=id==='mouth',kiss=id==='kiss',articulated=tongue||kiss
    const rate=cadence(id,h.p.technique)
    this.phase+=elapsed*rate*clamp(1+.21*Math.sin(this.t*3.46)+.12*Math.cos(this.t*5.73),.41,1.48)
    const beat=d?.phase??this.phase
    const patter=h.p.technique==='patter',pair=h.p.technique==='peck'
    // At a fixed score tempo vary the intervals inside a group without
    // drifting from its clock. The last part is a short breath/reset.
    const block=tongue?3:2
    const within=beat%block
    const phrase=Math.floor(beat/block)
    const sway=.5+.5*Math.sin(phrase*1.83+.38*Math.cos(phrase*2.47))
    const stretch=patter?.67+.27*sway:tongue?.48+.235*sway:pair?1:.64+.334*sway
    const motor=within<stretch*block?within/stretch:block
    const number=Math.floor(beat/block)*block+Math.floor(motor)
    const swing=Math.sin(2.173*number+1.5*Math.cos(.754*number+this.t*.31))
    const u0=motor%1
    const second=.281+.122*sway
    const r=pair?(u0<second?u0/second:(u0-second)/(1-second)):u0
    const position=pair&&u0>=second?.248:.43
    const fire=position+.062*swing
    const fill=smooth((r-.015)/(fire-.038))*(1-smooth((r-fire)/(tongue?.088:.048)))
    const breath=.5+.5*Math.cos(this.t*1.58+.66*Math.sin(this.t*.97)-2.45)
    const relax=smooth((within/block-stretch+.17)/.27)*(1-smooth((within/block-.88)/.12))
    this.lean+=((articulated?(1-relax)*.53+fill*.47:0)-this.lean)*(1-Math.exp(-dt*7))
    const x=94+3.6*Math.sin(1.39*this.t)+.39*u+(articulated?1.4*Math.sin(4.25*this.t):0)
    // A tongue click or blown kiss is made in air. The ear scan ends at
    // y=34.61 mm and the mount at y=36. Keep even a downward manual
    // gesture above both; travel towards the listener is still independent.
    const lift=47.5+1.78*Math.cos(this.t*1.97)+.17*v-1.35*this.lean
    const hover=45.2+.5*(lift-45.2+Math.hypot(lift-45.2,1.24))
    const y=articulated?hover:32+2.7*Math.cos(this.t*1.97)+v*.27-2*this.lean
    const z=(id==='hollow'?-8:id==='lick'?-11:-16)-away+1.5*Math.sin(this.t*2.01)
      +(articulated?6.5*this.lean-2.45*breath:0)
    const ox=p.xyz[0],oy=p.xyz[1],oz=p.xyz[2]
    // The neck, shoulders, and gaze are already drawn into each cel.
    // Phase advances with audio time, including during an interrupted turn.
    this.passage.step(p,emit?desired:0,dt,x,y,z)
    const k=p.reach,s=p.side
    p.gap=Math.hypot(p.xyz[0]-s*93,p.xyz[1]-31,p.xyz[2]+5)
    const proximity=clamp((articulated?26:18)/(11+p.gap),0,1.27)
    const target=emit&&s===desired&&k>.5?smooth((k-.5)*2)*(1-swap)*proximity*focus*(.48+.87*c.force):0
    this.dx+=(target-this.dx)*(1-Math.exp(-dt*24))
    // A seal fracture excites a pulse. Wet motion continues between
    // closures. The slower head motion never follows individual syllables.
    const group=articulated?1:smooth((.83+Math.cos(this.t*2.36+.43*Math.sin(this.t*1.83)))*2.3)
    const q=id==='hollow'?.53+.44*Math.sin(beat*TAU):
      id==='lick'?smooth(.43+.54*Math.sin(beat*TAU)):fill
    const pressure=q*group
    this.recovery+=dt
    const broken=this.prev>.71&&pressure<=.71&&this.dx>.02&&this.focus===h.tool
    if(broken&&this.recovery>.076){
      const strength=articulated?(.73+.18*Math.sin(this.t*3.38)+.14*swing)*(pair&&u0>second?.78:1):
        .79+.19*Math.sin(this.t*4.13)
      this.release=clamp(this.dx*strength)
      this.recovery=0
    }
    this.focus=h.tool
    this.prev=pressure
    this.release*=Math.exp(-dt*(articulated?43:32))
    this.shape=clamp(.46+.26*swing+.19*Math.cos(this.t*2.92)+.07*pressure)
    this.breath=articulated?(.16+.37*breath**2+.16*relax)*(1-.46*pressure):0
    const part=articulated?(.11+.46*this.breath)*(1-q)+1.35*smooth(1-this.recovery/(kiss?.157:.113)):.22+.53*(1-q)
    p.opening+=((this.active?clamp(part)*clamp(1.84*this.dx):0)-p.opening)*(1-Math.exp(-dt*36))
    p.pressure=pressure*this.dx
    if(emit&&s===desired)p.tool=h.tool
    const speed=Math.min(750,Math.hypot(p.xyz[0]-ox,p.xyz[1]-oy,p.xyz[2]-oz)/dt)
    if(left)this.apply(a,s===-1&&desired===-1,speed,beat,pressure)
    if(right)this.apply(b,s===1&&desired===1,speed,beat,pressure)
    this.prior=pressure
  }
  private apply(h:Hand,chosen:boolean,speed:number,phase:number,pressure:number){
    const p=h.p,m=this.state
    p.xyz[0]=m.xyz[0];p.xyz[1]=m.xyz[1];p.xyz[2]=m.xyz[2]
    p.force=p.bend=p.flex=p.insertion=p.slosh=0
    p.speed=chosen?speed:0
    p.grip=chosen?pressure:0
    p.hit=chosen?this.release:0
    p.energy=chosen?this.dx:0
    p.phase=phase*TAU
    p.slide=chosen?(pressure-this.prior):0
    p.flow=chosen?this.breath:0
    p.stroke=chosen?this.shape:0
    p.w=m.gap
  }
}
