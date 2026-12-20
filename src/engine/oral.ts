import {clamp,TAU,type Pose} from './models.ts'

// Pressure at a tongue-palate seal and a lip seal have very different
// radiation. Each separating patch drives short, time-varying resonances.
// Frequencies glide while the aperture opens, then settle as energy dies.
// The pool also handles the isolated wet pops in the two continuous poses.
const slots=36
export class Oral {
  private rate:number
  private seed:number
  private cursor=0
  private u=new Float64Array(slots)
  private v=new Float64Array(slots)
  private re=new Float64Array(slots)
  private im=new Float64Array(slots)
  private rotX=new Float64Array(slots)
  private rotY=new Float64Array(slots)
  private glide=new Int32Array(slots)
  private delay=new Int32Array(slots)
  private life=new Int32Array(slots)
  private count=0
  private last=0
  private air=0
  private puff=0
  private wall=0
  private airAim=0
  private proximity=0
  private pulse=0
  private release=0
  private seal=0
  private low=0
  private soft=0
  private mid=0
  private broad=0
  private current=''
  private fizz=0
  private film=0
  private bright=0
  private breath=0
  private turbulence=0
  private flow=0
  private fast=0
  private slow=0
  private wait=0
  private airChest=0
  private chest=0
  private rim=0
  private lipFlow=0
  private lipIn=0
  private gust=0
  private plosive=0
  private gap=0
  private lipVel=0
  private lipX=0
  private lipAir=0
  private suction=0
  private load=0
  private inhale=0
  private rapid=false
  private moisture=0
  private creak=0
  private tongue=false
  private kiss=false
  constructor(rate:number,seed:number){this.rate=rate;this.seed=seed|1}
  private rng(){
    let x=this.seed
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return (x>>>0)/4294967296
  }
  private emit(f:number,mag:number,t60:number,ms=0,bend=0,span=3){
    const i=this.cursor++
    if(this.cursor===slots)this.cursor=0
    const w=TAU*f/this.rate,r=Math.exp(-6.91/(this.rate*t60))
    this.u[i]=mag*(.77+.42*this.rng())*(this.rng()>.5?1:-1)
    this.v[i]=0
    this.re[i]=r*Math.cos(w);this.im[i]=r*Math.sin(w)
    this.life[i]=Math.ceil(t60*this.rate)
    this.delay[i]=Math.round(this.rate*ms*.001)
    const n=this.glide[i]=bend?Math.round(this.rate*span*.001):0
    if(n){
      this.rotX[i]=Math.cos(w*bend/n)
      this.rotY[i]=Math.sin(w*bend/n)
    }
    this.count=Math.max(this.count,i+1)
  }
  reset(id:string){
    this.life.fill(0)
    this.current=id
    this.tongue=id==='mouth'
    this.kiss=id==='kiss'
    this.last=this.air=this.puff=this.wall=this.airAim=this.proximity=0
    this.pulse=this.release=this.seal=this.low=this.soft=this.mid=this.broad=this.fizz=this.film=0
    this.bright=this.breath=this.turbulence=this.flow=this.fast=this.slow=this.wait=0
    this.gust=this.plosive=this.gap=0
    this.lipFlow=this.lipIn=this.lipVel=this.lipX=this.lipAir=this.suction=this.load=0
    this.airChest=this.chest=this.rim=this.inhale=this.moisture=this.creak=0
    this.count=0
  }

