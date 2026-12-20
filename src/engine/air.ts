import {cadence,type Motion} from './catalog.ts'
import {clamp,materials,smooth,TAU} from './models.ts'
import type {Pose,Gesture,Settings,Side,Vec3} from './models.ts'
import type {Directive} from './score.ts'

// A free body may radiate without touching silicone. The gesture moves the
// grip, an internal mass lags behind it, and the relative velocity and the
// compliant wall's strain rate excite sound. Distance is in mm.
export class AirMotion {
  bound:Vec3|null=null
  private tool=-1
  private last:Motion='hold'
  private target=[0,0,0]
  private entry=1
  private origin=[0,0,0,0,0]
  private priorTilt=0
  private vel=[0,0,0]
  private rel=[0,0,0]
  private freeVel=[0,0,0]
  private squeeze=0
  private touchPhase=0
  private hold=[0,0,0]
  private seeded=false
  private age=0
  private flux=0
  private amount=.5
  private yaw=.5
  onset=0
  drive=0
  strain=0

  reset() {this.tool=-1;this.seeded=false;this.bound=null}

  step(p:Pose,s:Side,t:number,dt:number,c:Settings,gesture:Gesture|null,dir?:Directive) {
    const style=p.technique, m=materials[p.tool]
    const right=s===1
    const drift=t*.69+s*1.38
    const coupled=p.paired
    const styleTime=(style==='squeeze'||style==='crush')?t*(m.tempo??1):t
    const cycle=dir?.phase??(styleTime*cadence(m.id,style)+.12*Math.sin(t*1.63+(coupled?0:s))+.041*Math.cos(2.83*t)+(right&&!coupled?.39:0))
    const a=TAU*cycle
    const travel=Math.sin(drift*.92)
    const isFixed=c.focus==='left'||c.focus==='right'
    const chosen=c.focus==='left'?!right:right
    const accent=.5+.5*Math.cos(.95*t+.29*Math.sin(t*1.42))
    const weight=dir ? (dir.active?1:0) : coupled?1:isFixed ? (chosen?1:0)
      : c.focus==='alternate'?smooth(((right?1-accent:accent)-.38)/.26)
      : .46+.54*(right?1-accent:accent)
    const amt=clamp((dir?.power??.81)*(.39+1.07*c.force),0,1.3)
    const sw=weight*amt
    const wobble=.41+.59*smooth((Math.sin(t*1.41+s)+.74)/1.23)
    const roll=Math.sin(a), sway=Math.cos(a)
    let x=140+23*travel, y=17*Math.sin(drift*1.64), z=26+35*Math.cos(drift*.78)
    let grip=.2, tilt=.06*Math.sin(t)
    if(coupled) {
      // Both fingers are solved in one physical workspace. One limb
      // supports the prop while the other traverses its surface.
      const phase=cycle-Math.floor(cycle)
      const q=phase<.12?0:phase<.59?smooth((phase-.12)/.47):
        phase<.69?1:1-smooth((phase-.69)/.31)
      const reach=clamp(sw,0,1.16)
      const focus=c.focus==='left'?-1:c.focus==='right'?1:
        (c.focus==='alternate'?1:.54)*Math.sin(.65*t+.31*Math.cos(.88*t))
      const cx=(m.id==='straw'||m.id==='pin'?83:52)*focus
      const cy=10+5*Math.sin(t*.81)
      x=43;y=cy;z=90+7*Math.cos(t*.72)
      grip=.36+.43*q*reach
      switch(style){
        case 'pour':{
          x=right?32+6*sway:37
          y+=right?36+5*roll:-24
          z+=right?4*sway:0
          grip=right?clamp(.21+.74*q*reach):.35
          tilt=right?.62*q*reach-.15:0
          break
        }
        case 'peel':case 'extend':{
          const span=style==='peel'?48:m.id==='goo'?52:67
          x=37+(right?1.16:.84)*span*q*reach
          y+=s*(5+4*q)
          tilt=.089*roll
          break
        }
        case 'stir':{
          x=right?51+18*roll*reach:41+1.5*sway
          y+=right?19+10*sway*reach:-14+1.65*roll
          z+=right?14*sway*reach:0
          grip=right?.51+.14*sway:.42
          break
        }
        case 'pinch':case 'twist':{
          const twist=style==='twist'
          const pinch=twist?.5+.475*roll:smooth((q-.17)*1.44)
          x=(twist?57:63)-3.6*pinch*reach
          y+=s*(twist?10*reach*roll:6.5*sway)
          z+=s*(twist?7*sway:3)
          grip=clamp(.14+pinch*reach*.91)
          tilt=s*.27*roll*reach
          break
        }
        case 'pierce':{
          x=right?81-29*q*reach:49
          y+=right?6+5*roll:0
          grip=right?.23+.56*q*reach:.41
          break
        }
        case 'riffle':case 'rake':{
          x=right?35-8*q:33
          const travel=style==='rake'?roll:q*2-1
          y+=right?19*travel*reach:-4.5
          z+=right?8:0
          grip=right?.41+.32*reach*travel:.55
          break
        }
        case 'scrape':{
          if(m.id==='cone'){
            const run=smooth((Math.cos(t*2.29)+.76)*3.4)
            x=right?11+1.6*sway:14
            y+=right?14*reach*Math.sin(2*a)*run:1
            z+=right?6:0
          }else{
            x=right?51+24*roll*reach:55
            y+=right?15-7*sway:1
            z+=right?9:0
          }
          grip=right?.19+.61*reach*(.5+.5*sway):.46
          break
        }
        case 'rub':{
          const run=smooth((Math.sin(t*2.97+.51*Math.sin(t*2))+.88)*2.7)
          x=3+7*(1-run)
          y+=s*17.5*reach*roll*run
          z+=s*12.5
          grip=run*clamp(.7+.16*roll+.12*sway)
        }
      }
      x+=s*cx
    } else switch(style){
      case 'shake': {
        // Alternating packets of lateral and vertical shakes around both
        // capsules, sometimes above them. The bag stays clear of the ear.
        const axis=.92*Math.sin(drift*.69)+.78
        const size=(m.id==='tofu'?19:12)*wobble*sw
        x=149+15*Math.sin(drift*.76)+.78*size*Math.cos(axis)*roll
        y=20+33*Math.cos(drift)+size*Math.sin(axis)*roll
        z=8+74*Math.sin(drift*.96)+size*.63*sway
        grip=.2+.24*sw*clamp(.5+.5*Math.sin(.53*a))
        tilt=.32*sw*roll+.19*Math.sin(drift)
        break
      }
      case 'stir':{
        x=right?32+12*roll*sw:45+4*sway
        y=right?4+8*sway:-36+2*roll
        z=right?97+17*sway*sw:92
        grip=.43+.36*sw*roll
        break
      }
      case 'swirl': {
        x=139+18*sw*Math.cos(a)+9*Math.sin(drift)
        y=8+17*sw*Math.sin(a)+20*Math.cos(drift*.61)
        z=57+31*Math.sin(drift)+23*sw*Math.cos(a)
        grip=.49+.21*roll*sw
        tilt=(m.id==='sakura'?.52: .4)*sw*roll
        break
      }
      case 'squeeze': case 'crush': case 'pierce': {
        const pulse=style==='pierce'?smooth((roll+.35)*.91):.5+.5*roll
        grip=clamp((.08+.89*pulse)*sw)
        if(m.id==='sand'){
          x=147+9*travel-5*grip;y=14+21*Math.cos(drift)-7.3*grip;z=20+25*Math.sin(drift)
          tilt=.38*sway
        }else if(m.id==='sachet'){
          grip*=.74+.26*Math.cos(a*2.7)
          x=145+6*travel;y=12+10*sway;z=16+18*travel
          tilt=-.056+.19*roll
        }else if(m.id==='heart'){
          grip=sw*smooth(.43+.58*roll)
          y=5+8*sway-7*grip
          x=149+9*travel;z+=25
          tilt=.15*sway
        }else if(m.id==='red'){
          grip=clamp(.63*sw*(1+.47*roll+.19*Math.sin(2*a)))
          y=11+8*roll;z+=20
          tilt=.31*Math.sin(.72*a)
        }else if(m.id==='goo'){
          grip=clamp(sw*(.08+.84*smooth(.47+.61*roll)))
          x=148+9*travel;z+=17;y+=18*grip
          tilt=.27*roll
        }else{
          x+=8*grip;y+=8*grip+7*roll;z+=18
          tilt=.15*sway
        }
        break
      }
      case 'peel': case 'extend': {
        const phase=cycle-Math.floor(cycle)
        const q=phase<.71?smooth(phase/.71):smooth((1-phase)/.29)
        const spread=sw*(style==='peel'?58:72)
        x=41+spread*q
        y=-32+6*Math.cos(drift)+s*(9*q+1)
        z=95+6*Math.sin(t*1.3)
        grip=.31+.52*q
        tilt=.09*sway
        break
      }
      case 'rub':
        x=19;y=-15+s*19*sw*roll;z=89+s*11
        tilt=.38+.06*Math.cos(drift);grip=.52+.11*sway
        break
      case 'twist': case 'pinch':
        x=152+8*Math.sin(drift)
        y=13+18*Math.sin(drift*.77)
        z=22+21*Math.cos(drift)
        grip=clamp(sw*(.12+.83*smooth(.51+.64*roll)))
        tilt=.21*sway
        break
      case 'riffle': case 'rake': case 'scrape':
        x=142+14*Math.sin(drift)+8*roll
        y=1+15*Math.sin(drift*.63)+5*sway
        z=35+25*Math.sin(drift)
        grip=clamp(.07+sw*(.44+.41*Math.sin(a)))
        tilt=.22*roll
        break
      case 'pour':
        x=143+18*Math.sin(drift);y=29+17*sway;z=61+16*Math.cos(drift)
        grip=sw*(.5+.45*roll);tilt=.85*sw*roll-.15
        break
    }
    if(dir?.spatial){
      x=dir.fly[0];y=dir.fly[1];z=dir.fly[2]
      grip=dir.fly[3]*amt
      tilt=.06*roll
    } else if(dir) {
      x+=dir.u*.81;y+=dir.v;z+=dir.distance
    }
    if((!dir && c.mode==='touch') || !weight) {
      x=coupled?style==='rub'?6:53:151;y=coupled?8:0;z=coupled?90:16;grip=.06;tilt=0
    }
    if(gesture?.xyz) {
      x=Math.abs(gesture.xyz[0]);y=gesture.xyz[1];z=gesture.xyz[2]
      grip=clamp(gesture.strength*amt)
      this.hold[0]=x;this.hold[1]=y;this.hold[2]=z
      this.seeded=true
    } else if(this.seeded && c.mode==='touch' && !dir) {
      x=this.hold[0];y=this.hold[1];z=this.hold[2]
    }
    const entry=dir?.entry??1
    if(entry<this.entry||this.tool!==p.tool||this.last!==style){
      const continuing=this.tool===p.tool&&this.last===style
      this.origin[0]=continuing?p.xyz[0]*s:x
      this.origin[1]=continuing?p.xyz[1]:y
      this.origin[2]=continuing?p.xyz[2]:z
      this.origin[3]=continuing?p.grip:grip
      this.origin[4]=continuing?this.priorTilt:tilt
    }
    this.entry=entry
    if(entry<1){
      x+=(this.origin[0]-x)*(1-entry)
      y+=(this.origin[1]-y)*(1-entry)
      z+=(this.origin[2]-z)*(1-entry)
      grip+=(this.origin[3]-grip)*(1-entry)
      tilt+=(this.origin[4]-tilt)*(1-entry)
    }
    this.priorTilt=tilt
    x=clamp(x,coupled&&!gesture&&!dir?.spatial?-70:19,218);y=clamp(y,-66,100);z=clamp(z,-91,115)
    const trackGrip=!coupled&&(gesture||this.seeded||dir)
    if(trackGrip){
      // Apply the desk limit before collision detection. A low target
      // behind the stand would otherwise be lifted through the microphone.
      y=Math.max(y,-27+.034*Math.max(0,z))
      if(x<96&&y<72)z=Math.max(z,74)
    }
    // Keep rigid material outside the case, allowing internal collisions
    // to be heard even when the grip places the source in front of the mic.
    if(coupled&&!gesture&&!dir?.spatial)z=Math.max(z,74)
    if(!coupled&&!gesture&&(!dir||dir.entry!==undefined)&&!this.seeded){
      // Continuous clearance at the rim. A sudden corrective jump here
      // would generate a fictitious impact in the bag.
      x=Math.max(x,139-32*smooth((z-42)/38)-28*smooth((Math.abs(y)-42)/35))
    }else if(x<140 && Math.abs(y)<64 && z<74) {
      if(x<96)z=74
      else x=140
    }
    if(coupled&&this.bound){
      x=this.bound[0]*s;y=this.bound[1];z=this.bound[2]
    }else if(trackGrip){
      // Leave room for the palm outside the grip and for the cuff below.
      const extra=m.id==='tube'||m.id==='sakura'||m.id==='stream'?6:0
      x=Math.min(x,201-extra-.37*Math.max(0,z))
      y=Math.max(y,-27+.034*Math.max(0,z))
    }
    this.target[0]=x*s;this.target[1]=y;this.target[2]=z
    if(this.tool!==p.tool||this.last!==style){
      this.tool=p.tool;this.last=style
      this.vel.fill(0);this.rel.fill(0);this.freeVel.fill(0)
      p.xyz[0]=s*x;p.xyz[1]=y;p.xyz[2]=z
      this.squeeze=p.grip=grip
      this.touchPhase=this.strain=this.drive=this.age=0
      p.beads=p.flow=this.flux=0
      p.fill=this.amount=.5
      p.turn=this.yaw=m.id==='sakura'?.8:0
      this.seeded=!!gesture
    }
    const liquid=m.texture==='water'||m.texture==='stick'
    const w=liquid?20.3:29.4, drag=liquid?9.7:15.8
    let collision=0,speedSquared=0,fluid=0
    const omega=gesture?69:43
    for(let i=0;i<3;i++){
      const change=dt*(omega*omega*(this.target[i]-p.xyz[i])-1.91*omega*this.vel[i])
      const before=this.vel[i]
      const vel=this.vel[i]=clamp(before+change,-634,634)
      p.xyz[i]+=vel*dt
      speedSquared+=vel*vel
      let rv=this.freeVel[i]-(vel-before)-(drag*this.freeVel[i]+w*w*this.rel[i])*dt
      let offset=this.rel[i]+dt*rv
      const wall=(m.id==='tofu'?6.2:liquid?11.7:6.3)*(1-.48*p.grip)
      if(Math.abs(offset)>wall) {
        collision+=Math.abs(rv)
        offset=Math.sign(offset)*wall
        rv*=-.42
      }
      this.rel[i]=offset
      this.freeVel[i]=rv
      fluid+=rv*rv
    }
    this.squeeze+=(grip-this.squeeze)*(1-Math.exp(-dt*35))
    const rate=(this.squeeze-p.grip)/dt
    this.strain=rate
    p.grip=this.squeeze
    p.speed=Math.sqrt(speedSquared)
    if(!dir && c.mode==='touch'){
      this.touchPhase+=Math.min(7,p.speed*.02)*dt
      p.phase=this.touchPhase
    } else p.phase=a
    p.lagX=-s*this.rel[0]
    p.lagY=this.rel[1]
    p.slosh=clamp((this.rel[0]*s+this.rel[1]*.76+this.rel[2]*.3)/14,-1,1)
    const power=clamp(Math.sqrt(fluid)/267+.21*Math.abs(rate))
    this.onset=clamp(collision/310)
    this.age+=dt
    const aim=clamp(.64*power+.47*this.onset+Math.abs(rate)*.16+p.speed/920)
    const release=liquid?11:22
    this.drive+=(aim-this.drive)*(1-Math.exp(-dt*(aim>this.drive?95:release)))
    p.energy=this.drive*smooth(this.age/.06)*(1-p.swap)
    // Let the vessel trail the fingertips. Integrate transferred volume
    // through the neck. The same meniscus and parcel counter drive the
    // visible drops and the detached bubbles in the sound model.
    if(m.id==='sakura'||m.id==='stream'){
      const narrow=m.id==='stream'
      const target=narrow?Math.PI*(.5+.5*Math.tanh(4.9*(tilt+.13)+p.slosh*1.4)):
        clamp(.91+tilt*1.97+p.slosh*.48,.14,1.93)
      const prev=this.yaw
      this.yaw+=(target-this.yaw)*(1-Math.exp(-dt*16))
      p.turn=this.yaw
      const rotation=(this.yaw-prev)/dt
      const head=Math.cos(this.yaw)
      const available=head>0?this.amount:1-this.amount
      const pouring=narrow?clamp(Math.abs(head)*1.14-.07)*clamp(available*4):
        clamp((this.yaw-1.07)*4.3)*clamp(.72+rotation*.15)+.4*this.onset
      this.flux+=(pouring*clamp(p.energy*5.8)-this.flux)*(1-Math.exp(-dt*19))
      p.flow=clamp(this.flux)
      if(narrow){
        this.amount=clamp(this.amount-Math.sign(head)*dt*.94*p.flow)
        p.fill=this.amount
      } else p.fill=.70+.06*p.slosh
      const flowSpeed=narrow?11.6:10.6
      const spacing=1+.18*Math.sin(p.beads*3.7)+.24*p.slosh+.17*Math.sin(p.beads*1.93+.83*s)+.16*Math.cos(t*2.36+s)
      p.beads+=dt*p.flow*flowSpeed*spacing
    }
    p.lean=.53+tilt
    p.bend=5*p.slosh
    p.flex=grip*5.8
    p.force=p.hit=p.insertion=0
    p.u=p.v=0
    p.w=85
  }
}
