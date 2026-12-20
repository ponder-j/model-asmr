import * as T from 'three'
import {Humerus} from './humerus.ts'
import {PalmRig,type RubPlane} from './rub.ts'
import {add,group} from './helpers.ts'
import {clamp} from '../engine/models.ts'
import type {Side} from '../engine/models.ts'
import {registration as paint,handUnit,DESK_STOP,TABLE,type Hold as PaintedHold} from './scale.ts'

type Paints={hand:T.Texture,pinch:T.Texture,rub:T.Texture,cradle:T.Texture,deltoid:T.Texture,palmSurface:T.Texture}
type Skin=PaintedHold|'palm'
type Hold=Skin|'rub'
const strokes:Skin[]=['grip','pinch','palm','cradle']

// Prop-specific grips use their own surface. Both cupping and rubbing
// share one articulated solid palm, wrist and five finger chains.
function segment(parent:T.Object3D,texture:T.Texture,hold:PaintedHold) {
  const spec=paint[hold],unit=handUnit(hold)
  const width=1024,height=1536
  const geo=new T.PlaneGeometry(1,1,48,64)
  const pos=geo.getAttribute('position')
  for(let i=0;i<pos.count;i++) {
    const x=(.5+pos.getX(i))*width,y=(.5-pos.getY(i))*height
    const u=x-spec.centre
    const crown=Math.exp(-((u/(.48*spec.width))**2))
    const depth=hold==='cradle'?17*(crown-.4):
      hold==='grip'?20*(crown-.5):
      (crown-.5)*83+25*Math.exp(-(((x-522)/142)**2+((y-160)/148)**2))
    pos.setXYZ(i,(x-spec.x)*unit,(spec.y-y)*unit,depth*unit)
  }
  const material=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,depthTest:true,depthWrite:true,
    uniforms:{keyed:{value:hold==='cradle'},art:{value:texture},cuff:{value:1-(spec.cuff+69)/height},gripping:{value:hold==='grip'},stopAt:{value:hold==='pinch'?.591:1}},
    vertexShader:`
      varying vec2 p;
      void main(){
        p=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      uniform bool gripping; uniform bool keyed; uniform sampler2D art; uniform float stopAt; uniform float cuff;
      void main(){
        vec4 paint=texture2D(art,p);
        if(paint.a<.09 || (p.x>stopAt && p.y>.76))discard;
        if(p.y<cuff)discard;
        gl_FragDepth=gl_FragCoord.z;
        if(gripping&&p.y>.806){
          // The thumb occludes the rod while the index curls behind it.
          float plane=p.x*1024.+(1.-p.y)*1536.-662.;
          gl_FragDepth+=mix(.00016,-.00034,smoothstep(-1.,2.,plane));
        }
        if(keyed){
          float key=paint.g-max(paint.r,paint.b);
          if(key>.32){
            // The proximal thumb continues behind the deformable object.
            // Only the little crescent uncovered on compression is visible.
            vec2 d=vec2(p.x-.568,p.y-.785)*vec2(12.2,23.);
            if(dot(d,d)>1.||d.y>.60)discard;
            paint.rgb=mix(vec3(.56,.224,.24),vec3(.84,.45,.42),1.-smoothstep(-.4,.58,d.y));
            gl_FragDepth+=.00023;
          }
          else{
            paint.a*=1.-smoothstep(-.035,.32,key);
            paint.g=min(paint.g,(paint.r+paint.b)*.49);
            if(key>0.)paint.rgb=mix(paint.rgb,vec3(.53,.217,.22),smoothstep(.0,.26,key));
          }
          // Fingers wrap over the near hemisphere. Offset only their
          // fragment depth along the view ray, retaining the knuckles'
          // native projection on the illustration plane.
          float front=(1.-smoothstep(.553,.591,p.x))*smoothstep(.768,.81,p.y);
          if(key<=.32)gl_FragDepth-=.00068*front;
        }
        paint.a*=smoothstep(cuff,cuff+.019,p.y);
        paint.rgb*=mix(vec3(.48,.54,.76),vec3(.98,.924,1.),smoothstep(.04,.76,p.y));
        gl_FragColor=paint;
        #include <colorspace_fragment>
      }`
  })
  material.forceSinglePass=true
  const o=add(parent,geo,material)
  o.renderOrder=3
  return o
}

