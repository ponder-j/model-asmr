import { clamp, materials, mix, smooth, TAU } from './models.ts'

import {cadence, ids, TAIL, isAir, type Motion, type Zone} from './catalog.ts'
export const props = ids
export type Prop = typeof props[number]
export type Point = [number,number,number,number] // time, outward, up, signed load
export type Track = {
  tool: Prop
  motion?: Motion
  zone?:Zone
  depth?:number
  distance?:number
  path3d?: [number,number,number,number,number][]
  path?: Point[]
  cycles?: number
  timing?:number[]
  pressure?: number
  x?: number
  y?: number
  dx?: number
  dy?: number
  angle?: number
  phase?: number
  curve?: 'smooth'|'linear'
}
export type SceneMix={wet?:number,spread?:number,gainDb?:number,ramp?:number}
export type Turn={take:'away'|'home',progress:number}
export type Cue = { seconds:number, label?:string, turn?:Turn['take'],ease?:number,mix?:SceneMix, left?:Track, right?:Track, tail?:Track & {side:"left"|"right"} }
export type Score = { title?:string, fadeOut?:number, end?:'pause'|'rest'|'auto', steps:Cue[] }
export interface Directive { entry?:number,active:boolean,technique:Motion,zone:Zone,depth:number,power:number,phase:number,distance:number,spatial:boolean,fly:number[],tool:number, u:number, v:number, gap:number, lean:number, swap:number }
export type Playhead = { title:string, label:string, elapsed:number, index:number, count:number, remaining:number, waiting:boolean }

export function resting(tool=0):Directive {
  return {active:false,technique:materials[tool].action,zone:'roam',depth:0,power:0,phase:0,distance:0,spatial:false,fly:[0,0,0,0],tool,u:3,v:0,gap:10,lean:.56,swap:0}
}

// Cubic Hermite interpolation with monotone segment slopes. Large variations
// in knot spacing cannot cause excursions through the contact plane.
function interpolate(path:number[][], i:number, k:number, f:number, linear:boolean) {
  const b=path[i], c=path[i+1], d=c[k]-b[k]
  if (linear) return b[k]+d*f
  if (d===0) return b[k]
  const a=path[i-1], e=path[i+2], h=c[0]-b[0]
  const m=a ? (b[k]-a[k])*h/(b[0]-a[0]) : 0
  const n=e ? (e[k]-c[k])*h/(e[0]-c[0]) : 0
  const left=d*m<=0 ? 0 : 2*d*m/(d+m)
  const right=d*n<=0 ? 0 : 2*d*n/(d+n)
  return b[k]+d*smooth(f)+f*(1-f)*((1-f)*left-f*right)
}

// Integrate a piecewise linear tempo envelope. Normalising its area
// preserves the requested number of gestures and the two endpoints.
export function progress(t:number,rates?:number[]){
  if(!rates||t<=0||t>=1)return t
  let sum=0,elapsed=0
  const j=t*(rates.length-1)
  for(let i=0;i<rates.length-1;i++){
    const a=rates[i],b=rates[i+1],x=clamp(j-i)
    sum+=(a+b)*.5
    elapsed+=x*(a+.5*(b-a)*x)
  }
  return elapsed/sum
}
function sample(track:Track|undefined,fraction:number,force:number,out:Directive) {
  if (!track) {
    out.active=false;out.spatial=false;out.u=3; out.v=1; out.gap=13; out.lean=.55
    return
  }
  const tool=props.indexOf(track.tool)
  const m=materials[tool]
  out.tool=tool
  out.active=true
  out.technique=track.motion??(track.zone&&isAir(m.action)&&m.options.includes('circle')?'circle':m.action)
  out.zone=track.zone??'roam'
  out.depth=track.depth??.48
  out.distance=track.distance??0
  out.power=track.pressure??.79
  out.spatial=!!track.path3d
  const total=progress(fraction,track.timing)*(track.cycles??1)+(track.phase??0)
  const t=total>=1 && Math.abs(total-Math.round(total))<1e-8 ? 1 : total%1
  out.phase=total
  if(track.path3d){
    const path=track.path3d
    let i=0
    while(i<path.length-2 && path[i+1][0]<t)i++
    const f=clamp((t-path[i][0])/(path[i+1][0]-path[i][0]))
    for(let k=0;k<4;k++)out.fly[k]=interpolate(path,i,k+1,f,track.curve==='linear')
    out.u=out.v=0;out.gap=12
    return
  }
  const a=TAU*t
  let x=track.x??.06, y=track.y??0, load=1
  const dx=track.dx??.43, dy=track.dy??.70
  if (track.path) {
    const path=track.path
    let i=0
    while(i<path.length-2 && path[i+1][0]<t) i++
    const f=clamp((t-path[i][0])/(path[i+1][0]-path[i][0]))
    x=interpolate(path,i,1,f,track.curve==='linear')
    y=interpolate(path,i,2,f,track.curve==='linear')
    load=interpolate(path,i,3,f,track.curve==='linear')
  } else {
    switch(out.technique) {
      case 'sweep':
        x+=dx*Math.sin(a)*.48
        y+=dy*Math.cos(a)
        load=.74+.23*Math.sin(a*2-.6)
        break
      case 'circle':
        x+=dx*Math.sin(a)
        y+=dy*Math.cos(a)
        load=.82+.14*Math.sin(a)
        break
      case 'press':
        x+=dx*Math.sin(a)*.28
        y+=dy*Math.cos(a)*.40
        load=.48-.52*Math.cos(a)
        break
      case 'tap':
        load=-.84+1.84*smooth(1-Math.abs(t-.5)/.21)
        x+=dx*.18*Math.sin(a)
        break
      case 'hold':
        break
    }
  }
  out.u=clamp(x,-1,1)*17
  out.v=clamp(y,-1,1)*26
  if(isAir(out.technique) && track.path)out.power*=clamp(load)
  out.gap=load < 0 ? -load*18 : -load*(track.pressure??.79)*m.press*(.38+1.17*force)
  out.lean=track.angle===undefined ? .53+.115*y-.03*x : track.angle*Math.PI/180
}

