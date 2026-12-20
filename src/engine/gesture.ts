import { clamp, materials, mix, Pinna, position, smooth, TAU } from './models.ts'
import type { Settings, Pose, Side, Gesture, Vec3 } from './models.ts'
import type { Directive } from './score.ts'
import {AirMotion} from './air.ts'
import {depthLimit,isAir} from './catalog.ts'

const sin = Math.sin
const cos = Math.cos

// A damped hand follows an intent, never a pre-sampled sequence of sounds.
// Strokes, circles, squeezes and paired taps have independent time scales.
export class Hand {
  side: Side
  pinna: Pinna
  air=new AirMotion()
  beadRadius=4.5
  bowlEdge=false
  source:Vec3=[0,0,0]
  p: Pose = { paired:false,stroke:0,slide:0,lagX:0,lagY:0,turn:0,fill:.5,flow:0,beads:0,technique:'sweep',zone:'roam',insertion:0,air:false,xyz:[0,0,0],grip:0,energy:0,slosh:0,phase:0,tool:0, swap:0, u: 0, v: 0, w: 0, lean: .57, force: 0, speed: 0, flex: 0, bend: 0, hit: 0 }
  override: Gesture | null = null
  private pressTime=0
  private origin=[0,0,0,0]
  private entry=1
  private releaseQueued=false
  tool = -1
  impact = 0
  normalSpeed = 0
  private spinAim=0
  friction = 0
  vibration = 0
  reach = 0
  tu = 0
  tv = 0
  gap = 0
  du = 0
  dv = 0
  dw = 0
  surface = 0
  springU = 0
  springV = 0
  compression = 0
  private onset = true
  private holdoff = 0
  private touchBlend = 0
  private touch: Gesture = { u: 0, v: 0, gap: 0, strength: 0 }

  constructor(side: Side, pinna: Pinna) {
    this.side = side
    this.pinna = pinna
  }
  // A click can begin and end in the same rendering quantum, especially
  // while a browser unlocks audio. Give the mass time to reach the ear.
  input(sample:Gesture|null) {
    if(sample){
      if(!this.override)this.pressTime=.058
      this.releaseQueued=false
      this.override=sample
    }else if(this.pressTime>0){
      this.releaseQueued=true
    }else this.override=null
  }

