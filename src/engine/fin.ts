import { TAIL } from './catalog.ts'
import { Hand } from './gesture.ts'
import { clamp, smooth } from './models.ts'
import type {Settings,Side,Pinna} from './models.ts'
import { resting } from './score.ts'
import type { ScorePlayer } from './score.ts'

// The fin is a single additional performer, not two mirrored handheld tools.
// Its two latent bending degrees of freedom carry momentum through contact.
export class Fin {
  tip:Hand
  private goal=resting(TAIL)
  private vel=0
  private turn=0
  private curl=0
  private bendSpeed=0
  private manual:Side=1
  private wave=0
  private approach=0
  active=false

  constructor(pinna:Pinna) {
    this.tip=new Hand(1,pinna)
  }
  get pose() {
    if(!this.active) return null
    return {...this.tip.p,side:this.tip.side,curve:this.curl,sway:this.turn}
  }
  step(t:number,dt:number,config:Settings,score:ScorePlayer,inputs:Hand[],change:number) {
    const direct=score.active
    const was=this.active
    this.active=direct ? !!score.tailSide : config.tool===TAIL
    if(!this.active){this.approach=0;return}
    const tip=this.tip
    const g=this.goal
    let side:Side=tip.side
    let retreat=change
    if(direct) {
      side=score.tailSide as Side
      Object.assign(g,score.tail)
    } else {
      const manual=config.mode==='touch' || inputs[0].override || inputs[1].override
      if(manual) {
        if(inputs[0].override) this.manual=-1
        if(inputs[1].override) this.manual=1
        side=this.manual
        const aim=inputs[side<0?0:1].override
        g.u=aim?.u??1
        g.v=aim?.v??3
        g.gap=aim ? aim.gap-aim.strength*(3+6*config.force) : 10
        g.lean=.54
      } else {
        const period=config.focus==='alternate'?4.45:8.36
        const arc=1.63*t+.27*Math.sin(t*1.13)
        if(config.focus==='left') side=-1
        else if(config.focus==='right') side=1
        else {
          side=(Math.floor((t+1)/period)%2)===0?1:-1
          const x=(t+1)%period
          retreat=Math.max(retreat,smooth(1-Math.min(x,period-x)/.68))
        }
        g.u=4.2+6.45*Math.cos(arc*.57)
        g.v=18*Math.sin(arc)+3.82*Math.cos(arc*1.67)
        g.gap=-(3.25+config.force*6.24)*(.72+.25*Math.cos(2*arc)) + 7.6*smooth((Math.sin(arc)-.81)/.19)
        g.lean=.41+.16*Math.sin(arc)
      }
      // The live camera takes half a second to show the turn. Keep the
      // fin below the microphone until its projection can reach the ear.
      this.approach+=dt
      if(!manual)retreat=Math.max(retreat,1-smooth((this.approach-.42)/.39))
      g.swap=retreat
    }
    if(side!==tip.side||!was) {
      tip.side=side
      tip.tool=-1
      this.vel=this.turn=this.curl=this.bendSpeed=0
      this.wave=g.v
    }
    // Driven, damped torsion at the peduncle and a faster elastic fin.
    this.vel+=dt*(92*(g.v-this.wave)-14*this.vel)
    this.wave+=dt*this.vel
    const demand=clamp((this.wave-g.v)*.68,-12,12)
    this.turn+=(demand-this.turn)*(1-Math.exp(-dt*10))
    const reaction=-tip.p.bend*.99+tip.p.force*9
    this.bendSpeed+=dt*(620*(reaction-this.curl)-28*this.bendSpeed)
    this.curl=clamp(this.curl+dt*this.bendSpeed,-14,14)
    g.v+=this.turn*.4
    g.gap+=this.curl*.083
    tip.step(t,config,dt,0,g)
    this.bendSpeed+=tip.impact*29
  }
}