const MAX_CUES=1024
export class ScorePlayer {
  active=false
  done=false
  index=0
  elapsed=0
  remaining=0
  fadeOut=0
  mix?:SceneMix
  turn:Turn|null=null
  tail=resting(TAIL)
  tailSide=0
  visible:[boolean,boolean]=[true,true]
  private queue:Cue[]=[]
  private titles:string[]=[]
  private old:[Directive,Directive]=[resting(),resting()]
  hands:[Directive,Directive]=[resting(),resting()]
  end:NonNullable<Score['end']>='pause'

  get state():Playhead|null {
    if (!this.active && !this.done) return null
    const i=Math.min(this.index,this.queue.length-1)
    return {title:this.titles[i],label:this.queue[i]?.label??'',elapsed:this.elapsed,index:i,count:this.queue.length,remaining:this.remaining,waiting:this.done}
  }

  load(score:Score,append:boolean, from:[Directive,Directive]) {
    if(!append || !this.active || this.done) {
      this.queue=[]
      this.titles=[]
      this.index=0
      this.remaining=0
      this.elapsed=0
      this.active=true
      this.done=false
      this.turn=null
      this.mix=undefined
      for(const i of [0,1]){
        // Keep the previous 3D waypoint independent of the next one.
        Object.assign(this.old[i],from[i],{fly:[...from[i].fly],entry:undefined})
        Object.assign(this.hands[i],from[i],{fly:[...from[i].fly],entry:undefined})
      }
      this.tailSide=0
    } else if(this.index>0) {
      this.queue.splice(0,this.index)
      this.titles.splice(0,this.index)
      this.index=0
    }
    if(this.queue.length+score.steps.length>MAX_CUES) throw new Error('动作队列已满')
    for (const cue of score.steps) {
      this.queue.push(cue)
      this.titles.push(score.title??'大肥鱼即兴')
      this.remaining+=cue.seconds
    }
    this.end=score.end??'pause'
    this.fadeOut=Math.min(score.fadeOut??0,this.remaining)
  }

  clear() {
    this.active=false
    this.mix=undefined
    this.turn=null
    this.done=false
    this.queue.length=this.titles.length=0
    this.remaining=this.elapsed=this.index=0
  }