  private fracture(force:number,shape:number,wet:number,rapid:boolean){
    const r=this.rng()
    if(this.tongue){
      // A small forward pocket rings high and bright. A larger cavity
      // left by the tongue body produces a lower, rounded second click.
      const tip=shape+.57*r>.874
      const f=tip?3140+940*r:858+912*shape+370*r
      const level=force*(tip?.36:.325)
      const open=tip?-.061+.24*this.rng():.16+.44*this.rng()
      this.emit(f,level,tip?.012:.020,0,open,2.6)
      this.emit(f*(tip?1.27:1.53),level*.33,.011,.42,.12,1.1)
      this.emit(f*.88,level*.31,.016,1.05,.28,3)
      this.emit(195+271*r,level*(tip?.076:.126),.035,.32,.28,5)
      this.emit(3430+1170*shape,level*.21,.011,2.5,.15,2)
      this.pulse+=.162*force
      this.puff+=(rapid?.073:.036)*force
    }else{
      // Separation of a lip rim propagates in arcs. The first arc is a
      // short rounded pressure pulse. Narrower wet gaps part out of phase.
      const small=shape+.42*r>.875
      const rounded=!small&&shape+.52*r<.355
      const f=small?5380+958*r:rounded?1830+563*r:3120+766*r+686*shape
      const body=rounded?1:small?.10:.23+.52*shape
      const duration=(small?.005:rounded?.012:.009)*(.69+.47*this.rng())
      const amp=force*(small?.40:rounded?.235:.331)
      const spread=.22+this.rng()**2*1.25
      this.emit(362+212*r,.014*body*force,.024,.65,.61,3.8)
      this.emit(1490+530*shape,.044*body*force,.015,1.2,.41,3.4)
      this.emit(f,amp,duration,.04,-.07+.22*this.rng(),1.35)
      this.emit(f*(.86+.14*r),amp*.64,.006,spread,.16,1.47)
      this.emit(f*(rounded?1.79:1.22),amp*.37,.007,2.2*spread,.22,2)
      this.emit(f*(rounded?2.21:.91),amp*.32,.007,3.2*spread,.16,3.3)
      this.lipIn+=force*body*(.23+this.rng()*.33)
      this.pulse+=(.077+.13*body)*force
      this.puff+=(.015+.044*shape)*force
      this.rim+=force*(.033+.09*shape)
      this.plosive+=clamp((14.1-this.gap)/8)*force*this.rng()**2
    }
    // Individual liquid bridges do not all fail in the first millisecond.
    // The residual film limits the energy that can be spent on satellites.
    const n=3+Math.floor((this.kiss?9:10)*wet+3*this.rng())
    const spread=28+this.rng()*(this.kiss?86:57)
    for(let j=0;j<n;j++){
      const offset=2+spread*this.rng()**2
      const freq=this.kiss?2130+3560*this.rng():690+3300*this.rng()**1.8
      const mag=force*(.013+.125*this.rng()**2)*(.57+wet)*Math.exp(-offset/79)
      this.emit(freq,mag,.008+.014*this.rng(),offset,-.15+.68*this.rng(),1.9)
    }
    if(this.rng()<.25+wet*.52){
      const offset=(rapid?37:66)+this.rng()*(rapid?48:99)
      const freq=this.kiss?3510+640*this.rng():760+1980*this.rng()
      const mag=(.041+.099*this.rng())*force
      this.emit(freq,mag,.016,offset,.16,2.6)
      this.emit(freq*1.31,.62*mag,.011,offset+.84,.12,1)
    }
  }
  control(p:Pose,step:number){
    const deep=this.current==='hollow'
    const e=p.energy,g=p.grip
    const falling=clamp(-p.slide*this.rate/step*.18)
    const pressure=clamp(e*g)
    this.proximity=e
    this.gap=p.w
    this.seal+=(pressure-this.seal)*.028
    if(this.tongue||this.kiss){
      const rapid=p.technique==='patter'
      this.rapid=rapid
      this.inhale+=.0042*(e*p.flow-this.inhale)
      // The aperture points past the ear. A burst of air follows a seal
      // release, not the movement of the head or a held, closed mouth.
      const jet=clamp(3.2*p.hit+.32*falling)
      const offAxis=clamp(17/Math.max(17,p.w),.2,1)
      this.airAim=this.inhale*offAxis*(.013+.19*jet)
      this.airChest=e*offAxis*jet*(rapid?.048:this.kiss?.026:.034)
      this.moisture+=.0027*(e*(.3+.9*p.stroke)-this.moisture)
      this.creak+=(Math.max(0,g-.56)*e-this.creak)*.034
      this.load+=.08*(e*g-this.load)
      this.flow+=(p.stroke-this.flow)*.016
      // Film accumulates while closed and drains during the release.
      const source=(this.kiss?.28:rapid?.53:.19)+.36*p.stroke
      this.film+=(source*e+g*e*.42-this.film)*.0085
      this.wait-=step
      if(p.hit>this.last+.002&&this.wait<=0){
        this.fracture(p.hit,p.stroke,clamp(this.film),rapid)
        this.film*=.63
        this.wait=.062*this.rate
      }else if(this.film>.024 && e>.03 && this.rng()<step/this.rate*(this.film+this.creak*(this.kiss?2.24:1))*(rapid?64:37)){
        const f=this.kiss?2180+2240*this.rng():696+2520*this.rng()**1.8
        const x=(.008+.066*this.rng()**2)*this.film*(.43+.78*g+.31*this.moisture)*(.072+.88*jet+.23*falling)
        this.emit(f,x,.014,0,.36,1.8)
        this.emit(f*1.56,x*.42,.009,1.3,.22,2.1)
      }
      this.last=p.hit
      return
    }
    this.airAim=e*(.023+.062*g+falling*.24)
    if(p.hit>this.last+.002){
      const force=p.hit,r=this.rng()
      this.emit(deep?84+54*r:341+115*r,force*(deep?.08:.093),.083)
      this.puff+=force*.14
    }
    this.last=p.hit
    const wet=deep?.24*g:.8*g+falling
    this.film+=((wet*e)-this.film)*.018
    if(this.rng()<this.film*step*(deep?12:58)/this.rate&&e>.013){
      const r=this.rng(),x=deep?.026:.049
      const f=deep?111+124*r:460+2180*r*r
      const amp=x*(.36+1.64*this.rng()**2)*this.film
      this.emit(f,amp,deep?.047:.021)
      this.emit(f*1.76,amp*.5,.014,1.7)
      this.fizz+=amp*.76
    }
    this.release=falling
  }
  sample(){
    const white=this.rng()*2-1
    this.broad+=.71*(white-this.broad)
    this.mid+=.19*(this.broad-this.mid)
    this.soft+=.024*(this.mid-this.soft)
    this.low+=.0077*(this.soft-this.low)
    this.air+=.0018*(this.airAim-this.air)
    this.wall+=.018*(this.low-this.wall)
    this.puff*=.99911
    this.fizz*=.988
    let sum=0
    for(let i=this.count-1;i>=0;i--){
      if(this.life[i]<=0){if(i===this.count-1)this.count--;continue}
      if(this.delay[i]>0){this.delay[i]--;continue}
      this.life[i]--
      const u=this.u[i],v=this.v[i],x=this.re[i],y=this.im[i]
      this.u[i]=x*u-y*v
      this.v[i]=y*u+x*v
      if(this.glide[i]>0){
        this.re[i]=x*this.rotX[i]-y*this.rotY[i]
        this.im[i]=x*this.rotY[i]+y*this.rotX[i]
        this.glide[i]--
      }
      sum+=this.v[i]
    }
    if(this.tongue||this.kiss){
      // Different time constants for air moving past the microphone,
      // orifice noise in the narrow gap and the actual fracture impulse.
      this.pulse*=this.kiss?.9914:.9887
      this.fast+=.46*(this.broad-this.fast)
      this.slow+=.26*(this.fast-this.slow)
      this.bright+=.44*(this.slow-this.bright)
      this.turbulence+=.00044*(white-this.turbulence)
      this.breath+=.067*(this.mid-this.breath)
      this.rim*=.9982
      this.chest+=.00275*(this.low-this.chest)
      this.plosive*=.99956
      this.gust+=.00088*(this.plosive-this.gust)
      // Lossy spring with gradually widening aperture. The small residual
      // pressure behind pursed lips relaxes more slowly than the wet seal.
      if(this.kiss){
        this.lipIn*=.99931
        this.lipFlow+=.0039*(this.lipIn-this.lipFlow)
        this.suction+=.00082*(this.load*this.load-this.suction)
        const k=.0024+.013*this.lipFlow+.0067*this.flow
        this.lipVel+=k*(this.mid-this.lipX)-.056*this.lipVel
        this.lipX+=this.lipVel
        this.lipAir+=.16*(this.fast-this.lipAir)
      }
      const pressure=this.wall+.51*this.soft
      const s=(this.breath-this.soft)*.056+(this.mid-this.breath)*(.023+.038*this.flow)
      const air=this.air*(.87*s+.13*pressure+.007*(this.broad-this.mid))*(.91+clamp(this.turbulence*15,-.39,.5))
      const suck=this.seal**3*(this.kiss?.094:.056)*(.48*(this.slow-this.bright)+.39*(this.breath-this.soft)+.41*pressure)
      const breakNoise=this.pulse*(1.86*(this.fast-this.bright)+.20*(this.broad-this.fast))
      const hiss=this.rim*(.068*(this.broad-this.mid)+.095*(this.fast-this.mid))
      const wake=this.airChest*(this.chest*(this.rapid?3.2:2.7)+this.wall*.16)
      const lips=this.kiss?(this.lipFlow+.018*this.suction)*(.079*this.lipX+.062*(this.slow-this.lipAir)+.136*pressure)+2.6*this.gust*this.chest:0
      return sum+breakNoise+air+suck+this.puff*pressure+wake+hiss+lips
    }
    const deep=this.current==='hollow'
    const breath=deep?
      (.14*this.proximity+this.seal+.28*this.release*this.proximity)*(1.8*this.wall+.19*this.soft+.006*this.mid):
      (.63*this.wall+.19*this.soft+.019*this.mid)*this.film+.23*this.air*this.soft
    const snap=(this.broad-.42*this.mid)*this.fizz*(deep?.18:1)
    return sum+breath+snap+this.puff*(this.wall+this.soft)
  }
}
