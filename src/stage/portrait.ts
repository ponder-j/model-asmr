import {sequences} from '../engine/pose-data.ts'
import {PoseBank} from './pose-bank.ts'
import type {Turn} from '../engine/score.ts'
import type {LipPose} from '../engine/mouth.ts'
import {BODY_DEPTH,FIGURE,PORTRAIT_HEIGHT} from './scale.ts'
import * as T from 'three'
import { add, group, canvasMap, PI, random } from './helpers.ts'
import mobileURL from '../assets/mobile.webp'
import roomURL from '../assets/room.webp'
import hostURL from '../assets/body.webp'
import lidsURL from '../assets/blink.webp'
import tailURL from '../assets/flukes.webp'
import rearURL from '../assets/back.webp'
import palmsURL from '../assets/ear-cup.webp'
import backUnderURL from '../assets/rear-shoulder-plate.webp'
import phonemesURL from '../assets/phonemes.webp'
import {ids} from '../engine/catalog.ts'
import cradleURL from '../assets/cradle.webp'
import rubURL from '../assets/rubbing.webp'
import palmSurfaceURL from '../assets/palm-skin.webp'
import profileURL from '../assets/profile.webp'
import rearEyesURL from '../assets/blink-side.webp'
import lipsURL from '../assets/lips.webp'
import underURL from '../assets/shoulder-plate.webp'
import capURL from '../assets/deltoid-fabric.webp'
import pinchURL from '../assets/pinch.webp'
import handURL from '../assets/precision-side.webp'

const loader=new T.TextureLoader()
export async function loadPaint() {
  const motion=PoseBank.load(loader)
  const images=await Promise.all([roomURL,hostURL,lidsURL,handURL,rearURL,tailURL,palmsURL,profileURL,rearEyesURL,lipsURL,mobileURL,pinchURL,underURL,rubURL,cradleURL,phonemesURL,backUnderURL,capURL,palmSurfaceURL].map(url=>loader.loadAsync(url)))
  for(const t of images) {
    t.colorSpace=T.SRGBColorSpace
    t.anisotropy=4
    t.minFilter=T.LinearMipMapLinearFilter
  }
  return {motion:await motion,room:images[0],host:images[1],lids:images[2],hand:images[3],rear:images[4],tail:images[5],palms:images[6],profile:images[7],rearEyes:images[8],lips:images[9],mobile:images[10],pinch:images[11],under:images[12],rub:images[13],cradle:images[14],phonemes:images[15],backUnder:images[16],deltoid:images[17],palmSurface:images[18]}
}
type Paint=Awaited<ReturnType<typeof loadPaint>>