  plan(t: number, config: Settings, dt: number, change: number) {
    const right = this.side > 0
    const side = this.side, tool = config.tool, m = materials[tool]
    const act=this.p.technique
    const model = act==='tap' ? (m.basis===5?5:4) :
      act==='press' ? 3 : act==='circle'?2 : m.basis===1?1:0
    t*=m.tempo??1
    const a = t + (right ? .87 : 0)
    const bias = .5+.5*cos(t*.676+sin(t*.282)*1.4)
    const favoured = right ? 1-bias : bias
    let weight = .32+.68*favoured
    if (config.focus === 'alternate') weight = smooth((favoured-.40)/.20)
    if (config.focus === 'left' || config.focus === 'right') weight = (config.focus==='left') !== right ? 1 : 0
    const pressure = (.38+1.17*config.force)
    const pace = a + .23*sin(a*.71) + .071*sin(t*1.63+side) + .10*sin(t*.284)
    const rhythm = pace * TAU
    let u=0, v=0, angle=0, depth=0, lift=0
    switch (model) {
      case 0: {
        const arc = rhythm*.305 + .27*sin(a*.88)
        const arc2 = rhythm*.482
        const f = .5-.49*cos(.414*a)
        v = mix(19*sin(arc),12*cos(arc2),f) + 3.3*sin(a*.96)
        u = 3.5 + mix(5*cos(arc+.86),8*sin(arc2),f) + 1.6*sin(a*.75)
        angle = .54 + .109*cos(arc-.7) + .082*sin(a*.8)
        depth = .70+.21*cos(arc*2-.3)+.18*sin(arc2+.7)
        lift = 8*smooth((sin(arc+.4)-.66)*3.4)*(.5+.5*sin(a*.7))
        break
      }
      case 1: {
        const arc = .45*rhythm+.39*sin(a)
        u = 2+9*cos(arc) + 3.5*sin(a*1.29)
        v = 19*sin(arc+.12) + 3*sin(a*.65)
        angle = .51+.16*sin(arc+.8)+.05*sin(3.2*a)
        depth = .75+.21*sin(arc*2+.5)
        lift = 8*smooth((cos(arc)-.40)*1.9)
        break
      }
      case 2: {
        const arc = rhythm*.60+.32*sin(a*1.6), r = 6.7+3.7*cos(.682*a)
        u = -4 + r*.82*sin(arc) + 2.5*sin(a*.95)
        v = -1 + r*cos(arc) + 6.5*sin(.809*a)
        angle = .51+.12*cos(arc+.5)
        depth = .82+.25*sin(arc+1)+.16*cos(arc*2)
        lift = 4*smooth((cos(a*1.1)-.87)*8)
        break
      }
      case 3: {
        const arc = rhythm*.387+.3*sin(a*.91)
        u = 2.8+5*sin(arc)+3.5*sin(a*.67)
        v = 9*sin(arc*.59+.4)+5*sin(arc-.8)
        angle = .57+.093*sin(arc+.38)
        depth = .51+.56*sin(arc)+.15*cos(arc*2)
        lift = 5*smooth((-sin(arc)-.59)*2.7)
        break
      }
      default: {
        // Alternate sides in loose phrases. The second strike occasionally
        // drops out, leaving time for the low wood / long glass modes to die.
        const glass = model === 5
        const phase = t*(glass ? .80 : 1.21) + .112*sin(t*1.87) + .114*sin(1.64*t+side)
        const beat = phase - (right ? .46 : .13)
        const f = beat-Math.floor(beat)
        const dist = Math.min(f,1-f)
        const double = Math.abs(f-.276)
        const skip = smooth((.5+.5*sin(4.197*Math.round(beat)+.93*side)-.84)*7)
        const ghost = glass ? 0 : smooth((sin(2.73*Math.round(beat-.276)+side)-.52)*2.1)
        const lobe = smooth(1-dist/((glass ? .21 : .166)+.036*sin(a*2.72)))
        const strike = Math.max((1-skip)*lobe,ghost*smooth(1-double/.122)*.993)
        u = 5.1+5.7*cos(.87*a)+2.2*sin(2.75*a)
        v = 12*sin(.92*a) + 4*sin(a*1.82)
        angle = .62+.065*cos(.8*a)-strike*.174
        depth = strike*(.84+.32*cos(2.4*a))
        lift = (1-strike)*(glass ? 14 : 18)
        break
      }
    }
    // Motion is defined by the part actually touching the capsule.
    // Each trace remains overridable by a scored path or a pointer.
    this.spinAim=0
    if(model>=4&&(m.id==='spoon'||m.id==='wood'||m.id==='glass')){
      const scoop=m.id==='spoon', crystal=m.id==='glass'
      const beat=t*(scoop?.82:crystal?.69:1.02)+.095*sin(1.46*t+side)+(right?.49:0)
      const phase=beat-Math.floor(beat)
      const group=Math.floor(beat)
      const ghost=.51+.48*sin(group*3.73+side*1.41)
      const first=smooth(1-Math.abs(phase-.19)/(scoop?.153:.14))
      const second=smooth(1-Math.abs(phase-(scoop?.344:crystal?.427:.384))/(scoop?.101:.108))
      const third=smooth(1-Math.abs(phase-.576)/.095)
      const hit=Math.max(first,second*(crystal?ghost:scoop?.96:.91+.085*ghost),third*(scoop||crystal?0:.61+.39*ghost))
      const close=smooth((ghost+.16)/.37)
      const contact=close*hit
      angle=(scoop?.38:.64)+.055*cos(a*.78)-.154*contact
      lift=(1-contact)*(scoop?8:crystal?13:11)
      depth=contact*(.83+.28*cos(2.4*a))
      if(m.id==='wood'){
        // The short rebound lifts the mallet above the upper helix.
        u=5.7+4.1*cos(a*.8)
        v=14.8+5.7*sin(a*.9)+8.4*(1-contact)
        angle=.54+.16*contact+.064*sin(a*1.1)
      }
      if(scoop){
        u=1.6+6.4*cos(a*.94)
        v=22+2.2*sin(a*.83)
        this.spinAim=-.82+.15*sin(a*.75)
      }
    }
    if(model<4) switch(m.id){
      case 'brush':{
        const t=rhythm*.51+.29*cos(a*2.3)
        u=4+5.4*sin(t+.81)+1.4*cos(a*1.7)
        v=19.8*cos(t)+2.6*sin(a*1.17)
        angle=.58+.18*cos(t+.95)
        depth=.63+.26*sin(t-.2)+.19*sin(a*1.81)
        lift=7.8*smooth((cos(t-.3)-.64)/.33)
        if(config.focus==='both')lift+=6*smooth((.46-favoured)/.35)
        this.spinAim=.46*sin(t)
        break
      }
      case 'feather':{
        const arc=.35*rhythm+.4*sin(a*.73)
        u=6+9*cos(arc-.52)
        v=23*sin(arc)+3.2*cos(a*.64)
        angle=.36+.22*cos(arc)
        depth=.61+.24*cos(arc+.63)
        lift=7*smooth((sin(arc+.6)-.41)*2.7)
        this.spinAim=.66*cos(arc)
        break
      }
      case 'swab':{
        const turn=rhythm*1.43+.4*sin(2.3*a)
        const path=rhythm*.42+.21*cos(2.1*a)
        u=-4+4.3*cos(path)+1.7*sin(turn)
        v=-1+6.4*sin(path)+2.9*cos(turn)
        angle=.52+.08*sin(path)+.055*cos(turn)
        depth=.63+.26*cos(turn*2)+.16*sin(path)
        lift=3.3*smooth((sin(a*2.2)-.65)*4)
        this.spinAim=1.96*sin(turn)
        break
      }
      case 'goose':{
        const push=.57*rhythm+.42*sin(a*1.33)
        u=-5.2+3.4*cos(push-.6)
        v=3.6*sin(push)+5*sin(.87*a)
        angle=.45+.13*sin(push)
        depth=.54+.48*sin(push)+.09*sin(3*push)
        lift=3.8*smooth((-sin(push)-.44)*2)
        this.spinAim=1.16*cos(push*1.87)
        break
      }
      case 'lash':{
        const flick=rhythm*1.13+.21*sin(a)
        u=6.4+4.7*cos(.62*a)+3.1*cos(flick)
        v=-1+10.6*sin(a*1.57)+7.2*sin(flick)
        depth=.63+.19*sin(flick-.23)
        lift=2.6*smooth((cos(flick)-.33)*1.63)
        this.spinAim=.52*sin(flick-.32)
        break
      }
      case 'snow':{
        const roll=rhythm*.37
        u=4+7.5*cos(roll)
        v=12.4*sin(roll)+4*cos(a*.81)
        depth=.51+.4*sin(2*roll+.3)
        lift=4*smooth((-cos(roll)-.61)*3.1)
        this.spinAim=1.27*cos(roll+.86)
        break
      }
      case 'sponge':case 'heart':{
        const tap=.67*rhythm+.54*cos(2.1*a)
        u=1.8+3.2*cos(a*.76)
        v=4.1*sin(a*1.32)
        depth=smooth(.48-.57*cos(tap))
        lift=5*smooth((cos(tap)-.30)*1.8)
        break
      }
      case 'wipe':{
        const stroke=.53*rhythm+.7*sin(.88*a)
        u=3+11.2*cos(stroke)
        v=10.3*sin(a*1.5)+6.8*cos(stroke-.42)
        this.spinAim=.28*cos(stroke)
        depth=.76+.16*cos(stroke-.3)
        lift=4.3*smooth((cos(stroke-.23)-.67)*4)
        break
      }
      case 'spikes':{
        const angle=.43*rhythm+.43*sin(a)
        u=1.5+9*sin(angle)
        v=14*cos(angle)-2.5*cos(1.4*a)
        depth=.69+.16*sin(angle)+.14*sin(2*angle)
        this.spinAim=1.5*sin(angle)+.4*sin(a)
        lift=0
        break
      }
      case 'cover':{
        // Cup and hold. The strongest pressure transient is on the seal
        // crossing, not while a closed palm remains in place.
        const t=.73*rhythm+.5*sin(1.95*a)
        const closed=smooth((sin(t)+.39)*1.6)
        u=3.4+1.2*cos(t)
        v=1.5+1.4*sin(t*.5)+4*(1-closed)
        angle=.43+.17*closed
        depth=.94*closed
        lift=16*(1-closed)
        break
      }
    }
    let gap = lift - depth*m.press*pressure*weight
    if (model < 4 && config.focus==='both') gap += (1-smooth(favoured*7))*(3.7+2*sin(.92*a))
    gap += 13*(1-smooth(weight*4))
    if (config.mode === 'touch' || weight===0 && (config.focus==='left'||config.focus==='right')) {
      u = 4
      v = right ? 1 : -2
      gap = 9
      angle = .55
    }
    if (this.override) {
      this.touch = this.override
    }
    this.touchBlend = clamp(this.touchBlend + dt*(this.override ? 24 : -6.8))
    const f = smooth(this.touchBlend)
    if (f>0) {
      const g = this.touch
      u=mix(u,g.u,f)
      v=mix(v,g.v,f)
      angle=mix(angle,.51+.007*v,f)
      gap=mix(gap,g.gap - g.strength*m.press*pressure,f)
    }
    if(config.mode==='touch'||this.override)this.spinAim=0
    this.tu = u
    this.tv = v - change*58
    this.gap = gap+change*33
    this.p.lean += (angle-this.p.lean)*(1-Math.exp(-18*dt))
  }

