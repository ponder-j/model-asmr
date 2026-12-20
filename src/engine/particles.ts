import {clamp, materials, TAU} from './models.ts'
import type {Hand} from './gesture.ts'

// Extra excitation paths shared by the instrument library. Twenty damped
// oscillators are a bounded voice pool for grains, bubbles, folds and ribs.
// Oscillators start at a zero crossing and decay without sample playback.
export class Particles {
  private seed:number
  private rate:number
  private next=0
  private breath=0
  private sealAir=0
  private burst=0
  private spray=0
  private crackle=0
  private velocity=0
  private valve=0
  private remaining=new Int32Array(20)
  private delay=new Int32Array(20)
  private x=new Float64Array(20)
  private y=new Float64Array(20)
  private c=new Float64Array(20)
  private s=new Float64Array(20)
  private sweep=new Float64Array(20)
  private noise=new Float64Array(20)
  private limit=0
  private lastSpeed=0
  private lastLoad=0
  private lastVelocity=0
  private acceleration=0
  private pending=0
  private threshold=1
  private offset=0
  private wave=0
  private pressure=0
  private step=32
  private closed=false
  private air=0
  private moving=0
  private current=-1
  private linked=false
  private cell=-1
  private previous=0
  private breakRate=.991
  private edge=0
  constructor(rate:number,seed:number) {
    this.rate=rate
    this.seed=seed|1
  }
  rnd() {
    let x=this.seed
    x^=x<<13; x^=x>>>17; x^=x<<5
    this.seed=x
    return (x>>>0)/4294967296
  }
  private excite(f:number,level:number,life:number,noise:number,slide=0) {
    if(!Number.isFinite(level) || level<.0001) return
    const i=this.next++
    if(this.next===20)this.next=0
    const w=TAU*clamp(f,53,11300)/this.rate
    const r=Math.exp(-6.908/(life*this.rate))
    this.remaining[i]=Math.floor(this.rate*life)
    this.delay[i]=this.rnd()*this.step|0
    this.x[i]=Math.min(.32,level)*(this.rnd()>.5?1:-1)
    this.y[i]=0
    this.c[i]=r*Math.cos(w)
    this.s[i]=r*Math.sin(w)
    this.sweep[i]=slide*w/(life*this.rate)
    this.noise[i]=noise
    this.limit=Math.max(this.limit,i+1)
  }
  // Count the actual folds, ridges or layers crossed between the two grips.
  // The support hand carries the lower structural modes. The moving hand
  // carries the attack. A stop mid-pull cannot schedule any further clicks.
  private contact(hand:Hand,id:string){
    const p=hand.p, left=hand.side<0
    const distance=p.stroke-this.previous
    this.previous=p.stroke
    const advance=p.slide>0
    const speed=clamp(Math.abs(p.slide)/115)
    const power=Math.sqrt(speed)*(.68+.57*p.grip)*(1-p.swap)
    const stroke=p.stroke
    const slip=id==='stick'?.74:id==='tube'?.39:id==='tape'?.39:id==='cards'?.26:id==='cone'?.25:0
    this.velocity+=((slip*power*(id==='tape'&&!advance?.15:1))-this.velocity)*.041
    const count=id==='tube'?34:id==='cards'?17:id==='stick'?16:id==='ridge'?11:id==='cone'?12:0
    let fracture=false
    if(count) {
      // Manufacturing tolerance plus uneven pressure at the edge.
      const travel=stroke*count
      const next=Math.floor(travel+.21*Math.sin(travel*2.3)+.118*Math.cos(travel*3.3))
      fracture=this.cell!==next&&this.cell!==-1
      this.cell=next
    } else {
      // Open-cell foam and adhesive fracture at irregular spatial intervals.
      this.pending+=Math.abs(distance)*(id==='pin'?22:id==='straw'?p.technique==='twist'?51:15:134)
      if(this.pending>this.threshold){
        this.pending-=this.threshold
        this.threshold=(id==='pin'?.21:.06)+this.rnd()**2*(id==='pin'?1.16:.92)
        fracture=true
      }
    }
    if(!fracture||power<.01)return
    const a=power*(.59+this.rnd()*.72)
    const r=this.rnd()
    switch(id){
      case 'tube': {
        // Half wave of the current air column, with shorter-lived shell
        // and fold modes. A snap stores more energy on extension.
        const fundamental=171500/(79+128*stroke)
        const f=fundamental*(.95+.12*r)
        const v=a*(advance?1:.5)
        if(left) {
          this.excite(f,v*.047,.027,.53,-.07)
          this.excite(f*2.03,v*.036,.021,.41,-.04)
        }else{
          this.excite(3640+1580*r,v*.105,.015,.76,-.11)
          this.excite(f*3.7,v*.075,.014,.57)
          this.burst+=v*.236
          if(stroke>.97||stroke<.032)this.excite(1480,v*.115,.068,.22)
        }
        break
      }
      case 'cards':{
        const v=a*(advance?1:.22)*(.72+.68*r)
        if(left){
          this.excite(210+123*r,v*.106,.031,.59)
          this.excite(610+90*r,v*.063,.014,.67)
        }else {
          this.excite(1800+1450*r,v*.071,.013,.61,-.07)
          this.excite(3650+960*r,v*.047,.013,.81)
          this.burst+=v*.215
        }
        break
      }
      case 'stick':{
        const f=1210+970*r,v=a*(.47+1.13*r)
        if(left){
          this.excite(237+199*r,v*.046,.022,.47)
          this.burst+=.046*v
        }else{
          this.excite(f,v*.037,.012,.66)
          this.excite(f*2.16,v*.038,.013,.64)
          this.burst+=.13*v
        }
        break
      }
      case 'ridge':{
        const f=352+46*stroke+24*r
        if(left){
          this.excite(f,a*.102,.037,.41)
          this.excite(f*2.64,a*.053,.025,.34)
        }else{
          this.excite(5.15*f,a*.042,.015,.67)
          this.burst+=.044*a
        }
        break
      }
      case 'straw':{
        const strength=advance?1:.34
        const v=a*(.16+1.93*r*r)*strength
        if(left)this.excite(2530+1760*r,v*.034,.011,.63)
        else{
          this.excite(3670+2850*r,v*.089,.012,.58,-.085)
          this.burst+=v*.21
        }
        break
      }
      case 'pin':{
        const v=a*(advance?1.26:.64)*(.36+r*r*1.83)
        if(left)this.excite(642+120*r,v*.094,.021,.53,-.08)
        else{
          this.excite(1562+740*r,v*.045,.012,.69)
          this.burst+=v*.11
        }
        break
      }
      case 'tape':{
        const v=a*(advance?1:.083)*(.28+1.6*r*r)
        if(left){
          this.excite(416+375*r,v*.023,.025,.65)
          if(r>.90)this.excite(114+76*r,v*.041,.046,.65)
        }
        else{
          this.excite(1280+1450*r,v*.061,.017,.61,-.18)
          this.burst+=v*.095
        }
        break
      }
      case 'cone':{
        const v=a*(.16+1.65*r)
        if(left)this.excite(1610+2260*r,v*.042,.014,.76)
        else {
          this.excite(3945+3230*r,v*.071,.014,.69)
          this.burst+=.115*v
        }
      }
    }
  }
  control(hand:Hand,frames:number) {
    const m=materials[hand.tool]
    const kind=m.texture
    const paired=hand.p.paired&&m.id!=='palms'&&m.id!=='soup'&&m.id!=='goo'
    if(this.current!==hand.tool||this.linked!==paired) {
      this.linked=paired
      this.cell=-1
      this.breakRate=paired&&m.id==='tube'?.986:paired&&m.id==='pin'?.976:.991
      this.edge=paired?(m.id==='tube'||m.id==='cone'||m.id==='straw'?1.3:m.id==='cards'?.43:.0):0
      this.previous=hand.p.stroke
      this.current=hand.tool
      this.limit=this.next=0
      this.remaining.fill(0)
      this.lastSpeed=this.lastLoad=this.lastVelocity=this.acceleration=this.pressure=this.offset=this.moving=this.wave=this.pending=this.air=0
      this.closed=false
      this.threshold=.8
      this.breath=this.sealAir=this.burst=this.spray=this.crackle=this.velocity=this.valve=0
    }
    if(kind==='plain')return
    this.step=frames
    if(m.id==='candy'&&paired){
      const power=hand.p.hit
      const falling=hand.side===-1
      this.velocity+=((hand.p.candy?.wet??0)*.46-this.velocity)*.035
      if(power>.001){
        const f=(falling?640:2180)*(.58+1.35*this.rnd())
        this.excite(f,power*.31,.013,.55,-.13)
        this.excite(f*.43,power*.23,.025,.34)
        this.burst+=power*(falling?.22:.48)
      }else if(this.rnd()<this.velocity*.64)this.burst+=.048*this.rnd()**2
      return
    }
    if(m.id==='soup'&&hand.p.bowl){
      if(hand.p.hit>.004){
        const body=hand.bowlEdge
        const a=(body?.152:.117)*Math.sqrt(hand.p.hit)*(.69+.79*this.rnd())
        const f=(body?873:2330)*4.5/hand.beadRadius*(.93+.14*this.rnd())
        this.excite(f,a,body?.041:.019,.27)
        this.excite(1.91*f,a*.84,.014,.59)
        this.excite(4800+2400*this.rnd(),a*.63,.012,.72)
        this.burst+=a*.76
      }
      return
    }
    if(paired){this.contact(hand,m.id);return}
    const dt=frames/this.rate
    const p=hand.p
    const v=p.air?clamp(p.speed*.22+Math.abs(hand.air.strain)*11,0,118):Math.min(220,p.speed)
    const load=p.air?clamp(p.grip+p.energy*.44):clamp(p.force/(m.k*m.press*.6))
    const closing=clamp(p.air?hand.air.strain*10:hand.normalSpeed,-190,190)
    const change=load-this.lastLoad
    this.lastLoad=load
    const damping=kind==='water'?3.85:10
    const dv=hand.dv*.78+hand.du*.65+hand.dw*.16
    const impulse=clamp((dv-this.lastVelocity)*.006,-.26,.26)
    this.lastVelocity=dv
    // A small free surface / packet of grains lags its moving container.
    // Wave speed and gravity restore an offset equilibrium as motion slows.
    this.wave+=impulse-(this.offset*182+this.wave*damping)*dt
    this.offset+=this.wave*dt
    this.acceleration+=clamp((Math.abs(impulse)*22+Math.abs(this.wave)*2.1)-this.acceleration,-.02,.02)
    const shaking=p.air?p.energy:clamp(this.acceleration*.96)
    const work=clamp(load*(v+Math.abs(closing)*.46)/45)
    const velocity=clamp(Math.abs(v-this.lastSpeed)/4)
    this.lastSpeed=v
    const rub=clamp(Math.sqrt(work))
    const contact=clamp((v+.63*Math.abs(closing))*load,0,155)
    this.air+=(work-this.air)*.034
    this.moving+=(shaking-this.moving)*.014
    const energy=Math.min(1,Math.sqrt(this.air+this.moving*.38))
    const level=(m.gain??.04)
    const f=m.tone??680
    const density=m.density??1
    const variation=.42+.84*this.rnd()
    const noisy=kind==='water' || kind==='sand' || kind==='shaker'
    this.velocity+=((noisy?this.moving*(kind==='water'?.41:.54):0)-this.velocity)*.04
    const scatter=this.rnd()
    if(m.id==='goo'){
      const separation=clamp(p.paired?p.slide*.008:-hand.air.strain*.54)
      const strain=clamp(p.paired?p.stroke:p.grip)
      const tension=separation*(.37+.63*strain)+shaking*.28
      this.velocity+=(.29*tension-this.velocity)*.097
      const stress=tension*(.27+this.rnd()**2*1.92)
      if(this.rnd()<dt*(tension*86+rub*2.6)) {
        const a=.13*stress*(.25+.75*this.rnd())
        const pitch=380+1060*this.rnd()**2
        this.excite(pitch,a,.019,.54,.24)
        this.excite(pitch*2.49,a*.41,.013,.62,-.09)
        this.burst+=a*.74
      }
      if(this.rnd()<dt*tension*6) {
        this.excite(76+55*this.rnd(),.147*tension,.09,.23,.12)
        this.burst+=.06*tension
      }
    } else if(kind==='teeth'||kind==='spines'||kind==='ribs'||kind==='tear'||kind==='paper') {
      // Travel is integrated in mm, not seconds. Under compression foam
      // cells and paper folds buckle earlier. A peeled strip stores tension.
      const relief=kind==='ribs'?v*.49+Math.abs(closing):kind==='paper'?v+1.76*Math.abs(closing):v+.73*Math.abs(closing)
      this.pending+=dt*density*load*relief
      if(this.pending>this.threshold && load>.007) {
        this.pending-=this.threshold
        this.threshold=kind==='paper'||kind==='tear'?.13+this.rnd()**2*1.76:.83+.34*this.rnd()
        const force=level*variation*clamp(rub+velocity*.28+.1)
        if (kind==='teeth') {
          this.excite(f*(.77+.47*scatter),force*1.4,.018,.46)
          this.burst+=force*.51
          this.excite(f*2.2,force*.45,.014,.4)
        } else if(kind==='ribs') {
          const pitch=f*(.73+.39*load+.14*scatter)
          this.excite(pitch,force*1.71,.093,.11,-.06)
          this.burst+=force*.63
          this.excite(pitch*2.61,force*.68,.054,.11,.35)
        } else if(kind==='spines') {
          this.excite(f*variation,force*1.4,.030,.26,-.09)
          this.burst+=force*.89
          this.excite(f*1.54,force*.44,.036,.18,.06)
        } else {
          const pitch=f*(.63+scatter*1.34)
          this.burst+=force*(kind==='paper'?2.61:1.32)
          this.excite(pitch,force*1.21,.015,.82)
          this.excite(pitch*(kind==='paper'?.39:.63),force*1.09,.029,.46,.08)
        }
      }
    } else if(kind==='sand'||kind==='shaker') {
      const collisions=dt*density*(contact*1.37+this.moving*58)
      if(scatter<collisions) {
        const hard=m.id==='soup'
        const pitch=f*(hard?.77+this.rnd()*.58:.38+2.3*this.rnd())
        const a=level*variation*energy
        this.excite(pitch,a,hard?.097:.012,hard?.16:.78)
        this.burst+=a*.34
        if(hard) {
          this.excite(pitch*1.86,a*.45,.081,.16)
          this.excite(pitch*.56,a*.57,.13,.085)
        }
      }
    } else if(kind==='water'||kind==='stick'||kind==='mouth'||kind==='pops') {
      const liquid=kind==='water', mouth=kind==='mouth'
      const activity=liquid?Math.min(2,this.moving+rub):.76*rub+change*3
      let events=density*(activity*29+(liquid?contact*.22:contact*.41))
      if(kind==='stick') events*=closing<0?1.83:.74
      if(mouth)events*=.72
      if(scatter<dt*events) {
        // A smaller trapped bubble has a higher natural frequency. The
        // upward pitch glide follows contraction after detachment.
        const size=.42+1.2*this.rnd()**1.46
        const pitch=f/size
        const a=level*variation*energy
        this.burst+=a*(kind==='pops'?.82:liquid?.34:.59)
        if(kind==='pops') {
          this.excite(pitch,a*1.3,.015,.42,-.29)
          this.excite(pitch*.47,a*.66,.020,.22,.33)
        } else {
          if(liquid){
            const plop=this.rnd()<(m.id==='stream'?.115:.072)
            this.excite(pitch,a*(plop?1.24:.74),plop?.097:.044,plop?.066:.24,plop?.67:.22)
            this.excite(pitch*1.573,a*.27,.027,.56,.26)
            this.excite(pitch*(2.05+this.rnd()),a*.19,.014,.83,.17)
          } else if(mouth) {
            this.excite(485+load*245,a*1.2,.055,.16,.28)
            this.excite(pitch*1.7,a*.72,.024,.28,-.11)
            this.excite(2270+this.rnd()*764,a*.58,.017,.36,-.12)
          } else {
            const lip=m.player==='mouth'
            this.excite(pitch,a*(lip?.66:1.12),lip?.026:.042,.28,lip?.35:.8)
            this.excite(pitch*1.91,a*.42,.016,.28,.24)
            if(this.rnd()<.32)this.excite(f*.52,a*.92,.043,.15,-.09)
          }
          if (m.id==='sakura' && this.rnd()<.11) this.excite(1858,.024,.32,.017)
        }
      }
    } else if(kind==='seal'||kind==='lips') {
      const pressureDrop=clamp((this.pressure-load)*9)
      this.pressure+=(load-this.pressure)*.037
      const puff=kind==='lips'?(.29+.37*this.pressure)*pressureDrop+.2*work:.16*work
      this.breath+=(puff-this.breath)*.042
      if(this.pressure>.48) this.closed=true
      if(this.closed && this.pressure<.32) {
        this.closed=false
        const air=level*variation
        const lips=kind==='lips'
        this.burst+=air*(lips?.95:.27)
        this.excite(f,air,lips?.061:.143,lips?.22:.07,lips?.49:.24)
        this.excite(f*2.67,air*.46,lips?.045:.062,.28,.17)
        this.excite(f*.56,air*.82,.09,.093,.35)
        if(lips)this.excite(2880*this.rnd()+1280,air*.59,.025,.39,-.23)
      }
      if (scatter<dt*contact*.32) this.excite(f*1.49,level*.26*rub,.064,.092,.4)
    } else if (kind==='shell' && hand.impact>0) {
      const a=level*hand.impact
      const scoop=m.id==='spoon'
      this.excite(scoop?122:f,a,.093,.14)
      this.excite(scoop?369:f*2.42,a*.37,.042,.31)
      this.burst+=a*(scoop?.085:.19)
    } else if (kind==='fluke') {
      // A flexing fin carries two low bending modes and sheds tiny drops.
      const flex=Math.abs(p.bend)*.13
      if (scatter<dt*(contact*.95+flex*7)*load) {
        this.excite(f*(1.37+2.8*this.rnd()),level*(.63+flex)*variation,.104,.18,.17)
        if(this.rnd()<.19)this.excite(f*6.6,level*.96*variation,.075,.037,.87)
      }
      if(hand.impact>.02) this.excite(f,level*4.2*hand.impact,.17,.08,-.22)
    } else if (scatter<dt*contact*(kind==='foam'?3.2:1.44)) {
      this.excite(f*(.35+2.71*this.rnd()),level*rub,.031,.47)
    }
  }
  sample() {
    if(this.limit===0 && this.breath<1e-8 && this.burst<1e-8 && this.velocity<1e-7)return 0
    if(this.burst<1e-22)this.burst=0
    let sum=0
    // Spread fracture energy in time instead of firing periodic tones.
    this.burst=Math.min(.78,this.burst*this.breakRate)
    const white=this.rnd()*2-1
    this.spray+=.49*(white-this.spray)
    this.valve+=.088*(this.spray-this.valve)
    this.crackle+=.75*(this.burst*((1+this.edge)*white+(1-2*this.edge)*this.spray)-this.crackle)
    this.sealAir+=.20*(this.spray-this.sealAir)
    sum+=this.crackle*.54+this.velocity*.063*(this.spray-this.valve*.76)+this.breath*.31*(this.sealAir-.38*this.valve)
    for(let i=this.limit-1;i>=0;i--) {
      if(!this.remaining[i]) { if(i===this.limit-1)this.limit--;continue }
      if(this.delay[i]>0) {this.delay[i]--; continue}
      this.remaining[i]--
      const c=this.c[i], s=this.s[i], x=this.x[i], y=this.y[i]
      this.x[i]=c*x-s*y
      this.y[i]=s*x+c*y
      this.c[i]-=s*this.sweep[i]
      this.s[i]+=c*this.sweep[i]
      sum+=this.y[i]*(1+(2*this.rnd()-1)*this.noise[i])
    }
    return sum
  }
}