// Register the drawing to the neutral camera. Keep each relief vertex on
// the same projection ray as its authored position on the picture plane.
// The depth is still present for occlusion and viewpoint parallax.
const vertex=`
uniform vec3 referenceEye;
varying vec2 vUv;
void main(){
  vUv=uv;
  vec3 paper=vec3(position.xy,0.);
  vec3 shaped=paper+(referenceEye-paper)*(position.z/referenceEye.z);
  vec4 clip=projectionMatrix*modelViewMatrix*vec4(shaped,1.);
  float w=-(modelViewMatrix*vec4(paper,1.)).z;
  gl_Position=clip*(w/clip.w);
}`
// Frame zero is the untouched painting. Each other tile is a distinct
// exposure, so no phase of a blink can have two sets of lashes.
const eyelids=`
vec2 eyeCel(vec2 pt,float closure){
  float i=clamp(floor(closure*9.+.5)-1.,0.,8.);
  vec2 p=vec2(mod(i,3.),floor(i/3.))+clamp(pt,.002,.998);
  return vec2(p.x/3.,1.-p.y/3.);
}`
const fragment=`
${eyelids}
uniform sampler2D photo;
uniform sampler2D reel;
uniform float cel;
uniform float seam;
uniform vec2 lipCentre;
uniform sampler2D lids;
uniform float blink;
uniform float light;
uniform float mouth;
uniform sampler2D lips;
uniform sampler2D phonemes;
uniform sampler2D under;
uniform sampler2D overlap;
uniform vec2 hands;
uniform float laceDepth;
varying vec2 vUv;
void main(){
  vec4 col = texture2D(photo,vUv);
  if(cel>.5){
    // Composite native video cels into the 3D scene at the camera's
    // resolution. No optical-flow morphs or vertex pose interpolation.
    vec3 rgb=texture2D(reel,vec2(vUv.x,1.-vUv.y)).rgb;
    float ceiling=.54*rgb.b+.46*rgb.r;
    float key=rgb.g-ceiling;
    float a=1.-smoothstep(.073,.47,key);
    rgb.g=min(rgb.g,ceiling+.029);
    rgb=mix(rgb/12.92,pow((rgb+.055)/1.055,vec3(2.4)),step(vec3(.04045),rgb));
    col=vec4(rgb,a);
  }
  if(col.a<.04)discard;
  gl_FragDepth=gl_FragCoord.z;
  vec2 pixel=vec2(vUv.x,1.-vUv.y)*vec2(1536.,1024.);
  float px=pixel.x-seam;
  float side=px<768.?hands.x:hands.y;
  bool activeLayer=side>.5 && pixel.y>448. && cel<.5 && mouth<.01;
  #ifdef APRON
    if(!activeLayer)discard;
  #endif
  if(activeLayer) {
    // Expose continuous hair and bodice in the full arm's footprint.
    vec4 uncovered=texture2D(under,vec2(px/1536.,vUv.y*1024./576.));
    float dx=abs(px-(px<768.?481.:1084.));
    float weight=smoothstep(462.,533.,pixel.y)*(1.-smoothstep(157.,213.,dx));
    col=mix(col,uncovered,weight);
    #ifdef APRON
      float lace=texture2D(overlap,vec2(px/1536.,vUv.y)).a;
      float inner=px<768.?px:1565.-px;
      if(pixel.y<790.&&inner<625.){
        // The physical sleeve passes beneath a separate antialiased
        // occluder. The edge consists of individual scallops, not a
        // rectangular depth mask through the character's hair.
        float cloth=smoothstep(.066,.225,uncovered.r)*smoothstep(.32,.61,uncovered.r/max(.001,uncovered.b));
        float strip=smoothstep(512.,535.,inner-.166*clamp(pixel.y-556.,0.,218.));
        float solid=smoothstep(558.,566.,inner-.096*clamp(pixel.y-544.,0.,218.));
        lace=max(cloth*strip,solid*smoothstep(516.,552.,pixel.y));
      }
      if(lace<.01)discard;
      gl_FragDepth=min(gl_FragCoord.z,laceDepth);
      col.a*=lace;
    #else
      gl_FragDepth=max(gl_FragCoord.z,14./(14.-.009)*(1.-.009/1.055));
    #endif
  }
  vec2 closed=(pixel-vec2(610.,254.))/vec2(299.,155.);
  float zone=smoothstep(0.,.07,min(min(closed.x,closed.y),min(1.-closed.x,1.-closed.y)));
  if(blink>.0556 && zone>0.){
    vec3 eyes=texture2D(lids,eyeCel(closed,blink)).rgb;
    col.rgb=mix(col.rgb,eyes,zone);
  }
  if(mouth>.01) {
    vec2 region=(pixel-lipCentre)/vec2(74.,56.)+.5;
    float mask=smoothstep(0.,.147,min(min(region.x,region.y),min(1.-region.x,1.-region.y)));
    if(mask>.001) {
      vec3 detail;
      if(mouth>1.5){
        // Registered hand-drawn cels. Select exactly one contour, including
        // when the pressure is halfway through releasing.
        vec2 centre=mouth<2.5?vec2(951.,318.):mouth<3.5?vec2(325.,940.):vec2(947.,939.);
        vec2 offset=pixel-lipCentre;
        if(lipCentre.x>768.)offset.x=-offset.x;
        vec2 p=(centre+offset*4.98)/1254.;
        detail=texture2D(phonemes,vec2(p.x,1.-p.y)).rgb;
        float d=length(vec2(offset.x/33.,(offset.y+.19*offset.x)/18.));
        mask*=1.-smoothstep(.77,1.,d);
        // The right-facing take has a steeper jaw close to the lips.
        // Preserve the chin contour even when it clears the ear.
        if(lipCentre.x>768.)mask*=1.-smoothstep(19.,25.,offset.y-.69*offset.x);
      }else detail=texture2D(lips,vec2(region.x,1.-region.y)).rgb;
      col.rgb=mix(col.rgb,detail,mask);
    }
  }
  col.rgb*=mix(vec3(.53,.60,.87),vec3(.99,.95,1.01),smoothstep(.04,.62,vUv.y));
  col.rgb+=vec3(.015,.01,.05)*light*smoothstep(.18,.94,vUv.x);
  col.a*=smoothstep(.0,.044,min(vUv.x,1.-vUv.x))*smoothstep(0.,.063,vUv.y);
  gl_FragColor=col;
  #include <colorspace_fragment>
}`

