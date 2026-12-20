import {Oral} from './oral.ts'
import {Surface} from './surface.ts'
import {Particles} from './particles.ts'
import {trimDb,type Motion} from './catalog.ts'
import {EarCavity} from './cavity.ts'
import {Column} from './column.ts'
import {WaterBag} from './water.ts'
import { clamp, materials, TAU } from './models.ts'
import type { Hand } from './gesture.ts'

// A spatial surface profile, moving fibers, and damped structural modes.
// No recordings are used. All state is allocated outside the sample loop.
export class Exciter {
  rate: number
  mix: Particles
  cavity:EarCavity
  oral:Oral
  coating:Surface
  column:Column
  pouring=false
  bag:WaterBag
  bagActive=false
  air=false
  private motion?:Motion
  gain=1
  tool = -1
  seed: number
  material = materials[0]
  readonly texture = new Float32Array(8192)
  readonly re = new Float64Array(10)
  readonly im = new Float64Array(10)
  readonly poleR = new Float64Array(10)
  readonly poleI = new Float64Array(10)
  readonly gains = new Float64Array(10)
  readonly coupling = new Float64Array(10)
  private modes = 0
  // The comparison bench changes only the modal response. The tool mass,
  // contact solver, random texture and strike envelope stay identical.
  private response?:number[][]
  private loss=1
  setResponse(modes:number[][],loss:number) {
    if(this.tool!==-1||modes.length>this.re.length||!Number.isFinite(loss)||loss<=0)
      throw Error('请在激励之前设置有效的共振参数')
    this.response=modes
    this.loss=loss
  }
  get modalCount(){
    return this.material.player==='mouth'||this.pouring||this.bagActive||this.coating.active?0:this.modes
  }
  private velocity = 0
  private velocityStep = 0
  private amp = 0
  private ampStep = 0
  private space = 0
  private grit = 0
  private chance = 0
  private grains = 0
  private airA = 0
  private airB = 0
  private low = 0
  private mid = 0
  private surface = 0
  private drift = 0
  private memory = 0
  private impact = 0
  private pulse = 1
  private pulseStep = 0
  private decay = 0
  private cutoff = 0
  private tone = 0
  private displacement = 0
  private squeeze = 0
  private lastLoad = 0
  private loadTone = 0
  private vigour = 0
  private fine = 0
  private bulk=0
  private pressure=0
  private hold=0

  constructor(rate: number, seed: number) {
    this.mix=new Particles(rate,seed^0x2e35dd)
    this.cavity=new EarCavity(rate)
    this.oral=new Oral(rate,seed^0xe84cf)
    this.coating=new Surface(rate,seed^0x9123ac1)
    this.column=new Column(rate,seed^0x1766239)
    this.bag=new WaterBag(rate,seed^0x797351)
    this.seed=seed
    this.rate=rate
    for (let i=0;i<this.texture.length;i++) this.texture[i]=this.rand()
  }

  rand() {
    let x=this.seed
    x^=x<<13
    x^=x>>>17
    x^=x<<5
    this.seed=x
    return x/2147483648
  }

  private tune(scale: number, damping: number, y: number) {
    const bank=this.response??this.material.modes
    for (let i=0; i<bank.length; i++) {
      const [f,t60,g]=bank[i]
      const angle=TAU*f*scale/this.rate
      const r=Math.exp(-6.907755*damping*this.loss/(this.rate*t60))
      this.poleR[i]=Math.cos(angle)*r
      this.poleI[i]=Math.sin(angle)*r
      // Contact at a nodal point drives less of that mode.
      this.gains[i]=g*(.76+.24*Math.cos(.86*i+y*(i+1)*.048))
      this.coupling[i]=Math.sqrt(2*(1-r*r))
    }
  }

  private reset(tool: number) {
    this.tool=tool
    const m=this.material=materials[tool]
    this.modes=(this.response??m.modes).length
    this.amp=this.velocity=this.airA=this.airB=this.surface=this.mid=this.low=0
    this.lastLoad=this.grains=this.displacement=this.drift=this.memory=0
    this.squeeze=this.loadTone=this.fine=this.vigour=0
    this.bulk=this.pressure=this.hold=0
    this.re.fill(0)
    this.im.fill(0)
    this.pulse=1
    this.space=this.rand()*3300+3500
    this.tune(1,1,0)
  }

