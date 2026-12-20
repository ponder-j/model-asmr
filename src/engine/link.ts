import type {Hand} from './gesture.ts'
import {clamp} from './models.ts'
import {ids,sharedGrip,type Motion} from './catalog.ts'

// Derive the *relative* movement of the contact, independent of translation
// of both hands in front of the microphone. The two voices radiate from
// the two sides of that contact patch instead of the centres of the fists.
export class Link {
  private last=-1
  private motion?:Motion
  private travel=0
  private velocity=0
  engage(a:Hand,b:Hand,together:boolean,motion:Motion,tool:number){
    const pair=together&&sharedGrip(ids[tool],motion)
    a.p.paired=b.p.paired=pair
  }
  update(left:Hand,right:Hand,dt:number) {
    const a=left.p,b=right.p
    if(!a.paired||!b.paired||!a.air||!b.air||a.tool!==b.tool||a.technique!==b.technique){
      this.last=-1
      a.paired=b.paired=false
      a.stroke=a.slide=b.stroke=b.slide=0
      return
    }
    const x=b.xyz[0]-a.xyz[0],y=b.xyz[1]-a.xyz[1],z=b.xyz[2]-a.xyz[2]
    const cone=ids[a.tool]==='cone'
    let contact=.5,lateral=0,travel=Math.hypot(x,y,z),stroke=0
    switch(a.technique){
      case 'pour':
        stroke=clamp((b.grip-.18)*1.53)
        travel=stroke*32
        contact=.46
        break
      case 'peel':case 'extend':
        contact=a.technique==='peel'?.14:.5
        stroke=clamp((travel-74)/134)
        break
      case 'pinch': case 'twist':
        stroke=clamp((a.grip+b.grip)*.53-.07+(a.technique==='twist'?.005*y:.001*y))
        travel=stroke*(a.technique==='twist'?52:23)
        contact=a.technique==='twist'?.5:.76
        break
      case 'pierce':
        contact=.28
        travel=130-travel
        stroke=clamp((travel-5)/22)
        break
      case 'scrape':
        if(cone){travel=y+18;stroke=clamp(travel/36);break}
        travel=x-82
        stroke=clamp(travel/48)
        lateral=(stroke-.5)*42
        contact=0
        break
      case 'rake':case 'riffle':
        travel=y+15
        stroke=clamp(travel/38)
        contact=.78
        break
      case 'rub':
        travel=y
        stroke=clamp((y+35)/70)
        break
      case 'stir':
        contact=.23
        stroke=clamp((x-74)/36)
    }
    if(this.last!==a.tool||this.motion!==a.technique){
      this.travel=travel
      this.velocity=0
      this.motion=a.technique
      this.last=a.tool
    }
    this.velocity+=clamp((travel-this.travel)/dt-this.velocity,-1400,1400)*.18
    this.travel=travel
    a.slide=b.slide=this.velocity
    a.stroke=b.stroke=stroke
    for(let i=0;i<3;i++){
      const mid=a.xyz[i]+(b.xyz[i]-a.xyz[i])*contact+(i===0&&!cone&&a.technique==='scrape'?33+lateral:0)
      left.source[i]=mid-(i===0?4:0)
      right.source[i]=mid+(i===0?4:0)
    }
  }
}
