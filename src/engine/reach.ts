import {clamp,type Settings,type Vec3} from './models.ts'
import type {Directive} from './score.ts'
import type {Hand} from './gesture.ts'
import {ids,type Motion} from './catalog.ts'

// Project pointer targets before the mechanical integration. Correcting
// coordinates after the step would inject energy while a finger rests.
export class Reach {
  private a:Vec3=[-53,8,90]
  private b:Vec3=[53,8,90]
  private last=-1
  private prior?:Motion
  private hold=false

  update(left:Hand,right:Hand,c:Settings,motion:Motion,tool:number,da?:Directive,db?:Directive){
    left.air.bound=right.air.bound=null
    const pair=left.p.paired
    const l=da?.spatial?da.fly:left.override?.xyz
    const r=db?.spatial?db.fly:right.override?.xyz
    const direct=da!==undefined
    const touch=!direct&&c.mode==='touch'
    if(!pair||this.last!==tool||this.prior!==motion||(!l&&!r&&!touch)){
      this.hold=false
      this.last=tool
      this.prior=motion
    }
    if(!pair||(!l&&!r&&!this.hold))return
    const a=this.a,b=this.b
    if(!this.hold){
      // Begin with the existing wrist positions so pressing one side does
      // not make the other hand jump to the centre.
      for(let i=0;i<3;i++){
        a[i]=left.p.xyz[i]
        b[i]=right.p.xyz[i]
      }
      this.hold=true
    }
    if(!l&&!r){left.air.bound=a;right.air.bound=b;return}
    const lx=l?-Math.abs(l[0]):a[0],rx=r?Math.abs(r[0]):b[0]
    const ly=l?l[1]:a[1],ry=r?r[1]:b[1]
    const lz=l?l[2]:a[2],rz=r?r[2]:b[2]
    let dx=rx-lx,dy=ry-ly,dz=rz-lz
    const id=ids[tool]
    switch(motion){
      case 'pinch':case 'twist':
        dx=clamp(dx,motion==='twist'?105:121,motion==='twist'?115:127)
        dy=clamp(dy,-22,22);dz=clamp(dz,-13,13)
        break
      case 'pierce':
        dx=clamp(dx,101,132);dy=clamp(dy,-3,12);dz=clamp(dz,-8,8)
        break
      case 'riffle':case 'rake':
        dx=clamp(dx,61,68);dy=clamp(dy,-15,23);dz=8
        break
      case 'rub':
        dx=clamp(dx,6,16);dy=clamp(dy,-32,32);dz=25
        break
      case 'scrape':
        if(id==='cone'){
          dx=clamp(dx,23,27);dy=clamp(dy,-15,15);dz=6
        }else{
          dx=clamp(dx,82,130);dy=clamp(dy,8,21);dz=9
        }
        break
      case 'stir':
        dx=clamp(dx,74,110);dy=clamp(dy,26,44);dz=clamp(dz,-15,15)
        break
      case 'pour':
        dx=clamp(dx,60,74);dy=clamp(dy,51,65);dz=clamp(dz,-8,8)
        break
      default:
        dy=clamp(dy,-22,25);dz=clamp(dz,-14,15)
        dx=clamp(dx,73,id==='tube'?210:182)
    }
    const margin=motion==='rub'?60:id==='cone'?60:Math.min(90,151-dx*.5)
    const cx=clamp((rx+lx)*.5,-margin,margin)
    const cy=clamp((ry+ly)*.5,-19+Math.abs(dy)*.5,69-Math.abs(dy)*.5)
    const cz=clamp((rz+lz)*.5,74+Math.abs(dz)*.5,108-Math.abs(dz)*.5)
    a[0]=cx-dx*.5;b[0]=cx+dx*.5
    a[1]=cy-dy*.5;b[1]=cy+dy*.5
    a[2]=cz-dz*.5;b[2]=cz+dz*.5
    left.air.bound=a;right.air.bound=b
  }
}