  tick(dt:number,force:number) {
    if (!this.active || this.done) return
    const step=this.queue[this.index]
    this.mix=step.mix
    const fraction=clamp(this.elapsed/step.seconds)
    if(step.turn){
      this.turn??={take:step.turn,progress:0}
      this.turn.take=step.turn
      this.turn.progress=fraction
    }else this.turn=null
    for(let i=0;i<2;i++) {
      // A turned performer rests both hands on her lap. Accept older
      // scores with a simultaneous prop, but park it without excitation.
      // The tail, its microphone side and its trajectory stay independent.
      const requested=i===0 ? step.left : step.right
      const track=step.tail?undefined:requested
      const pose=this.hands[i], prev=this.old[i]
      if(step.tail&&requested){
        pose.tool=props.indexOf(requested.tool)
        pose.technique=requested.motion??materials[pose.tool].action
        pose.power=pose.phase=pose.distance=pose.depth=0
        pose.zone='roam'
      }
      this.visible[i]=!!track
      pose.swap=0
      sample(track,fraction,force,pose)
      // A resting track has no outgoing actor or prop. Replaying its
      // former tool for half a swap would break a continuous ear change.
      const willChange=!!track&&prev.active&&(pose.tool!==prev.tool||pose.technique!==prev.technique&&
        (isAir(pose.technique)||isAir(prev.technique)))
      const ramp=Math.min(step.seconds*.26,step.ease??(willChange?.36:.115))
      const b=smooth(this.elapsed/ramp)
      // Longer entrances also blend the post-mapping targets of the
      // hand, so an ear-zone or liquid-orbit change does not kick it.
      pose.entry=step.ease?b:undefined
      if(track&&!track.cycles&&!track.path3d&&(isAir(pose.technique)||materials[pose.tool].player==='mouth')){
        pose.phase=this.elapsed*cadence(materials[pose.tool].id,pose.technique)+(track.phase??0)
      }
      if (b<1) {
        if (willChange && b<.5) {
          pose.tool=prev.tool
          pose.technique=prev.technique
          pose.zone=prev.zone
          pose.depth=prev.depth
          pose.active=prev.active
          if(step.ease){
            pose.phase=prev.phase
            pose.distance=prev.distance
            pose.power=prev.power
            pose.spatial=prev.spatial
            if(prev.spatial)for(let k=0;k<4;k++)pose.fly[k]=prev.fly[k]
          }
        }
        pose.u=mix(prev.u,pose.u,b)
        pose.v=mix(prev.v,pose.v,b)
        pose.gap=mix(prev.gap,pose.gap,b)
        pose.lean=mix(prev.lean,pose.lean,b)
        if (willChange) pose.swap=1-Math.abs(2*b-1)
        else if(track&&!prev.active)pose.swap=1-b
      }
      if(step.tail&&requested)pose.swap=1
      if(step.ease&&track&&materials[pose.tool].player!=='mouth'){
        const after=this.queue[this.index+1]
        if(after&&(after.tail||!(i?after.right:after.left))){
          pose.swap=Math.max(pose.swap,1-smooth((step.seconds-this.elapsed)/Math.min(.45,ramp)))
        }
      }
      // Lift only at the end of a finite queue, not at every cue boundary.
      if(this.index===this.queue.length-1) {
        const off=smooth(1-this.remaining/Math.min(.18,step.seconds*.14))
        pose.gap=mix(pose.gap,11,off)
      }
    }
    this.tailSide=step.tail?(step.tail.side==='left'?-1:1):0
    if(step.tail) {
      sample(step.tail,fraction,force,this.tail)
      const ramp=Math.min(step.ease??.38,step.seconds*.18)
      this.tail.entry=step.ease?smooth(this.elapsed/ramp):undefined
      const ahead=this.queue[this.index+1]?.tail
      const after=this.index>0?this.queue[this.index-1].tail:undefined
      const entering=after?.side===step.tail.side ? 0 : 1-smooth(this.elapsed/ramp)
      const leaving=ahead?.side===step.tail.side ? 0 : 1-smooth((step.seconds-this.elapsed)/ramp)
      this.tail.swap=Math.max(entering,leaving)
    }
    this.elapsed+=dt
    this.remaining=Math.max(0,this.remaining-dt)
    if (this.elapsed+1e-9>=step.seconds) {
      this.elapsed=Math.max(0,this.elapsed-step.seconds)
      this.index++
      if (this.index>=this.queue.length) {
        this.done=true
        this.remaining=0
        this.elapsed=step.seconds
        if(this.end==='rest'){
          this.hands[0].active=this.hands[1].active=false
          this.visible[0]=this.visible[1]=false
          this.tailSide=0
        }
      } else {
        for(let j=0;j<2;j++){
          const past=this.old[j],now=this.hands[j]
          const reusable=past.fly
          Object.assign(past,now)
          past.fly=reusable
          for(let k=0;k<4;k++)past.fly[k]=now.fly[k]
        }
      }
    }
  }
}
