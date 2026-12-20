import type {Hand} from './gesture.ts'
import {clamp} from './models.ts'
import {ids} from './catalog.ts'

export const radii=[4.55,4.12,5.2,4.47,4.64,4.9,4.32,4.36,4.97,4.28,4.25,4.93,4.25,4.7,4.6,4.93,4.18,4.6,4.33]
export interface BowlState {positions:number[], spoon:number[],stir:boolean}

// Floating beads constrained to the surface of a shallow wooden bowl.
// All contacts are resolved in the bowl's tangent plane, in mm and s.
// Projected positions and contact impulses are consumed by separate clients.
export class Bowl {
  readonly state:BowlState={positions:new Array(radii.length*3),spoon:[0,0,0],stir:false}
  private vx=new Float64Array(radii.length)
  private vz=new Float64Array(radii.length)
  private bob=new Float64Array(radii.length)
  private first=true
  private x=0
  private z=0
  private speedX=0
  private speedZ=0
  private a!:Hand
  private b!:Hand
  constructor(){this.reset()}
  private reset(){
    for(let i=0;i<radii.length;i++) {
      const theta=i<=6?i*Math.PI/3:(i+.5)*Math.PI/6
      const r=i===0?0:i<=6?10.44:20.55
      const p=this.state.positions
      p[i*3]=Math.sin(theta)*r
      p[i*3+1]=9.45+.32*(radii[i]-4.5)
      p[i*3+2]=Math.cos(theta)*r
      this.bob[i]=this.vx[i]=this.vz[i]=0
    }
    this.first=true
  }
  private strike(i:number,v:number,edge:boolean){
    if(v<11||this.first)return
    const which=this.state.positions[3*i]>0?this.b:this.a
    const mag=clamp((v-10)/118)*(.75+.12*(radii[i]-4))
    if(mag<=which.p.hit)return
    which.p.hit=mag
    which.beadRadius=radii[i]
    which.bowlEdge=edge
  }
  update(a:Hand,b:Hand,dt:number) {
    const A=a.p,B=b.p
    if(ids[A.tool]!=='soup'||!A.air) {
      if(A.bowl){A.bowl=undefined;this.reset()}
      return
    }
    this.a=a;this.b=b
    const pair=A.paired&&B.paired
    A.hit=B.hit=0
    const state=this.state
    state.stir=A.technique==='stir'
    const p=state.positions,h=state.spoon
    // In a duet, infer the stirrer end from the two handles. Whole-bowl
    // acceleration drives inertia even when the stirrer is stationary.
    const sx=pair?(B.xyz[0]-A.xyz[0]-92)*.87:11*Math.sin(A.phase)*A.energy
    const sz=pair?(B.xyz[2]-A.xyz[2])*.95:11*Math.cos(A.phase)*A.energy
    const r=Math.min(1,17/Math.max(.01,Math.hypot(sx,sz)))
    const dx=sx*r-h[0],dz=sz*r-h[2]
    if(this.first){h[0]=sx*r;h[2]=sz*r}else{
      h[0]+=clamp(dx,-dt*197,dt*197)
      h[2]+=clamp(dz,-dt*197,dt*197)
    }
    h[1]=9.8
    const vx=this.first?0:clamp(dx/dt,-197,197)
    const vz=this.first?0:clamp(dz/dt,-197,197)
    const ux=this.first?0:(A.xyz[0]-this.x)/dt
    const uz=this.first?0:(A.xyz[2]-this.z)/dt
    const ax=clamp(this.speedX-ux,-13,13)
    const az=clamp(this.speedZ-uz,-13,13)
    this.speedX=ux;this.speedZ=uz
    this.x=A.xyz[0];this.z=A.xyz[2]
    const n=radii.length
    for(let i=0;i<n;i++){
      const j=i*3
      const radius=radii[i]
      const flow=state.stir?Math.exp(-((p[j]-h[0])**2+(p[j+2]-h[2])**2)/244):0
      this.vx[i]+=.87*ax+dt*(flow*vx*11.2-.63*p[j]-3.4*this.vx[i])
      this.vz[i]+=.87*az+dt*(flow*vz*11.2-.63*p[j+2]-3.4*this.vz[i])
      p[j]+=dt*this.vx[i];p[j+2]+=dt*this.vz[i]
      this.bob[i]+=(9.45+.32*(radius-4.5)-p[j+1])*dt*418-this.bob[i]*dt*14
      p[j+1]+=this.bob[i]*dt
    }
    for(let pass=0;pass<2;pass++){
      for(let i=0;i<n;i++){
        const j=i*3,ri=radii[i]
        for(let k=0;k<i;k++){
          const l=k*3
          const dx=p[j]-p[l],dz=p[j+2]-p[l+2]
          const r2=dx*dx+dz*dz,reach=ri+radii[k]
          if(r2>=reach*reach)continue
          const len=Math.sqrt(r2)||.00001
          const nx=dx/len,nz=dz/len
          const gap=(reach-len)*.5
          p[j]+=gap*nx;p[l]-=gap*nx;p[j+2]+=gap*nz;p[l+2]-=gap*nz
          const v=(this.vx[k]-this.vx[i])*nx+(this.vz[k]-this.vz[i])*nz
          if(v<=0)continue
          const mass=radii[k]**3
          const impulse=v*1.47,vi=impulse*mass/(mass+ri**3),vk=impulse-vi
          this.vx[i]+=vi*nx;this.vz[i]+=vi*nz
          this.vx[k]-=vk*nx;this.vz[k]-=vk*nz
          this.bob[i]=Math.min(26,this.bob[i]+v*.10)
          this.strike(i,v,false)
        }
        if(state.stir){
          const dx=p[j]-h[0],dz=p[j+2]-h[2],dist=Math.sqrt(dx*dx+dz*dz)||.00001
          if(dist<ri+5.1){
            const nx=dx/dist,nz=dz/dist
            p[j]=h[0]+nx*(ri+5.1);p[j+2]=h[2]+nz*(ri+5.1)
            const v=Math.max(0,(vx-this.vx[i])*nx+(vz-this.vz[i])*nz)
            this.vx[i]+=1.38*v*nx;this.vz[i]+=1.38*v*nz
            this.strike(i,v,false)
          }
        }
        const dist=Math.sqrt(p[j]**2+p[j+2]**2)
        if(dist>27.8-ri){
          const nx=p[j]/dist,nz=p[j+2]/dist
          p[j]=nx*(27.8-ri);p[j+2]=nz*(27.8-ri)
          const v=Math.max(0,this.vx[i]*nx+this.vz[i]*nz)
          this.vx[i]-=1.55*v*nx;this.vz[i]-=1.55*v*nz
          this.strike(i,v,true)
        }
      }
    }
    this.first=false
    A.bowl=state
    if(pair)B.bowl=state
  }
}
