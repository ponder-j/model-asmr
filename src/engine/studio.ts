import {SourceMeter} from './trace.ts'
import {Reach} from './reach.ts'
import {Candy} from './candy.ts'
import {Mouth} from './mouth.ts'
import {Bowl} from './bowl.ts'
import {Link} from './link.ts'
import { defaults, materials, Pinna, clamp, smooth } from './models.ts'
import type { Command, Frame, Settings } from './models.ts'
import { Hand } from './gesture.ts'
import { Exciter } from './exciter.ts'
import { DirectionalFilter, Room } from './space.ts'
import { ScorePlayer } from './score.ts'
import { Fin } from './fin.ts'
import { TAIL,isAir } from './catalog.ts'

export const RATE=48000
export const STEP=32
const dt=STEP/RATE

export class Studio {
  config: Settings={...defaults}
  hands: [Hand,Hand]
  private mouth=new Mouth()
  private link=new Link()
  private reach=new Reach()
  private sugar:Candy
  private bowls=[new Bowl(),new Bowl()]
  fin:Fin
  finVoice:Exciter
  finFilter:DirectionalFilter
  voices: [Exciter,Exciter]
  filters: [DirectionalFilter,DirectionalFilter]
  room = new Room()
  score = new ScorePlayer()
  listener=[0,0,0,1]
  time=0
  phrase=0
  running=false
  remaining=0
  private duration=0
  private since=0
  private next=0
  private nextMotion:Settings['technique']='auto'
  private change=0
  private changing=0
  private cursor=0
  private taps=[new SourceMeter(),new SourceMeter(),new SourceMeter()]
  private fade=0
  private volume=0
  private programGain=1
  private activeL=1
  private activeR=1
  private width=defaults.spread
  private wet=defaults.wet
  private targetWet=defaults.wet
  private targetWidth=defaults.spread
  private cueGain=1
  private targetGain=1
  private highL=0
  private highR=0
  private lowL=0
  private lowR=0
  private limiter=1
  private peakL=0
  private peakR=0
  private levelL=0
  private levelR=0
  maxGainReduction=0

  constructor(map:Int16Array, atlas:Int16Array, seed=24683) {
    const pinna=new Pinna(map)
    this.sugar=new Candy(seed^176253)
    this.fin=new Fin(pinna)
    this.finVoice=new Exciter(RATE,seed^0xb45ec4)
    this.finFilter=new DirectionalFilter(atlas)
    this.hands=[new Hand(-1,pinna),new Hand(1,pinna)]
    this.voices=[new Exciter(RATE,seed),new Exciter(RATE,seed^0x6c836b1)]
    this.filters=[new DirectionalFilter(atlas),new DirectionalFilter(atlas)]
    this.prime()
  }

  prime() {
    this.mouth=new Mouth()
    const rest={...this.config,mode:'touch' as const}
    const [a,b]=this.hands
    this.link.engage(a,b,true,rest.technique==='auto'?materials[rest.tool].action:rest.technique,rest.tool)
    for(let j=0;j<390;j++) this.fin.step(0,dt,rest,this.score,this.hands,0)
    const entry=isAir(rest.technique==='auto'?materials[rest.tool].action:rest.technique)?this.config:rest
    for (const hand of this.hands) {
      hand.air.reset()
      for (let i=0;i<390;i++) hand.step(0,entry,dt,0)
    }
    this.link.update(a,b,dt)
    this.sugar.update(a,b,dt)
  }

  select(index:number,method:Settings['technique']='auto') {
    if (index<0 || index>=materials.length || !Number.isInteger(index)) return
    this.since=0
    this.next=index
    this.nextMotion=method
    if (this.running || this.fade>0) this.changing=1
    else {
      this.config.tool=index
      this.config.technique=this.nextMotion
      this.change=this.changing=0
      this.prime()
    }
  }

  send(msg: Command) {
    switch(msg.type) {
      case 'score': {
        const pose=(h:Hand)=>({active:true,technique:h.p.technique,zone:h.p.zone,depth:h.p.insertion,power:0,phase:0,distance:0,spatial:false,fly:[0,0,0,0],tool:h.tool,u:h.p.u,v:h.p.v,gap:h.gap,lean:h.p.lean,swap:0})
        this.score.load(msg.score,msg.append,[pose(this.hands[0]),pose(this.hands[1])])
        this.hands[0].override=this.hands[1].override=null
        this.change=this.changing=0
        this.config.tool=this.next
        this.config.technique=this.nextMotion
        break
      }
      case 'clear':
        this.exitScore()
        break
      case 'settings': {
        const requested=msg.value.tool
        if(msg.value.cycle!==this.config.cycle || msg.value.mode!==this.config.mode) this.since=0
        const technique=msg.value.technique
        this.config={...msg.value,tool:this.config.tool,technique:this.config.technique}
        if(requested!==this.next||this.nextMotion!==technique)this.select(requested,technique)
        break
      }
      case 'run':
        if(msg.value && this.score.done && this.score.end==='pause') this.exitScore()
        this.running=msg.value
        if (!this.running) this.hands[0].override=this.hands[1].override=null
        break
      case 'timer':
        this.duration=this.remaining=Math.max(0,Math.round(msg.seconds*RATE))
        break
      case 'gesture':
        this.hands[msg.index].input(msg.data)
        break
      case 'listener':
        this.listener=msg.rotation
        break
    }
  }

