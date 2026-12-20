import {clamp,materials} from './models.ts'
import type {Hand} from './gesture.ts'

// Excite the surface from displacement, slip work and the rate at which
// air is displaced. Neither elapsed time nor an oscillator rhythm is an
// energy source. The same speed at different loads has a different sound.
const order=['brush','feather','swab','goose','lash','snow','sponge','heart','wipe','red','spikes','cover','palms','tail','sand','sachet','crinkle']
const spacing=[.074,1.21,.23,.52,.77,.47,.38,.19,.10,.72,3.17,.56,.46,.63,.032,.28,1.2]
const profile=materials.map(m=>order.indexOf(m.id))
export class Surface {
  private seed:number
  private rate:number
  private mode=-1
  private amp=0
  private target=0
  private speed=0
  private step=0
  private stored=0
  private interval=1
  private energy=0
  private grain=0
  private soft=0
  private fibre=0
  private rumble=0
  private rumble2=0
  private wool=0
  private middle=0
  private edge=0
  private high=0
  private drift=0
  private air=0
  private gust=0
  private wet=0
  private load=0
  private prev=0
  private impulse=0
  private pulse=0
  private elastic=0
  private mass=0
  private driving=0
  private release=0
  private pocket=0
  private shut=false
  private wrinkles=0
  private tangle=0
  private pinch=0
  private handheld=false
  private tuft=0
  private crack=0
  private recoil=0
  private swept=0
  private cushion=0
  private wall=0