  // Update mechanical excitation at the same step as the mass integration.
  // The two interpolation ramps below join adjacent integration intervals.
  control(hand: Hand, step: number) {
    if (this.tool!==hand.tool||this.air!==hand.p.air||this.motion!==hand.p.technique) {
      this.motion=hand.p.technique
      this.reset(hand.tool)
      this.oral.reset(this.material.id)
      this.coating.reset(hand.tool)
      this.column.reset()
      this.bag.reset()
      this.air=hand.p.air
      this.gain=10**((trimDb[this.material.id]?.[this.motion]??this.material.trim??0)/20)
    }
    this.cavity.update(hand)
    const p=hand.p, m=this.material, rate=this.rate
    if(m.player==='mouth'){this.oral.control(p,step);return}
    this.pouring=p.air&&(m.id==='sakura'||m.id==='stream')
    if(this.pouring){this.column.control(p,m.id==='stream');return}
    this.bagActive=p.air && m.id==='tofu'
    if(this.bagActive){this.bag.control(hand);return}
    if(this.coating.active){
      this.coating.control(hand,step)
      if(m.id==='tail')this.mix.control(hand,step)
      return
    }
    this.mix.control(hand,step)
    const speed = clamp(p.speed,0,310)
    const normal = clamp(Math.abs(hand.normalSpeed),0,320)
    const load = Math.min(p.force,1.1)
    const change = Math.abs(load-this.lastLoad)
    this.lastLoad=load
    const frictive=p.paired&&m.id!=='goo'&&m.id!=='soup'
    const shearPower = frictive?
      m.id==='palms'?clamp(Math.abs(p.slide)/190)*p.grip*2.5:
      clamp(Math.abs(p.slide)/180)*p.grip*(m.id==='candy'?0:m.id==='stick'?.64:m.id==='cone'?.001:m.id==='tube'?.0008:m.id==='cards'?.22:.021)
      :p.air ?
      (m.texture==='palm'?p.grip*p.speed*.029:
        .65*p.energy**2+Math.abs(hand.air.strain)*.15) :
      hand.friction*speed*(p.zone==='rim'?.83:p.zone==='bowl'?1.34:1)
    const viscousPower = m.damping*normal*normal*clamp(load*10)
    const work = (m.basis>=4 ? .19 : 1)*shearPower +
      (m.basis===3 ? .82 : m.basis>=4 ? .002 : .08)*viscousPower
    const target = m.rub*.156*Math.pow(Math.max(0,work)*.48,.395)*(p.zone==='canal'?1.18:1)
    const s = 1-Math.exp(-step/((target>this.amp?.006:.018)*rate))
    this.ampStep = (target-this.amp)*s/step
    this.velocityStep = (Math.min(12, (speed+normal*.085)/(m.grain*rate))-this.velocity)/step
    this.grit = clamp(.27+speed*.004, .21, 1)
    this.chance = clamp((speed + (m.basis===3?normal*3:normal*.4))*m.rate/rate,0,.37)
    if(p.zone==='canal')this.chance*=1.91
    this.sqSetting(change,load,normal)
    this.decay = Math.exp(-TAU*(m.air*.48+speed*5)/rate)
    this.cutoff = 1-Math.exp(-TAU*m.air*(.71+.52*this.grit)/rate)
    this.tone = 1-Math.exp(-TAU*(135+speed*3.1 + m.basis*12)/rate)
    if (hand.impact>.002) {
      const strength = hand.impact
      this.tune(1+.027*this.rand()+p.v*.0018,.94+.11*this.rand(),p.v)
      this.pulse=0
      this.pulseStep = 1000/(m.pulse*(1.13-.19*Math.min(strength,1))*rate)
      this.impact = m.strike * Math.pow(strength,.78) * .70
    }
    // A sustained force on a stationary tool injects no acoustic energy.
    this.vigour += (clamp(speed/45)-this.vigour)*.08
  }

  private sqSetting(change:number, load:number, normal:number) {
    this.squeeze += (.12*clamp(normal/45)*clamp(load*12)-this.squeeze)*.057
    this.loadTone += (clamp(load*.7)-this.loadTone)*.15
    this.displacement += (Math.min(.9,change*41)-this.displacement)*.11
  }

  private track(x:number) {
    const i=x|0
    const f=x-i
    const a=this.texture[i&8191]
    return a+(this.texture[(i+1)&8191]-a)*f
  }