  private exitScore() {
    if(!this.score.active) return
    this.score.clear()
    this.since=this.phrase=0
    if(this.running) this.select(this.next,this.nextMotion)
    else this.prime()
  }

  private snapshot(h:Hand) {
    const p=h.p, v=p.bowl, c=p.candy
    return {...p,xyz:[...p.xyz] as typeof p.xyz,candy:c?{...c,grains:[...c.grains]}:undefined,bowl:v?{positions:[...v.positions],spoon:[...v.spoon],stir:v.stir}:undefined}
  }
  frame(): Frame {
    return {
      trace:{frames:this.cursor,ticks:Math.ceil(this.cursor/STEP),wet:this.wet,spread:this.width,
        sources:[this.taps[0].read(this.hands[0],this.voices[0]),this.taps[1].read(this.hands[1],this.voices[1]),this.taps[2].read(this.fin.tip,this.finVoice)]},
      turn:this.score.active&&this.score.turn?{...this.score.turn}:null,
      lips:this.mouth.snapshot,tail:this.fin.pose,visible:this.score.active ? [...this.score.visible] : [this.config.tool!==TAIL,this.config.tool!==TAIL],
      hands:[this.snapshot(this.hands[0]),this.snapshot(this.hands[1])],score:this.score.state,
      levels:[Math.sqrt(this.levelL),Math.sqrt(this.levelR)],
      time:this.time,left:this.remaining/RATE,tool:this.config.tool,running:this.running,change:this.change
    }
  }

  private motion() {
    const config=this.config
    if(this.score.active && !this.score.done) {
      this.score.tick(dt,config.force)
      if(this.score.done) {
        if(this.score.end==='pause') this.running=false
        if(this.score.end==='auto') this.exitScore()
      }
    }
    const release=this.score.end==='rest'?Math.max(.15,this.score.fadeOut):this.score.fadeOut
    this.programGain=this.score.active && release>0 ? smooth(this.score.remaining/release) : 1
    const mix=this.score.active?this.score.mix:undefined
    const settle=mix?.ramp??(mix?.wet!==undefined||mix?.spread!==undefined||mix?.gainDb!==undefined?1.3:0)
    const blend=settle>0?1-Math.exp(-dt*4.605/settle):1
    this.targetWet+=blend*((mix?.wet??config.wet)-this.targetWet)
    this.targetWidth+=blend*((mix?.spread??config.spread)-this.targetWidth)
    this.targetGain+=blend*((mix?.gainDb?10**(mix.gainDb/20):1)-this.targetGain)
    const on=this.score.active
    this.activeL+=((on&&!this.score.visible[0]?0:1)-this.activeL)*.056
    this.activeR+=((on&&!this.score.visible[1]?0:1)-this.activeR)*.056
    if (!this.score.active && config.cycle>0 && config.mode==='auto' && this.since>=config.cycle && !this.changing) {
      this.select((config.tool+1)%materials.length)
    }
    if (this.changing) {
      this.change=clamp(this.change+this.changing*dt/.205)
      if (this.change>=1) {
        this.changing=-1
        config.tool=this.next
        config.technique=this.nextMotion
        this.phrase=0
      } else if(this.change<=0) this.changing=0
    }
    this.phrase+=dt*config.tempo
    this.since+=dt
    this.fin.step(this.phrase,dt,config,this.score,this.hands,smooth(this.change))
    if(this.fin.active) {
      this.finVoice.control(this.fin.tip,STEP)
      this.taps[2].tick(this.fin.tip)
      if((this.cursor&127)===0)this.finFilter.update(this.fin.tip,this.listener,dt*4)
    }
    const a=this.hands[0],b=this.hands[1]
    const dirA=on?this.score.hands[0]:undefined,dirB=on?this.score.hands[1]:undefined
    const both=!dirA||!!dirB&&dirA.active&&dirB.active&&dirA.tool===dirB.tool&&dirA.technique===dirB.technique
    const act=dirA?.technique??(config.technique==='auto'?materials[config.tool].action:config.technique)
    const tool=dirA?.tool??config.tool
    this.link.engage(a,b,both,act,tool)
    this.reach.update(a,b,config,act,tool,dirA,dirB)
    a.step(this.phrase,config,dt,smooth(this.change),dirA)
    b.step(this.phrase,config,dt,smooth(this.change),dirB)
    this.link.update(a,b,dt)
    this.mouth.step(a,b,config,dt,dirA,dirB)
    this.sugar.update(a,b,dt)
    this.bowls[0].update(a,a.p.paired?b:a,dt)
    if(!a.p.paired)this.bowls[1].update(b,b,dt)
    else if(!a.p.bowl)b.p.bowl=undefined
    for (let i=0;i<2;i++) {
      const hand=this.hands[i]
      this.voices[i].control(hand,STEP)
      this.taps[i].tick(hand)
      if ((this.cursor&127)===0) this.filters[i].update(hand,this.listener,dt*4)
    }
  }

