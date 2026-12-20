import type {Hand} from './gesture.ts'
import type {Exciter} from './exciter.ts'

// Observations are downstream of the model. Advancing a display, querying
// a frame or exporting a trace must never advance a PRNG or clear a meter.
export interface SourceTrace {
  rms:number
  impact:number
  force:number
  friction:number
  work:number
  normalSpeed:number
  membrane:number
  strain:number
  modeCount:number
}
export interface SignalTrace {
  frames:number
  ticks:number
  wet:number
  spread:number
  sources:[SourceTrace,SourceTrace,SourceTrace]
}

export class SourceMeter {
  private sum=0
  private power=0
  private peak=0
  private impact=0
  private transfer=0
  private force=0
  private lastWork=0
  private work=0

  tick(h:Hand){
    this.peak=Math.max(this.peak,h.p.air?h.air.onset:h.impact)
    this.force=Math.max(this.force,h.p.force)
    this.work=Math.max(this.work,h.friction*h.p.speed)
  }
  sample(x:number){
    this.sum+=x*x
  }
  seal(){
    this.power=this.sum/1024
    this.impact=this.peak
    this.transfer=this.force
    this.lastWork=this.work
    this.sum=this.force=this.peak=this.work=0
  }
  read(h:Hand,ex:Exciter):SourceTrace{
    return {
      rms:Math.sqrt(this.power),impact:this.impact,force:this.transfer,work:this.lastWork,
      friction:h.friction,normalSpeed:h.normalSpeed,strain:h.p.air?h.air.strain:0,
      membrane:ex.bagActive?ex.bag.excitation:0,
      modeCount:ex.modalCount
    }
  }
}