export class Portrait {
  root:T.Group
  portrait:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  rear:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  back:T.Group
  turned=0
  profile:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private eye=new T.Vector3()
  private inverse=new T.Matrix4()
  private turning=0
  inFlight=false
  private target:Turn['take']|null=null
  readonly motion:PoseBank
  private art:Paint
  private lip=new T.Vector3()
  private pivot=new T.Vector3()
  room:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
  private backdrops:T.Texture[]
  particles:T.Points
  private seed=random(98415)
  private nextBlink=4.1
  private blinkDuration=.26
  private closing=.085
  private opening=.119
  private half=1
  private home=0
  private depth=0

  constructor(parent:T.Object3D,art:Paint) {
    this.art=art
    this.motion=art.motion
    this.backdrops=[art.room,art.mobile]
    this.root=group(parent)
    this.back=group(parent)
    const base=new T.PlaneGeometry(1,1,84,84)
    const back=base.getAttribute('position')
    for(let i=0;i<back.count;i++) {
      const x=back.getX(i),y=back.getY(i)
      const cap=(cx:number,cy:number,rx:number,ry:number)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2))
      const z=.143*cap(-.1,.236,.18,.2)+.114*cap(-.13,-.09,.17,.19)+.105*cap(.018,-.26,.155,.125)-.103
      back.setZ(i,z)
    }
    const bow=canvasMap(1254,1254,ctx=>{
      ctx.fillStyle='#fff'
      ctx.fill(new Path2D('M371 471 Q404 451 438 477 Q516 485 603 627 L535 757 Q454 722 482 671 Q475 656 443 644 Q416 614 459 592 Q383 589 427 544 L395 532 Z'))
      ctx.fill(new Path2D('M440 906 Q478 855 628 919 Q646 897 680 922 Q744 878 821 878 Q846 864 819 974 L824 1058 Q808 1082 752 1047 L922 1238 L757 1207 L756 1254 L585 1254 L586 1224 L454 1254 L535 1078 Q496 1118 483 1069 Z'))
    })
    this.rear=add(this.back,base,new T.ShaderMaterial({
      transparent:true,side:T.DoubleSide,uniforms:{referenceEye:{value:new T.Vector3()},photo:{value:art.rear},under:{value:art.backUnder},hands:{value:new T.Vector2()},blink:{value:0},eyes:{value:art.rearEyes},bow:{value:bow},bowDepth:{value:1}},
      vertexShader:vertex,fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D photo;
      uniform sampler2D under;
      uniform vec2 hands;
      uniform sampler2D bow;
      uniform float bowDepth;
      ${eyelids}
      uniform sampler2D eyes;
      uniform float blink;
      void main(){
        vec4 c=texture2D(photo,vUv);
        if(max(hands.x,hands.y)>.5){
          vec2 panel=(vec2(vUv.x,1.-vUv.y)*1254.-vec2(160.,416.))/vec2(494.,726.);
          float mask=smoothstep(0.,.12,min(min(panel.x,1.-panel.x),min(panel.y,1.-panel.y)));
          if(mask>.001)c=mix(c,texture2D(under,vec2(panel.x,1.-panel.y)),mask);
        }
        if(c.a<.04)discard;
        vec2 region=(vec2(vUv.x,1.-vUv.y)*1254.-vec2(320.,248.))/vec2(230.,122.);
        float mask=smoothstep(0.,.13,min(min(region.x,region.y),min(1.-region.x,1.-region.y)));
        if(mask>.001&&blink>.0556)c.rgb=mix(c.rgb,texture2D(eyes,eyeCel(region,blink)).rgb,mask);
        gl_FragDepth=mix(gl_FragCoord.z,min(gl_FragCoord.z,bowDepth),texture2D(bow,vUv).a*smoothstep(.102,.156,vUv.y));
        c.rgb*=mix(vec3(.55,.62,.87),vec3(.99,.94,1.01),smoothstep(.05,.66,vUv.y));
        gl_FragColor=c;
        #include <colorspace_fragment>
      }`
    }))
    this.rear.material.forceSinglePass=true
    this.rear.renderOrder=-3
    this.back.visible=false
    this.profile=add(parent,base,new T.ShaderMaterial({
      transparent:true,uniforms:{referenceEye:{value:new T.Vector3()},photo:{value:art.profile}},
      vertexShader:vertex,fragmentShader:`
        uniform sampler2D photo;
        varying vec2 vUv;
        void main(){
          vec4 c=texture2D(photo,vUv);
          if(c.a<.045)discard;
          gl_FragColor=vec4(c.rgb*vec3(.864,.823,1.),c.a);
          #include <colorspace_fragment>
        }`
    }))
    this.profile.renderOrder=-3
    this.profile.visible=false
    const background=new T.PlaneGeometry(1,1)
    this.room=add(parent,background,new T.MeshBasicMaterial({map:art.room,color:0xebedff}),0,0,-1180)
    this.room.renderOrder=-10
    const geo=new T.PlaneGeometry(1.5,1,116,82)
    const pos=geo.getAttribute('position')
    // An elliptic skull cap, cheeks, neck, side locks and shoulders.
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), y=.5-pos.getY(i)
      const bulge=(cx:number,cy:number,a:number,b:number)=>Math.exp(-(((x-cx)/a)**2+((y-cy)/b)**2))
      const skull=.158*bulge(-.012,.297,.223,.225)
      const face=.037*bulge(.02,.39,.103,.086)
      const neck=.044*bulge(.012,.556,.091,.135)
      const shoulder=.089*bulge(.016,.781,.33,.209)
      const hair=.043*bulge(-.21,.525,.083,.31)+.05*bulge(.234,.538,.084,.29)
      const rounded=skull+face+neck+shoulder+hair-.138-Math.abs(x)*.125
      // Shared rigid relief for rest and all cels, with an unscaled plane
      // around all tracked mouth locations. The crown recedes from the lens.
      const lips=T.MathUtils.smoothstep(y,.32,.398)*(1-T.MathUtils.smoothstep(y,.50,.61))*
        (1-T.MathUtils.smoothstep(Math.abs(x),.227,.30))
      pos.setZ(i,rounded*(1-lips))
    }
    const overlap=canvasMap(1536,1024,ctx=>{
      ctx.fillStyle='#fff'
      // Only the apron and the two white shoulder straps sit in front.
      ctx.fill(new Path2D('M535 536 Q545 510 615 534 L735 602 L910 557 Q1024 489 1032 550 L1027 577 Q1011 603 1004 592 Q1028 618 1012 651 Q998 650 995 661 Q1021 688 1014 716 L1002 743 Q1017 767 1007 793 Q1012 840 970 884 L942 951 L616 958 Q606 898 591 852 Q580 808 592 771 Q576 750 588 736 Q568 711 590 681 Q570 650 599 634 Q556 630 590 580 Q553 582 565 544 Z'))
    })
    this.portrait=add(this.root,geo,new T.ShaderMaterial({
      transparent:true, uniforms:{referenceEye:{value:new T.Vector3()},reel:{value:art.host},cel:{value:0},seam:{value:0},lipCentre:{value:new T.Vector2()},photo:{value:art.host},under:{value:art.under},overlap:{value:overlap},laceDepth:{value:1},hands:{value:new T.Vector2()},lids:{value:art.lids},blink:{value:0},light:{value:0},lips:{value:art.lips},phonemes:{value:art.phonemes},mouth:{value:0}},
      vertexShader:vertex,fragmentShader:fragment
    }))
    this.rear.material.uniforms.hands=this.portrait.material.uniforms.hands
    this.portrait.renderOrder=-3
    const apron=add(this.root,geo,new T.ShaderMaterial({
      transparent:true,uniforms:this.portrait.material.uniforms,defines:{APRON:1},
      vertexShader:vertex,fragmentShader:fragment
    }))
    apron.renderOrder=-2
    const dust=new T.BufferGeometry()
    const coords=[],seeds=[]
    for(let i=0;i<90;i++) {
      const side=this.seed()>.5?1:-1
      coords.push(side*(100+this.seed()*620),this.seed()*440-155,-this.seed()*730-75)
      seeds.push(this.seed()*PI*2)
    }
    dust.setAttribute('position',new T.Float32BufferAttribute(coords,3))
    dust.setAttribute('seed',new T.Float32BufferAttribute(seeds,1))
    this.particles=new T.Points(dust,new T.ShaderMaterial({
      uniforms:{t:{value:0}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`
        uniform float t;
        attribute float seed;
        varying float f;
        void main(){
          vec3 p=position;
          float x=seed*7.+t*.18;
          p.y+=13.*sin(x);
          p.x+=7.*cos(x+t*.041);
          f=.19+.18*sin(seed*23.+t*.8);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          gl_PointSize=1.9+5.*abs(sin(seed*83.));
        }`,
      fragmentShader:`
        varying float f;
        void main(){
          float a=clamp(1.-2.*length(gl_PointCoord-.5),0.,1.);
          gl_FragColor=vec4(.85,.87,1.,f*a*a);
        }`
    }))
    parent.add(this.particles)
  }

  resize(height:number,width:number,eyeY:number,distance:number,portrait:boolean) {
    const depth=BODY_DEPTH
    const k=(distance+depth)/distance
    const size=FIGURE
    const rearHeight=PORTRAIT_HEIGHT*1.087
    this.profile.scale.setScalar(rearHeight*k)
    this.profile.position.set(rearHeight*.071*k,24*k,-depth)
    this.back.scale.setScalar(rearHeight*k)
    this.back.position.set(rearHeight*.14*k,20*k,-depth)
    this.rear.material.uniforms.bowDepth.value=14/(14-.009)*(1-.009/(distance*.001+.064))
    this.portrait.material.uniforms.laceDepth.value=14/(14-.009)*(1-.009/(distance*.001+.104))
    this.root.scale.setScalar(size)
    this.home=39*k
    this.depth=-depth
    this.root.position.set(0,this.home,-depth)
    this.eye.set(0,eyeY,distance)
    const phone=width/height<.87
    const map=this.backdrops[+phone]
    this.room.material.map=map
    const img=map.image as HTMLImageElement
    const ratio=img.naturalWidth/img.naturalHeight
    const fill=Math.max(height,width/ratio)*1.045
    const bg=(distance+1180)/distance
    const shift=!phone&&portrait?Math.min(width*.099,(fill*ratio-width)*.46):0
    this.room.scale.set(fill*ratio*bg,fill*bg,1)
    this.room.position.set(shift*bg,eyeY+(fill-height)*.15*bg,-1180)
  }

  setTurned(turn:number,dt:number,still:boolean,guide?:Turn|null) {
    const explicit=!!guide
    if(guide){
      turn=guide.take==='away'?1:0
      this.turning=0
      this.target=null
    }else if(turn!==this.turned){
      this.target=turn===1&&this.turned===0?'away':turn===0&&this.turned===1?'home':null
      this.turning=still?0:this.target?.51:.235
    }
    this.back.scale.x=Math.abs(this.back.scale.x)*(turn||1)
    this.back.position.x=Math.abs(this.back.position.x)*(turn||1)
    this.profile.scale.x=Math.abs(this.profile.scale.x)*(turn||this.turned||1)
    this.turned=turn
    this.turning=Math.max(0,this.turning-dt)
    const roll=guide??(this.target&&this.turning>0?{take:this.target,progress:1-this.turning/.51}:null)
    const drawing=roll&&!still?this.motion.shoulderTurn(roll):null
    this.inFlight=!!drawing||this.turning>0
    this.profile.visible=!roll&&this.turning>0
    this.profile.rotation.y=(turn?1:-1)*(this.turning*1.18-.15)
    this.root.visible=!turn&&!this.turning
    this.back.visible=!!turn&&!this.turning
    if(drawing){
      const u=this.portrait.material.uniforms
      u.cel.value=1
      u.reel.value=drawing
      u.blink.value=u.mouth.value=0
      this.root.visible=true
      this.back.visible=false
    }else if(roll){
      // If the first decoded cel is late, keep the previous pose instead
      // of flashing a profile for one frame. Still mode switches at halfway.
      const last=explicit&&still&&roll.progress>=.5
      this.back.visible=roll.take==='away'?last:!last
      this.root.visible=!this.back.visible
    }
    const rig=this.profile.visible?this.profile:this.back.visible?this.back:this.root
    const paint=this.profile.visible?this.profile:this.back.visible?this.rear:this.portrait
    rig.updateMatrix()
    paint.material.uniforms.referenceEye.value.copy(this.eye).applyMatrix4(this.inverse.copy(rig.matrix).invert())
  }
  animate(t:number,still:boolean,playing:boolean,pan:number,lips:LipPose|null) {
    const u=this.portrait.material.uniforms
    const elapsed=t-this.nextBlink
    let b=0
    if(elapsed<0) b=0
    else if(elapsed<this.blinkDuration) {
      const phase=Math.min(1,elapsed/this.closing,(this.blinkDuration-elapsed)/this.opening)
      b=this.half*T.MathUtils.smoothstep(phase,0,1)
    } else {
      this.nextBlink=t+2.9+this.seed()*5.7
      const settle=this.seed()
      this.half=playing&&settle<.16?.56:1
      this.closing=playing&&settle<.33?.31+.17*this.seed():.082+.035*this.seed()
      this.opening=this.closing*1.43
      const pause=playing&&settle<.33?.34+this.seed()*.89:.025+.032*this.seed()
      this.blinkDuration=this.closing+pause+this.opening
    }
    u.blink.value=still?0:b
    u.mouth.value=0
    u.photo.value=this.art.host
    u.reel.value=this.art.host
    u.cel.value=0
    u.seam.value=0
    this.root.userData.seam=0
    this.rear.material.uniforms.blink.value=still?0:b
    u.light.value=still?0:.5+.35*Math.sin(t*.72)
    const breath=still?0:Math.sin(t*1.32+.15*Math.sin(t*.54))
    const drift=still?0:Math.sin(.273*t+.5*Math.sin(.61*t))
    const glance=still?0:(this.closing>.22?b*.37:0)+.63*Math.max(0,Math.sin(.41*t-.81))**4
    this.back.rotation.z=still?0:.015*Math.sin(t*.711)
    this.back.rotation.y=still?0:.022*Math.sin(t*.562)
    this.back.rotation.x=breath*.012
    const root=this.root
    root.position.set(still?0:1.56*Math.sin(t*.624)+4.7*drift,this.home+1.25*breath-2.7*glance,this.depth+.91*breath+4.3*glance)
    root.rotation.set(-.006*breath+.012*glance,still?0:.012*Math.sin(t*.527)+.019*pan-.023*drift,still?0:.012*Math.cos(t*.57)+.024*pan+.023*drift,'YXZ')
    if(lips){
      const take=sequences[lips.take]
      const cel=lips.cel
      const end=take.points.length-1
      const rest=cel===0&&take.start===0||cel===end&&take.end===0
      const near=cel===0&&take.start!==0||cel===end&&take.end!==0
      const pic=this.motion.sample(lips.take,cel)
      if(!rest){
        const side=lips.side<0?0:1
        const [cx,cy]=take.points[cel]
        this.lip.set((cx-768)/1024,(512-cy)/1024,0)
        u.seam.value=(cx-791)*.44
        root.userData.seam=u.seam.value/1024
        u.blink.value=0
        if(pic){
          u.reel.value=pic
          u.cel.value=1
        }else if(near||lips.reach>.54){
          u.photo.value=this.motion.near[side]
          u.lips.value=this.motion.breath[side]
          u.lipCentre.value.set(side?966:618,465)
          const kiss=ids[lips.tool]==='kiss',tongue=ids[lips.tool]==='mouth'
          const opening=lips.opening
          if(!still){
            u.mouth.value=kiss?(lips.pressure>.105?2:opening>.55?4:opening>.205?3:0):
              tongue?(opening>.515?1:opening>.3?4:opening>.18?3:0):
              opening>.34?1:opening>.205?3:0
          }
        }
        this.pivot.copy(this.lip).multiply(root.scale).applyQuaternion(root.quaternion)
        root.position.fromArray(lips.xyz).sub(this.pivot)
      }
    }
    ;(this.particles.material as T.ShaderMaterial).uniforms.t.value=still?0:t
  }
}