  // One rendering path for live AudioWorklet, browser recording and the
  // offline bounce. Neither gesture clock nor timer relies on display FPS.
  render(left:Float32Array, right:Float32Array) {
    const c=this.config
    const tail=this.finFilter
    const volume=c.muted ? 0 : c.volume**1.18
    const a=this.filters[0],b=this.filters[1],va=this.voices[0],vb=this.voices[1]
    for (let i=0;i<left.length;i++) {
      if (!this.running && this.fade<=0) {
        left.fill(0,i)
        right.fill(0,i)
        this.levelL=this.levelR=0
        if(this.changing) this.select(this.next,this.nextMotion)
        return
      }
      if ((this.cursor & (STEP-1))===0) this.motion()
      this.cursor++
      if(this.running) this.time+=1/RATE
      if(this.running && this.remaining>0 && --this.remaining===0) {
        this.running=false
        this.fade=0
        this.hands[0].override=this.hands[1].override=null
      }
      this.fade=clamp(this.fade+(this.running ? 1/5700 : -1/3800))
      const bedtime=this.remaining>0 ? smooth(this.remaining/Math.min(15*RATE,this.duration*.2)) : 1
      this.volume+=(volume-this.volume)*.0024
      this.width+=(this.targetWidth-this.width)*.001
      this.wet+=(this.targetWet-this.wet)*.001
      this.cueGain+=(this.targetGain-this.cueGain)*.001
      const solo=!this.score.active && c.tool===TAIL
      const pa=solo?0:this.activeL*va.sample()*(1-smooth(this.hands[0].p.swap*1.66))
      const pb=solo?0:this.activeR*vb.sample()*(1-smooth(this.hands[1].p.swap*1.66))
      const pt=this.fin.active?this.finVoice.sample()*(1-smooth(this.fin.tip.p.swap*1.66)):0
      this.taps[0].sample(pa)
      this.taps[1].sample(pb)
      this.taps[2].sample(pt)
      if(!(this.cursor&1023)){
        this.taps[0].seal()
        this.taps[1].seal()
        this.taps[2].seal()
      }
      a.sample(pa)
      b.sample(pb)
      if(this.fin.active)tail.sample(pt)
      const xl=a.left+b.left+(this.fin.active?tail.left:0)
      const xr=a.right+b.right+(this.fin.active?tail.right:0)
      const sum=xl+xr
      const dif=(xl-xr)*this.width
      this.room.sample(.5*(sum+dif),.5*(sum-dif),this.wet)
      // Remove subsonic motion and soften the ultrasonic edge.
      this.lowL+=(this.room.left-this.lowL)*.0058
      this.lowR+=(this.room.right-this.lowR)*.0058
      this.highL+=(this.room.left-this.lowL-this.highL)*.782
      this.highR+=(this.room.right-this.lowR-this.highR)*.782
      const gain=this.volume*smooth(this.fade)*bedtime*this.programGain*1.52*this.cueGain
      const l=gain*this.highL, r=gain*this.highR
      // Linked peak protection preserves interaural level relationships.
      const peak=Math.max(Math.abs(l),Math.abs(r))
      const ceiling=peak<.38 ? 1 : (.38+.30*Math.tanh((peak-.38)/.30))/peak
      this.limiter=Math.min(ceiling,this.limiter+(1-this.limiter)*.00013)
      this.maxGainReduction=Math.max(1-this.limiter,this.maxGainReduction)
      left[i]=l*this.limiter
      right[i]=r*this.limiter
      this.peakL=left[i]*left[i]
      this.peakR=right[i]*right[i]
      this.levelL+=(this.peakL-this.levelL)*(this.peakL>this.levelL?.00084:.00019)
      this.levelR+=(this.peakR-this.levelR)*(this.peakR>this.levelR?.00084:.00019)
    }
  }
}
