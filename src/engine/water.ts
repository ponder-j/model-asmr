import {clamp,TAU} from './models.ts'
import type {Hand} from './gesture.ts'

// Suspended soft water bag. Pressure waves excite a low membrane mode
// and an inharmonic population of short lived air cavities. The surface
// rush follows collisions, so a reversal is heard even at zero grip speed.
export class WaterBag {
  private rate:number
  private seed:number
  private mix=0
  private target=0
  get excitation(){return this.target}
  private high=0
  private low=0
  private brown=0
  private crash=0
  private eventRate=0
  private squeeze=false
  private now=0
  private peak=0
  private wander=0
  private x=new Float64Array(32)
  private y=new Float64Array(32)
  private c=new Float64Array(32)
  private s=new Float64Array(32)
  private chirp=new Float64Array(32)
  private remaining=new Int32Array(32)
  private next=0
  constructor(rate:number,seed:number){this.rate=rate;this.seed=seed|1}
  rand() {
    let x=this.seed
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return (x>>>0)/4294967296
  }
  reset() {
    this.remaining.fill(0)
    this.mix=this.high=this.low=this.brown=this.crash=this.eventRate=this.peak=this.wander=this.target=0
  }
  private emit(f:number,mag:number,t60:number,bend:number) {
    const j=this.next++&31
    const a=TAU*f/this.rate
    const r=Math.exp(-6.908/(this.rate*t60))
    this.c[j]=Math.cos(a)*r
    this.s[j]=Math.sin(a)*r
    this.chirp[j]=bend*a/(t60*this.rate)
    this.x[j]=mag*(this.rand()>.5?1:-1)
    this.y[j]=0
    this.remaining[j]=Math.round(t60*this.rate)
  }
  control(hand:Hand) {
    const p=hand.p,air=hand.air
    this.squeeze=p.technique==='squeeze'
    const impulse=air.onset
    const pressure=clamp(Math.abs(air.strain)*.33)
    this.peak=Math.max(this.peak*.979,impulse)
    this.now=clamp(this.squeeze?.16*p.energy+pressure:.30*p.energy+.77*this.peak+.16*pressure)
    this.target=clamp(this.now*(.69+.37*Math.abs(p.slosh)))
    this.eventRate=(this.squeeze?44:294)*this.target**1.19/this.rate
    if(impulse>.065) {
      const strength=Math.pow(impulse,.66)
      this.crash=clamp(this.crash+.83*strength)
      this.emit(64+this.rand()*55,.21*strength,.147,-.16)
      this.emit(187+this.rand()*343,.086*strength,.074,.31)
      for(let i=0;i<2;i++)this.bubble(.063*strength)
    }
  }
  private bubble(amp:number) {
    // Inverse radius dependence of the trapped-bubble resonance.
    const radius=this.squeeze?1.16+6.3*this.rand()**1.28:3.4+10.8*this.rand()**1.53
    const freq=3260/radius
    const time=.031+.048*this.rand()
    this.emit(freq,amp*(.23+this.rand()**1.7*1.01),time,.24+this.rand()*.79)
  }
  sample() {
    this.mix+=(this.target-this.mix)*(this.target>this.mix?.0033:.00087)
    this.crash*=.99923
    this.wander+=.0067*(2*this.rand()-1-this.wander)
    const white=this.rand()*2-1
    this.high+=.57*(white-this.high)
    this.low+=.125*(this.high-this.low)
    this.brown+=.017*(this.low-this.brown)
    if(this.rand()<this.eventRate) {
      const a=(this.squeeze?.144:.112)*Math.sqrt(this.mix)*(.65+this.rand()*.65)
      this.bubble(a)
      if(this.rand()<.32)this.emit(1100+2600*this.rand(),a*.18,.018,-.16)
    }
    let sum=0
    for(let i=0;i<32;i++) {
      if(!this.remaining[i])continue
      this.remaining[i]--
      const c=this.c[i],s=this.s[i],x=this.x[i],y=this.y[i]
      this.x[i]=c*x-s*y; this.y[i]=s*x+c*y
      this.c[i]-=s*this.chirp[i];this.s[i]+=c*this.chirp[i]
      sum+=this.y[i]
    }
    const foam=(.023*this.high+.081*this.low+.63*this.brown)*(this.squeeze?.43:1)
    const hiss=foam*(this.mix+.44*this.crash)*(1+this.wander*4.03)
    return (.84*sum+hiss)*(this.squeeze?3.34:2.49)
  }
}
