import {clamp} from './models.ts'
import type {Hand} from './gesture.ts'
import {ids} from './catalog.ts'

export const GRAINS=52
export interface CandyState {angle:number,grains:number[],wet:number}

// In the receiving hand's reference frame: dormant, free-fall and wet.
// Time of fracture is determined by the remaining thickness of a grain.
export class Candy {
  private mode=new Uint8Array(GRAINS)
  private velocity=new Float64Array(GRAINS)
  private dx=new Float64Array(GRAINS)
  private dz=new Float64Array(GRAINS)
  private remaining=new Float64Array(GRAINS)
  private next=0
  private seed:number
  private state:CandyState={angle:.74,grains:Array(GRAINS*4).fill(0),wet:0}
  constructor(seed:number){this.seed=seed|1}
  private random(){
    let x=this.seed;x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return (x>>>0)/4294967296
  }
  update(a:Hand,b:Hand,dt:number){
    const p=a.p,q=b.p
    if(!p.paired||ids[p.tool]!=='candy'||p.technique!=='pour'){
      if(p.candy){
        this.mode.fill(0);this.state.grains.fill(0);this.state.wet=0
        p.candy=q.candy=undefined
      }
      return
    }
    const state=this.state,g=state.grains
    p.candy=state
    const angle=state.angle=.68+p.stroke*1.84
    const flux=clamp(-1.47*Math.cos(angle))*clamp(1-p.swap)
    p.flow=q.flow=flux
    if(this.random()<flux*dt*40){
      const i=this.next,j=i*4
      this.next=(i+1)%GRAINS
      this.mode[i]=1
      this.velocity[i]=-15*this.random()
      this.dx[i]=-46-105*this.random()
      this.dz[i]=(this.random()-.5)*176
      this.remaining[i]=.09+2.05*this.random()**1.52
      g[j]=q.xyz[0]-p.xyz[0]-32*Math.sin(angle)
      g[j+1]=q.xyz[1]-p.xyz[1]+32*Math.cos(angle)
      g[j+2]=q.xyz[2]-p.xyz[2]+(this.random()-.5)*10
      g[j+3]=.82+1.36*this.random()
    }
    p.hit=q.hit=0
    let wet=0
    for(let i=0;i<GRAINS;i++){
      if(!this.mode[i])continue
      const j=i*4
      if(this.mode[i]===1){
        this.velocity[i]-=9810*dt
        g[j]+=this.dx[i]*dt
        g[j+1]+=this.velocity[i]*dt
        g[j+2]+=this.dz[i]*dt
        if(g[j+1]<7.8){
          const r=(g[j]-23.45)**2+g[j+2]**2
          if(r<24**2){
            this.mode[i]=2
            g[j+1]=7.8+.52*g[j+3]
            p.hit=.05+.07*this.random()
          } else if(g[j+1]<-109)this.mode[i]=0
        }
      }else{
        wet++
        this.remaining[i]-=dt
        if(this.remaining[i]<=0){
          this.mode[i]=0
          q.hit=clamp(g[j+3]*(.061+.52*this.random()**3))
        }else if(this.remaining[i]<.24)g[j+3]*=.9982
      }
      if(!this.mode[i])g[j+3]=0
    }
    state.wet=clamp(wet/19)
    a.source[0]=p.xyz[0]+23.45
    a.source[1]=p.xyz[1]+8
    b.source[0]=a.source[0]+4
    b.source[1]=a.source[1]
  }
}