  sample(){
    // Soften unusually energetic grain breaks before binaural filtering.
    // The stereo-linked master limiter still handles overlapping sources.
    const x=this.emit()
    const d=Math.abs(x)-.21
    return d<=0?x:Math.sign(x)*(.21+.19*d/(.19+d))
  }
  private emit() {
    const m=this.material
    if(m.player==='mouth')return this.oral.sample()*this.gain
    if(this.pouring)return this.column.sample()*this.gain
    if(this.bagActive) return this.bag.sample()*this.gain
    if(this.coating.active) {
      const other=m.id==='tail'?.51*this.mix.sample():0
      return this.cavity.sample((this.coating.sample()+other)*this.gain)
    }
    this.amp += this.ampStep
    this.velocity += this.velocityStep
    this.space += this.velocity
    if (this.space>1e8) this.space-=81920000
    const s=this.space
    // The change of traversal velocity shifts texture spectra. Random fiber
    // releases add an independent, non-periodic micro-impulse process.
    const grain=this.track(s)
    const detail=this.track(s*5.7+1939)
    const profile=this.track(s*.173+232)
    const white=this.rand()
    this.airA += (white-this.airA)*this.cutoff
    this.airB += (this.airA-this.airB)*this.cutoff
    this.drift += (this.rand()-this.drift)*.004
    this.memory += (white-this.memory)*.015
    this.grains *= this.decay
    if (this.rand()+1 < 2*this.chance) {
      const x=this.rand()
      this.grains += x*(.39+2.3*x*x)
    }
    this.mid += (this.airA-this.mid)*.113
    this.low += (this.airB-this.low)*this.tone
    this.fine += (detail-this.fine)*.52
    this.surface += (grain-this.surface)*.27
    const sparkle=this.airA-this.airB
    const particles=this.grains
    const softness=this.loadTone
    let rub=0
    switch(m.basis) {
      case 0:
        rub=.43*this.airB+.48*this.mid+.81*this.low+.21*this.surface+.091*this.fine
          +.145*particles+.075*profile+.28*this.memory
        break
      case 1:
        rub=.45*sparkle+.59*this.airB+.3*this.low+.34*particles+.145*this.fine
          +.17*this.surface+.25*this.memory
        break
      case 2:
        rub=.31*this.airB+.25*this.mid+.7*this.low+.36*this.surface+.15*this.fine
          +.18*particles+.14*profile+.46*this.memory
        break
      case 3:
        rub=.33*this.airB+.41*this.mid+.74*this.low+.14*this.surface+.16*this.fine
          +(.44+1.8*this.squeeze)*particles+.32*this.memory
        break
      default:
        rub=.35*this.airB+.39*this.mid+.9*this.low+.21*this.surface+.12*this.fine+.2*particles
    }
    const fibers = rub*this.amp*(1+this.drift*4.1+profile*.15)*(1.0-softness*.20)
    let pulse=0
    if (this.pulse<1) {
      // Finite half-sine normal force. The integral, not the duration, is
      // proportional to the collision impulse. Harder tips retain more HF.
      pulse=this.impact*Math.sin(this.pulse*Math.PI)*1.5707963*this.pulseStep
      this.pulse += this.pulseStep
    }
    const drive = (white*.13+particles*.074+detail*.034)*this.amp*(this.air?.06:1)
    let ring=0
    for (let j=0;j<this.modes;j++) {
      const re=this.re[j], im=this.im[j]
      this.re[j]=this.poleR[j]*re-this.poleI[j]*im+pulse+drive*this.coupling[j]
      const y=this.poleI[j]*re+this.poleR[j]*im
      this.im[j]=y
      ring+=y*this.gains[j]
    }
    if(m.id==='goo'&&this.air){
      // Cohesion carries slow pressure through the palm. Only the tiny
      // surface releases radiate directly when squeezed, more when pulled.
      const pop=this.mix.sample()
      this.bulk+=.018*(fibers+.57*pop-this.bulk)
      this.pressure+=.0075*(this.bulk-this.pressure)
      this.hold+=.0052*(this.pressure-this.hold)
      const exposed=this.motion==='extend'?.29:.071
      return this.cavity.sample((this.hold*6+.41*this.pressure+.043*fibers+exposed*pop)*this.gain)
    }
    return this.cavity.sample((fibers + ring + pulse*(1.1+white*2.9) + this.mix.sample())*this.gain)
  }
}
