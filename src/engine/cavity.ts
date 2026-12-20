import {clamp,TAU} from './models.ts'
import type {Hand} from './gesture.ts'

// A short lossy delay line between the moving source and the canal end.
// Reversing the reflection sign gives the resonance of a partially closed
// tube. The length and absorption vary continuously with insertion.
export class EarCavity {
  private history=new Float32Array(64)
  private i=0
  private tone=0
  private reflected=0
  private distance=7
  private extent=0
  private target=0
  private cutoff=.76
  private memory=0
  private bright=0
  private contour=0
  private origin=0
  private entry=0
  private passA=0
  private passB=0
  private conducted=0
  private sealCut=0
  private rate:number
  constructor(rate:number){this.rate=rate}
  update(h:Hand) {
    const p=h.p
    const bowl=p.zone==='bowl'
    const seal=p.zone==='canal'?.36+.64*p.insertion:bowl?.22:0
    this.target=p.air?0:seal
    this.entry=p.insertion
    this.sealCut=1-Math.exp(-TAU*(870+10200*(1-p.insertion)**2.4)/this.rate)
    this.contour=p.zone==='rim'?.33:0
    this.cutoff=1-Math.exp(-TAU*(9950-8150*seal)/this.rate)
    // Millimetres to an acoustic round trip, speed of sound 343 m/s.
    this.distance=clamp((.025-.010*p.insertion)*2*this.rate/343,2,12)
  }
  sample(x:number) {
    this.extent+=.0023*(this.target-this.extent)
    this.origin+=.0023*(this.entry-this.origin)
    this.bright+=.0016*(this.contour-this.bright)
    this.memory+=.21*(x-this.memory)
    const slot=(this.i-this.distance+64)%64
    const a=slot|0, frac=slot-a
    const echo=this.history[a]+(this.history[(a+1)&63]-this.history[a])*frac
    this.reflected+=.63*(echo-this.reflected)
    const driven=x-this.extent*.68*this.reflected
    this.history[this.i]=driven
    this.i=(this.i+1)&63
    this.tone+=this.cutoff*(driven-this.tone)
    const near=x+(this.tone*1.84-x)*this.extent+(x-this.memory)*this.bright
    // Deeper contact partially occludes the free-air path. Low-frequency
    // vibration reaches the capsule via the yielding wall of the tube.
    this.passA+=this.sealCut*(near-this.passA)
    this.passB+=this.sealCut*(this.passA-this.passB)
    this.conducted+=.0227*(x-this.conducted)
    const seal=this.origin*(1.77-.77*this.origin)
    return near*(1.0-.753*seal)+this.passB*.82*seal+this.conducted*.72*seal
  }
}