// Fitted sleeve, from the wrist band around the elbow.
const rings=36,facets=32
class Forearm {
  private mesh:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private x=new T.Vector3()
  private y=new T.Vector3()
  private z=new T.Vector3()
  private p=new T.Vector3()
  private n=new T.Vector3()
  constructor(parent:T.Group,art:Paints,side:Side) {
    const geo=new T.PlaneGeometry(1,1,rings,facets)
    const shader=new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{fabric:{value:art.pinch},side:{value:side}},
      vertexShader:`
        varying vec3 n;
        varying vec2 v;
        varying vec3 eye;
        void main(){
          n=normalMatrix*normal;
          v=uv;
          vec4 m=modelViewMatrix*vec4(position,1.);
          eye=-m.xyz;
          gl_Position=projectionMatrix*m;
        }`,
      fragmentShader:`
        varying vec3 n;
        varying vec3 eye;
        varying vec2 v;
        uniform sampler2D fabric;
        uniform float side;
        void main(){
          vec3 N=normalize(n);
          float front=abs(dot(N,normalize(eye)));
          float t=clamp(v.x,.0,1.);
          float across=clamp(v.y,-1.,1.);
          float u=across*(1.+.06*(1.-front));
          float py=780.+608.*t;
          float span=86.+24.*smoothstep(.14,.71,t)-8.*smoothstep(.76,.96,t);
          vec2 uv=vec2((461.-4.*t+u*span)/1024.,1.-py/1536.);
          vec3 base=texture2D(fabric,uv).rgb*vec3(1.12,1.08,1.27);
          base*=mix(.36,1.,smoothstep(0.,.19,t));
          base*=1.-.15*smoothstep(.68,1.,t);
          float rim=pow(clamp(1.-front,0.,1.),2.35);
          vec3 edge=side<0.?vec3(.085,.18,.57):vec3(.23,.088,.45);
          float soft=.91+.13*dot(N,vec3(-.19,.71,.67));
          base=base*soft+edge*rim*(.05+.57*smoothstep(.2,.94,-across));
          float ink=1.-smoothstep(.03,.24,front);
          base=mix(base,vec3(.007,.007,.029),ink*.78);
          gl_FragColor=vec4(base,1.);
          #include <colorspace_fragment>
        }`
    })
    this.mesh=add(parent,geo,shader)
    this.mesh.frustumCulled=false
  }

  update(start:T.Vector3,end:T.Vector3,fold:number) {
    const {x,y,z,p,n}=this,geo=this.mesh.geometry
    const pos=geo.getAttribute('position') as T.BufferAttribute
    const norm=geo.getAttribute('normal') as T.BufferAttribute
    const uv=geo.getAttribute('uv') as T.BufferAttribute
    const length=Math.max(.01,y.subVectors(end,start).length())
    y.divideScalar(length)
    x.set(-Math.min(-.14,y.y),y.x,0).normalize()
    z.crossVectors(x,y).normalize()
    if(z.z<0)z.negate()
    x.crossVectors(y,z).normalize()
    if(x.x<0)x.negate()
    for(let i=0;i<=rings;i++) {
      const t=clamp((i-3)/(rings-11))
      const theta=i<3?(i-3)*Math.PI/6:i>rings-8?(i-rings+8)*Math.PI/16:0
      const ct=Math.cos(theta),st=Math.sin(theta)
      const r=15.9+7.7*Math.sin(t*1.91)+1.7*t
      p.lerpVectors(start,end,t)
      p.addScaledVector(y,st*(i<3?8:r))
      p.z-=13*(1-t)**4
      for(let j=0;j<=facets;j++) {
        const a=2*Math.PI*j/facets,ix=j*(rings+1)+i
        const c=Math.cos(a),s=Math.sin(a)
        const gather=.66+.34*fold
        const pleat=Math.sin(31*t-2.7*c)*(.012+.045*Math.exp(-(((t-.73)/.21)**2)))*gather+
                    .022*Math.sin(45*t+3*c)*Math.exp(-(((t-.14)/.13)**2))
        const radius=r*(1+pleat)*ct
        n.copy(x).multiplyScalar(c).addScaledVector(z,s)
        const height=p.y+n.y*radius
        pos.setXYZ(ix,p.x+n.x*radius,Math.max(TABLE+.45,height),p.z+n.z*radius)
        n.multiplyScalar(ct).addScaledVector(y,st)
        norm.setXYZ(ix,n.x,n.y,n.z)
        uv.setXY(ix,t*.916+Math.max(0,st)*.084,c*ct)
      }
    }
    pos.needsUpdate=norm.needsUpdate=uv.needsUpdate=true
  }
}

