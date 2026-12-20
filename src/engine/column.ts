import type {Pose} from './models.ts'
import {TAU} from './models.ts'

// A pinched off air pocket oscillates in the neck, then accelerates as
// it contracts. Phase and sample rate are independent of animation FPS.
export class Column {
  private rate:number
  private seed:number
  private next=0
  private previous=-1
  private angle=new Float64Array(18)
  private omega=new Float64Array(18)
  private gain=new Float64Array(18)
  private drag=new Float64Array(18)
  private rise=new Float64Array(18)
  private t=new Float64Array(18)
  private delay=new Int32Array(18)
  private age=new Float64Array(18)
  private air=0
  private flow=0
  private surge=0
  private water=0
  private drift=0
  private spray=0
  private moving=0
  private flux=0
  private narrow=false
  constructor(rate:number,seed:number){this.rate=rate;this.seed=seed|1}
  reset(){
    this.gain.fill(0)
    this.previous=-1
    this.flux=this.air=this.flow=this.surge=this.water=this.drift=this.spray=this.moving=0
  }
  private random(){
    let x=this.seed
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return (x>>>0)/4294967296
  }
  control(p:Pose,narrow:boolean){
    this.narrow=narrow
    this.flux=p.flow
    this.moving=p.energy*(.21+.51*Math.abs(p.slosh)+.35*p.flow)
    const count=Math.floor(p.beads)
    const released=count>this.previous&&this.previous>=0
    this.previous=count
    if(!released||p.flow<.008)return
    const r=this.random()
    const area=narrow?.77+.34*r+.14*p.slosh:.98+.37*r-.28*p.flow
    const f=(narrow?523:133)/area
    const strength=(narrow?.137:.232)*(.48+.82*this.random())*Math.sqrt(p.flow)
    this.pocket(f,strength,(narrow?.065:.235)*(.81+.63*r),(narrow?.06:.39)+.53*this.random(),0)
    // A main bubble leaves smaller satellites behind. Their shorter
    // lifetimes and different radii break the pitch of a uniform train.
    const drops=1+Math.floor(this.random()*3.8)
    for(let i=0;i<drops;i++){
      const k=this.random()
      const delay=1.1+39*k*k
      const pitch=f*(1.18+1.53*this.random())*(narrow?1:1.48)
      this.pocket(pitch,strength*(.17+.42*this.random())*(1-.39*k),(.018+.031*this.random())*(narrow?1:1.68),.09+.45*this.random(),delay)
    }
    this.spray+=strength*.35
  }
  private pocket(f:number,level:number,t60:number,rise:number,delay:number){
    const ix=this.next++%18
    this.angle[ix]=0
    this.omega[ix]=TAU*f/this.rate
    this.gain[ix]=level
    this.rise[ix]=rise
    this.drag[ix]=Math.exp(-6.908/(t60*this.rate))
    this.t[ix]=1
    this.delay[ix]=Math.round(delay*this.rate*.001)
    this.age[ix]=Math.exp(-8.3/(t60*this.rate))
  }
  sample(){
    const r=this.random()*2-1
    this.air+=.066*(r-this.air)
    this.water+=.029*(this.air-this.water)
    this.drift+=.005*(this.water-this.drift)
    this.flow+=.0018*(this.flux-this.flow)
    this.surge+=.00096*(this.moving-this.surge)
    this.spray*=.9983
    const hiss=(this.air-this.water)*.061+(this.water-this.drift)*.088
    let x=hiss*(.38*this.flow+this.spray*2.3)+this.surge*(.098*this.water+.108*this.drift)+this.spray*.13*(this.air-this.water)
    for(let j=0;j<18;j++){
      if(this.delay[j]>0){this.delay[j]--;continue}
      const g=this.gain[j]
      if(g<.000008)continue
      const age=1-this.t[j]
      const a=this.angle[j]+=this.omega[j]*(1+this.rise[j]*age)
      const y=Math.sin(a)
      const bubble=y+(this.narrow?.19:.28)*Math.sin(2.015*a)+.069*Math.sin(3.24*a)
      x+=bubble*g*age+(this.air-this.water)*g*.088
      this.gain[j]*=this.drag[j]
      this.t[j]*=this.age[j]
    }
    return x
  }
}