  constructor(rate:number,seed:number) {this.rate=rate;this.seed=seed|1}
  reset(i:number) {
    this.mode=profile[i]
    this.swept=this.cushion=this.wall=0
    this.amp=this.target=this.speed=this.step=this.stored=this.energy=this.grain=0
    this.soft=this.fibre=this.rumble=this.rumble2=this.wool=this.middle=this.edge=this.high=0
    this.drift=this.air=this.gust=this.wet=this.load=this.prev=this.impulse=this.pulse=0
    this.elastic=this.mass=this.driving=this.release=this.pocket=this.wrinkles=this.tangle=this.pinch=this.tuft=this.crack=this.recoil=0
    this.shut=false
    this.interval=1
  }
  private rand(){
    let x=this.seed
    x^=x<<13;x^=x>>>17;x^=x<<5
    this.seed=x
    return (x>>>0)/4294967296
  }
  control(h:Hand,step:number){
    const mode=this.mode
    // Retire inaudible one-shots at control rate. In long takes a decaying
    // state would otherwise spend minutes in denormal floating point.
    if(Math.abs(this.impulse)<1e-22)this.impulse=0
    if(Math.abs(this.wet)<1e-22)this.wet=0
    if(Math.abs(this.elastic)+Math.abs(this.pulse)<1e-22)this.elastic=this.pulse=0
    if(Math.abs(this.grain)<1e-22)this.grain=0
    if(Math.abs(this.fibre)<1e-22)this.fibre=0
    if(Math.abs(this.soft)<1e-22)this.soft=0
    if(Math.abs(this.crack)<1e-22)this.crack=0
    if(this.tuft<1e-22)this.tuft=0
    if(this.wrinkles<1e-22)this.wrinkles=0
    if(mode<0)return
    const p=h.p,m=materials[p.tool],dt=step/this.rate
    this.handheld=p.air
    const normal=p.air?h.air.strain*26:h.normalSpeed
    const grip=p.air?p.grip:clamp(p.force/(m.k*m.press*.74),0,1.4)
    const dx=p.paired?Math.abs(p.slide):p.speed
    const soft=mode>=6&&mode<=11
    const sliding=p.air?
      mode===12?dx*.32*grip:
      (p.technique==='shake'?57:12)*p.energy+Math.abs(normal)*.36:
      dx*Math.min(1.25,h.friction/Math.max(.001,m.mu*m.k*m.press*.61))
    const crush=(p.air?1:clamp(grip*2.5))*Math.abs(normal)
    const work=clamp((sliding+crush*(soft?.73:.067))/48,0,4)
    const rate=clamp((dx+crush*(soft?2:.23))*grip,0,470)
    this.step=rate/(this.rate*spacing[mode])
    this.speed=clamp((dx+crush*.3)/135)
    this.load=grip
    this.target=Math.sqrt(work)*(.73+.27*clamp(grip))
    const change=grip-this.prev
    this.prev=grip
    this.pinch=clamp(Math.abs(normal)/76)
    const recoil=clamp(-change/(dt*6))
    this.release+=(recoil-this.release)*.084
    this.recoil+=((clamp(Math.abs(change)*68)+.28*this.pinch)-this.recoil)*.067
    this.energy+=(clamp(p.energy+Math.abs(h.air.strain)*.28)-this.energy)*.065
    this.impulse+=h.impact*.18
    // A spiral brush rides on its tips until it rolls onto a whole
    // row of bristles. That row deflects the silicone in larger patches.
    if(mode===4)this.swept=clamp((Math.abs(p.turn)-.10)*4.6)*clamp(grip*2.8)
    if(mode===11){
      // Air escapes while the seal is still incomplete. Once shut the
      // trapped pressure equalises slowly. The release has opposite sign.
      if(!this.shut&&grip>.44){this.shut=true;this.impulse+=.19}
      if(this.shut&&grip<.24){this.shut=false;this.impulse-=.24*this.pocket}
      const old=this.pocket
      this.pocket+=(grip-old)*(this.shut?.066:.24)
      this.driving=clamp((this.pocket-old)*48,-1,1)
      this.target*=this.shut?.16:.43
    }
    if(mode===14||mode===15||mode===16){
      // Avalanches outlast a reversal. A dried flower bag holds fewer,
      // larger and more brittle inclusions than a continuous bed of sand.
      this.mass+=dt*(29*this.energy-this.mass*(mode===14?14:21))
      this.target=clamp(this.mass*.74+.31*this.target,0,1.42)
      this.step+=this.target*(mode===14?.059:mode===15?.014:.002)
    }
  }
  sample(){
    const type=this.mode
    if(type<0)return 0
    const white=this.rand()*2-1
    this.amp+=(this.target-this.amp)*(this.target>this.amp?.0034:.0015)
    this.stored+=this.step
    if(this.stored>this.interval){
      this.stored-=this.interval
      const r=this.rand()
      this.interval=type===4?.86+.29*r:type===10?.65+.74*r:.15+2.6*r*r
      const strength=this.rand()**3
      this.grain+=(.19+strength*1.8)*(this.rand()-.5)*2
      this.wrinkles=Math.min(2,this.wrinkles+strength*.51)
      if(strength>.49){
        const filaments=type===0?.26:type===2?.42:type===3?.78:type===6?.64:.5
        if(this.rand()<filaments){
          this.tuft=Math.min(1.6,this.tuft+.96*strength)
          this.crack+=strength*(this.rand()-.5)
        }
      }
      if(type===10)this.impulse+=(.24+.25*r)*this.load*(this.rand()-.46)
      if(type===16&&r>.65)this.impulse+=.28*(this.rand()-.5)*this.energy
    }
    this.tuft*=.9977
    this.crack*=.884
    this.grain*=type===10?.971:type===4?.934:.81
    this.wrinkles*=type===16?.986:.996
    // Independent broadband fibres, fine asperities, moving air and a
    // spring/mass pressure mode. Frequencies depend on the actual slip.
    this.fibre+=.47*(this.grain-this.fibre)
    this.soft+=.056*(this.fibre-this.soft)
    this.high+=.67*(white-this.high)
    this.edge+=(.27+.15*this.speed)*(this.high-this.edge)
    this.middle+=.154*(this.edge-this.middle)
    this.wool+=.048*(this.middle-this.wool)
    this.rumble+=.014*(this.wool-this.rumble)
    this.rumble2+=.013*(this.rumble-this.rumble2)
    this.drift+=.0015*(this.rand()*2-1-this.drift)
    this.gust+=.0046*(this.rand()*2-1-this.gust)
    this.air+=.081*(white-this.air)
    this.tangle+=.012*(this.rand()*2-1-this.tangle)
    this.wet+=.34*(this.impulse-this.wet)
    this.impulse*=.973
    const k=type===10?.00125:type===16?.0085:.000119
    this.elastic+=k*(this.wet+this.driving*.16-this.pulse)-this.elastic*(type===10?.011:type===16?.14:.0056)
    this.pulse+=this.elastic
    const move=clamp(1+this.drift*8.1+this.gust*2.8,.23,1.9)
    const amp=this.amp*move
    const hiss=this.high-this.middle
    const body=this.middle-.64*this.rumble
    const fuzz=this.edge-this.wool
    const puff=this.rumble2+.27*this.gust
    const snap=this.fibre-this.soft
    const texture=this.wrinkles,defect=this.crack+.54*this.tuft*fuzz
    switch(type){
      case 0: // Brush tufts spread, then catch and slip at the leading edge.
        return amp*(.127*fuzz+.047*hiss+.22*snap+.081*this.wool+.17*defect)*(.44+.53*texture)
      case 1: // The broad vane pumps air. Individual barbs are very quiet.
        return amp*(1.37*puff+.3*this.rumble+.047*this.wool+.011*this.soft+.0025*hiss)+.16*this.pulse
      case 2: // Cotton winding, compressed ridges and a soft central swish.
        return amp*(.074*body+.23*this.wool+.03*fuzz+.022*hiss+.37*this.soft+.095*snap+.12*this.crack)*(.73+.82*texture)
      case 3:
        return amp*(.32*this.rumble+.19*this.wool+.12*this.middle+.18*this.soft+.15*snap+.069*defect)*(.53+.96*this.tuft+.74*this.recoil)
      case 4:{
        const tips=.113*fuzz+.052*hiss+.063*body+.32*snap+.36*this.soft+.23*this.crack+.35*puff
        const row=.86*puff+.15*this.rumble+.16*this.wool+.25*this.soft+.22*snap+.18*defect
        return amp*(tips+this.swept*(row-tips))*(.83+1.24*texture)
      }
      case 5:
        return amp*(.43*this.wool+.17*this.rumble+.091*body+.032*fuzz+.036*this.soft)*(1+this.tangle*2.8)
      case 6: // Pore pressure changes and the short, distinct reopening ticks.
        return amp*(.34*puff+.25*this.rumble+.088*body+.08*this.wool+.03*fuzz+.068*defect+.057*snap*(1+4*this.release))*(.78+.71*this.recoil)+.42*this.pulse
      case 7:
        return amp*(.36*this.wool+.53*this.rumble+.043*fuzz+.023*hiss+.085*snap+.051*defect)*(.5+.94*this.release+this.pinch)
      case 8:{
        if(this.handheld)return amp*(.61*puff+.19*this.rumble+.062*body+.027*fuzz+.011*hiss+.048*snap)*(.59+.56*texture)
        // Large soft backing expels air slowly through the porous layer.
        // The exposed abrasive edge catches in much shorter groups.
        this.cushion+=.011*(this.rumble2-this.cushion)
        this.wall+=.0065*(this.cushion-this.wall)
        const grit=(.019*fuzz+.006*hiss+.029*snap+.031*defect)*(.018+.52*texture)
        const pressure=1.58*this.wall+.19*this.cushion+.027*this.wool
        return amp*(pressure*(.33+.47*texture+.37*this.pinch)+grit)
      }
      case 9:
        return amp*(1.23*this.rumble2+.43*this.rumble+.083*this.wool+.016*body+.018*this.soft)*(1+.34*this.release)
      case 10: // The rubber prongs bend and spring back against the cover.
        return amp*(.37*this.rumble+.19*this.wool+.15*this.soft+.01*fuzz)+.85*this.pulse
      case 11:
        return 1.72*this.pulse+amp*(1.45*this.rumble2+.33*this.rumble+.052*body)+this.driving*this.air*.091
      case 12:
        return amp*(.82*puff+.31*this.rumble+.021*body+.023*fuzz+.017*hiss+.078*this.soft)*(.12+.93*this.speed)
      case 13:
        return amp*(.77*puff+.29*this.rumble+.085*body+.068*fuzz+.024*hiss+.054*snap)*(1+.28*this.recoil)
      case 14:
        return amp*(.46*puff+.26*this.rumble+.025*body+.053*fuzz+.018*hiss+.019*snap)*(.36+1.32*this.release)
      case 15:
        return amp*(.198*puff+.024*this.wool+.05*hiss+.013*body+.056*snap+.184*defect)*(.42+.77*texture)
      case 16:
        return amp*(.175*snap+.049*hiss+.19*this.rumble+.28*defect)*(.14+texture+this.tuft)+1.55*this.pulse
    }
    return 0
  }
  get active(){return this.mode>=0}
}