  // Semi-implicit integration at ~1.5 kHz. Spring/damper on the handle,
  // unilateral nonlinear contact on the probe, and a 2-axis bristle state
  // transitioning from sticking to sliding.
  step(t: number, config: Settings, dt: number, change: number, directed?:Directive) {
    if(this.pressTime>0) {
      this.pressTime-=dt
      if(this.pressTime<=0&&this.releaseQueued)this.override=null
    }
    const p=this.p, tool=directed?.tool ?? config.tool, m=materials[tool]
    p.tool=tool
    p.swap=directed?.swap ?? change
    p.technique=directed?.technique??(config.technique==='auto'||!m.options.includes(config.technique)?m.action:config.technique)
    p.zone=depthLimit[m.id]?(directed?.zone??config.zone):'roam'
    // A pointer on the tail steers Fin.tip, which always has a directive.
    // Keep the two idle hand masses off the silicone. Pointer release
    // timing above still runs, so a brief touch cannot stick down.
    const parkedTailInput=!directed&&m.player==='tail'
    if(parkedTailInput||m.player==='mouth') {
      if(parkedTailInput){
        p.speed=p.energy=p.bend=p.slosh=p.flow=0
        p.w=13
        this.vibration=this.springU=this.springV=0
      }
      this.tool=tool
      p.air=false
      p.force=p.insertion=p.stroke=p.turn=p.slide=p.flex=p.hit=p.grip=0
      p.u=p.v=0
      this.air.reset()
      this.du=this.dv=this.dw=this.friction=this.impact=this.normalSpeed=this.compression=0
      return
    }
    if(isAir(p.technique)) {
      this.tool=tool
      p.air=true
      this.du=this.dv=this.dw=this.friction=this.impact=this.normalSpeed=this.compression=0
      this.air.step(p,this.side,t,dt,config,this.override,directed)
      return
    }
    if(p.air) {
      p.air=false
      this.tool=-1
      this.air.reset()
      p.grip=p.energy=p.slosh=p.phase=p.turn=p.flow=p.beads=p.lagX=p.lagY=0
      p.fill=.5
    }
    const entry=directed?.entry??1
    if(entry<this.entry){
      this.origin[0]=this.tu;this.origin[1]=this.tv
      this.origin[2]=this.gap;this.origin[3]=p.insertion
    }
    this.entry=entry
    if(directed) {
      this.spinAim=directed.lean-.53
      this.tu=directed.u
      this.tv=directed.v-directed.swap*48
      this.gap=directed.gap+directed.swap*33
      p.lean+=(directed.lean-p.lean)*(1-Math.exp(-20*dt))
    } else {
      this.plan(t,config,dt,change)
    }
    const insert=directed?.depth??config.insertion
    let target=0
    if(p.zone==='rim'){
      const y=clamp(this.tv*1.37,-23,24)
      this.tu=13.4-6.2*(y/24)**2+this.tu*.14
      this.tv=y
    } else if(p.zone==='bowl'){
      this.tu=-2+this.tu*.38
      this.tv=2+this.tv*.42
    } else if(p.zone==='canal') {
      this.tu=-8.53+clamp(this.tu*.104,-1.37,1.37)
      this.tv=-3.62+clamp(this.tv*.094,-1.91,1.91)
      target=insert*depthLimit[m.id]*smooth((5-this.gap)/5)
    }
    if(entry<1&&tool===this.tool){
      this.tu=mix(this.origin[0],this.tu,entry)
      this.tv=mix(this.origin[1],this.tv,entry)
      this.gap=mix(this.origin[2],this.gap,entry)
      target=mix(this.origin[3],target,entry)
    }
    p.insertion+=(target-p.insertion)*(1-Math.exp(-dt*7.2))
    if(this.tool!==tool)p.insertion=0
    if (this.tool !== tool) {
      this.tool=tool
      p.u=this.tu
      p.v=this.tv
      p.lean=.57
      p.turn=this.spinAim
      this.surface = this.pinna.height(tool,p.u,p.v)+m.radius
      p.w = this.surface + Math.max(1.4,this.gap)
      p.flex = p.speed = p.force = p.bend = p.hit = 0
      this.du=this.dv=this.dw=this.springU=this.springV=this.compression=0
      this.onset=true
    }
    const omega = this.override ? 72 : 30
    this.du = clamp(this.du + (omega*omega*(this.tu-p.u)-2*omega*this.du)*dt,-480,480)
    this.dv = clamp(this.dv + (omega*omega*(this.tv-p.v)-2*omega*this.dv)*dt,-530,530)
    p.u+=this.du*dt
    p.v+=this.dv*dt
    const last=this.surface
    this.surface=this.pinna.height(tool,p.u,p.v)+m.radius-p.insertion*10
    const sv = (this.surface-last)/dt
    const distance = this.surface-p.w
    const inward = sv-this.dw
    this.normalSpeed = inward
    const depth = Math.max(0,distance)
    const elastic = m.k*Math.pow(depth,m.exponent)
    const normal = depth > 0 ? clamp(elastic + m.damping*inward*Math.min(1,depth*4),0,2.4) : 0
    const damper = 1.68*Math.sqrt(m.mass*m.hand*.001)
    const hand = m.hand*(this.surface+this.gap-p.w) - damper*this.dw
    this.dw = clamp(this.dw + (normal+hand)*1000/m.mass*dt,-650,650)
    p.w += this.dw*dt
    this.impact=0
    this.holdoff-=dt
    if (distance<-.055) this.onset=true
    if (depth>0 && this.onset && this.holdoff<=0) {
      this.onset=false
      this.holdoff=.038
      // Momentum transfer is proportional to approach speed and moving mass.
      this.impact=clamp(inward*.0049*Math.sqrt(m.mass/.018),0,1.65)
      p.hit = this.impact
    }
    p.hit *= Math.exp(-dt*18)
    this.compression = depth
    p.force += (normal-p.force)*(1-Math.exp(-dt*190))
    const twist=(this.spinAim-p.turn)*(1-Math.exp(-dt*35))/dt
    p.turn+=twist*dt
    const slipSpeed=Math.min(10,m.radius)*twist
    p.speed = Math.sqrt(this.du*this.du + this.dv*this.dv + sv*sv*.39+slipSpeed*slipSpeed)
    // Elasto-plastic surface memory in mm. Pressure is applied after the
    // stiction deflection, so the contact cannot do work after separation.
    const slip = m.grain*(1+.51*Math.exp(-p.speed*.059))
    const decay = Math.exp(-dt*(p.speed/slip+(depth<=0?175:0)))
    const travel = (1-decay)*slip/Math.max(.01,p.speed)
    this.springU = this.springU*decay + this.du*travel
    this.springV = this.springV*decay + this.dv*travel
    const traction = Math.min(1.1,Math.sqrt(this.springU**2+this.springV**2)/m.grain+Math.abs(slipSpeed)/Math.max(.01,p.speed))
    this.friction = m.mu*p.force*traction*(1+.79*p.insertion)
    const targetBend = -Math.sign(this.dv)*Math.min(1,Math.abs(this.dv)/35)*Math.min(depth,8)
    p.bend += (targetBend-p.bend)*(1-Math.exp(-dt*24))
    p.flex += (depth-p.flex)*(1-Math.exp(-dt*90))
    position(p.xyz,this.side,p.u,p.v,p.w)
  }
}