export class Arm {
  object:T.Group
  private fore:T.Group
  private shadow:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private upper:Humerus
  private lower:Forearm
  private collar=new T.Vector3()
  private socket=new T.Vector3()
  private poleHome=0
  private previousElbow=new T.Vector3()
  private last=0
  private previousHold?:Hold
  private response=1
  private previousRear=false
  private cuff=new T.Vector3()
  private skin:Record<Skin,T.Object3D>
  readonly palmRig:PalmRig
  private side:Side
  private elbow=new T.Vector3()
  private shoulder=new T.Vector3()
  private grip=new T.Vector3()
  private along=new T.Vector3()
  private pivot=new T.Vector3()
  private wrist=new T.Vector3()
  private axis=new T.Vector3()
  private pole=new T.Vector3()
  private down=new T.Vector3()
  private swivel=new T.Vector3()
  private rest=new T.Vector3()
  constructor(parent:T.Object3D,side:Side,art:Paints) {
    this.side=side
    this.object=group(parent)
    this.object.scale.x=-side
    this.fore=group(this.object)
    this.shadow=add(this.object,new T.PlaneGeometry(150,157),new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{density:{value:0}},
      vertexShader:`
        varying vec2 p;
        void main(){
          p=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 p;
        uniform float density;
        void main(){
          float d=dot(p,p);
          gl_FragColor=vec4(.008,.009,.052,density*(.62*exp(-d*11.)+.29*exp(-d*4.)));
          #include <colorspace_fragment>
        }`
    }))
    this.shadow.rotation.x=-Math.PI*.5
    this.shadow.renderOrder=1
    this.palmRig=new PalmRig(this.fore,this.object,art.rub,art.palmSurface,side)
    this.skin={
      grip:segment(this.fore,art.hand,'grip'),pinch:segment(this.fore,art.pinch,'pinch'),
      cradle:segment(this.fore,art.cradle,'cradle'),
      palm:this.palmRig.shape
    }
    this.upper=new Humerus(this.object,art.deltoid,side)
    this.lower=new Forearm(this.object,art,side)
  }

  place(body:T.Group,handle:T.Group,stem:number,angle:number,rear:boolean,style:Hold,seconds=0,plane?:RubPlane,force=0) {
    const cup=style==='palm',rub=style==='rub'
    if(rub&&!plane)throw Error('Two-hand pose needs a shared contact plane')
    for(const key of strokes)this.skin[key].visible=key===(rub?'palm':style)
    // Independently track the acromion underneath the white strap and
    // the humeral head. Only the medial clavicle anchor is body fixed.
    this.socket.set(rear?-.17:this.side<0?-.214:.249,rear?.017:-.11,rear?-.012:-.078)
    this.collar.set(rear?-.133:this.side<0?-.159:.202,rear?.10:-.043,rear?-.017:-.043)
    for(const p of [this.socket,this.collar]){
      p.x+=body.userData.seam??0
      body.localToWorld(p)
      p.multiplyScalar(1000)
      p.x*=-this.side
    }
    this.grip.set(0,-stem,0)
    handle.localToWorld(this.grip)
    this.grip.multiplyScalar(1000)
    this.grip.x*=-this.side
    if(style==='cradle')this.grip.z+=2
    if(cup){
      // Anchor the pad behind the first knuckle row, keeping the heel
      // outside the microphone while the fingertips wrap over the helix.
      const seal=clamp(force/.22)
      this.grip.x=Math.min(-85,this.grip.x-6)
      this.grip.y+=6
      this.grip.z=Math.max(38+5*(1-seal),this.grip.z+3)
    }
    else if(style==='pinch')this.grip.z+=8
    this.fore.position.copy(this.grip)
    this.palmRig.band.visible=cup||rub
    if(plane&&rub)this.palmRig.place(this.fore,plane,this.grip,this.wrist)
    const dt=seconds-this.last
    const reset=dt<=0||dt>.16||this.previousHold!==style||this.previousRear!==rear
    this.response=reset?1:1-Math.exp(-18*dt)
    this.previousElbow.copy(this.elbow)
    this.last=seconds
    this.previousHold=style
    this.previousRear=rear
    const outside=Math.tanh((-this.grip.x-119)/79)
    const up=Math.tanh((this.grip.y-4)/49)
    const reach=clamp((this.grip.z+62)/159)
    // The collar lifts with the hand and swings around the rib cage
    // with reach. The more distal IK is solved from this displaced socket.
    this.rest.copy(this.socket)
    this.rest.x+=-5.4*outside-2.4*up+3*reach
    this.rest.y+=6.1*up+1.6*outside+2*reach
    this.rest.z+=26*reach+4*up-23*(1-reach)**2
    this.poleHome=this.socket.x-(rear?70:46)-11*outside-7.8*up+7*reach
    let rot=clamp(angle,-.68,.38)
    if(rub){
      this.along.subVectors(this.grip,this.wrist).normalize()
      this.solveElbow(true)
      this.palmRig.attach(this.fore,this.wrist,this.elbow,this.cuff)
    }else if(cup){
      const press=clamp(force/.22)
      let pitch=1.05
      rot=-.14
      for(let j=0;j<6;j++){
        this.fore.rotation.set(pitch,-.26-.06*press,rot,'ZXY')
        this.wrist.copy(this.palmRig.heel).applyQuaternion(this.fore.quaternion).add(this.grip)
        this.solveElbow(false)
        if(j===5)break
        const dx=this.wrist.x-this.elbow.x
        const dy=this.wrist.y-this.elbow.y
        const dz=this.wrist.z-this.elbow.z
        const tilt=Math.atan2(dz,Math.hypot(dx,dy))
        const bank=Math.atan2(-dx,Math.max(24,dy))
        pitch+=.74*(clamp(tilt+.315,.71,1.32)-pitch)
        rot+=.72*(clamp(bank+clamp(-.14-bank,-.21,.21),-.75,.47)-rot)
      }
      this.along.set(0,38,-12.5).applyQuaternion(this.fore.quaternion).normalize()
      this.palmRig.cup(this.fore,this.wrist,this.elbow,this.cuff,press,pitch)
    }else{
      const spec=paint[style],unit=handUnit(style)
      const length=(spec.cuff-spec.y)*unit
      const x=(spec.centre-spec.x)*unit
      let pitch=.58
      for(let i=0;i<6;i++) {
        if(i===5) {
          const room=(this.grip.y+x*Math.sin(rot)-DESK_STOP-2)/Math.max(1,length*Math.cos(rot))
          pitch=Math.max(pitch,Math.acos(clamp(room,.20,1)))
        }
        this.fore.rotation.set(pitch,0,rot,'ZXY')
        this.wrist.set(x,-(spec.wrist-spec.y)*unit,0).applyQuaternion(this.fore.quaternion).add(this.grip)
        this.solveElbow(false)
        if(i===5)break
        const forward=this.wrist.z-this.elbow.z
        const lift=this.wrist.y-this.elbow.y
        const across=this.elbow.x-this.wrist.x
        const tilt=Math.atan2(forward,Math.hypot(lift,across))
        const bank=Math.atan2(across,Math.max(20,lift))
        const reach=clamp(tilt-(style==='cradle'?.23:.125),.16,1.24)
        const fine=style==='grip'
        const freedom=fine?.35:.21
        const natural=clamp(bank+clamp((angle-bank)*(fine?.74:.34),-freedom,freedom),-1.18,.86)
        pitch+=(reach-pitch)*.71
        rot+=(natural-rot)*.72
      }
      this.cuff.set(x,-length,-3.5).applyQuaternion(this.fore.quaternion).add(this.grip)
      this.along.set(0,1,0).applyQuaternion(this.fore.quaternion)
    }
    const fold=clamp(1-this.along.dot(this.axis.subVectors(this.pivot,this.elbow).normalize())*.5)
    const roll=clamp(.075*outside+.062*up-.055*rot,-.19,.21)
    this.upper.update(this.pivot,this.elbow,this.collar,roll,fold)
    this.shoulder.lerpVectors(this.pivot,this.elbow,107/176)
    this.lower.update(this.cuff,this.elbow,fold)
    this.shadow.position.set(this.elbow.x,TABLE+.28,this.elbow.z+3)
    this.shadow.material.uniforms.density.value=.91*clamp(1-(this.elbow.y-DESK_STOP)/76)
  }

  // Rotate the elbow on the intersection circle of two fixed-length
  // bones. The relaxed pole is just under the puff sleeve. Protraction
  // and a small elevation of the clavicle keep both links on that circle
  // even as the wrist comes forward and the elbow rests on the table.
  private solveElbow(rub:boolean) {
    const {pivot,wrist,elbow,axis,pole,down,swivel}=this
    const fore=148,upper=176
    const home=this.poleHome
    const across=clamp((home-wrist.x)*(rub?.72:.68),-104,75)
    const lift=Math.min(wrist.y-DESK_STOP,Math.sqrt(fore*fore-across*across-65*65))
    const forward=Math.sqrt(Math.max(0,fore*fore-across*across-lift*lift))
    pole.set(wrist.x+across,wrist.y-lift,wrist.z-forward)
    if(rub)pole.copy(wrist).addScaledVector(this.along,-fore)
    pivot.copy(this.rest)
    pivot.z+=clamp((wrist.z+14)*.21,0,28)
    pivot.y+=2.5*Math.tanh((wrist.y+28)/41)
    let d=Math.max(.01,axis.subVectors(wrist,pivot).length())
    axis.divideScalar(d)
    if(d>upper+fore-8){
      pivot.addScaledVector(axis,d-upper-fore+8)
      d=upper+fore-8
    }
    const a=(upper*upper-fore*fore+d*d)/(2*d)
    const radius=Math.sqrt(Math.max(0,upper*upper-a*a))
    elbow.copy(pivot).addScaledVector(axis,a)
    pole.sub(elbow)
    down.set(0,-1,0).addScaledVector(axis,axis.y).normalize()
    swivel.crossVectors(down,axis)
    const preferred=Math.atan2(pole.dot(swivel),pole.dot(down))
    // On the elbow circle the table constrains the cosine of the swivel.
    // Take the outward branch *before* hitting the desk. A rounded
    // minimum avoids an infinite angular velocity at the tangent.
    const cap=(elbow.y-DESK_STOP)/Math.max(1e-6,-down.y*radius)
    const limit=.5*(1+cap-Math.hypot(1-cap,.13))
    const guard=Math.acos(clamp(limit,-1,1))-.54*T.MathUtils.smoothstep(cap,1.04,1.65)
    const target=.5*(preferred+guard+Math.hypot(preferred-guard,.086))
    let angle=target
    if(this.response<1){
      // Project the last elbow onto the new joint circle. Damping only
      // this angular coordinate never stretches a bone or lags the prop.
      pole.subVectors(this.previousElbow,elbow)
      const last=Math.atan2(pole.dot(swivel),pole.dot(down))
      angle=last+(target-last)*this.response
      const boundary=Math.acos(clamp(cap,-1,1))
      if(cap<1&&angle<boundary)angle=boundary
    }
    elbow.addScaledVector(down,radius*Math.cos(angle)).addScaledVector(swivel,radius*Math.sin(angle))
  }
}
