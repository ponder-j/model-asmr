import * as T from 'three'
import { add, group, PI } from './helpers.ts'
import {clamp, position, smooth} from '../engine/models.ts'
import type {Frame,Vec3} from '../engine/models.ts'

// Orthographic cross sections of the painted flukes. Coordinates are on the
// 1774 x 887 sheet, from the left tip to the central caudal peduncle.
const upper=[15,48,81,106,126,143,158,170,179,186,190,192,192,192,193,194,197,201,206,213,221,232,244,259,277,298,323,353,387,413,415]
const lower=[24,163,224,269,305,336,364,390,414,435,453,468,481,491,499,505,509,512,514,516,520,525,534,546,563,586,621,692,692,692,692]
function heightAt(profile:number[],x:number) {
  const idx=clamp((x-8)/30,0,29.999)
  const i=idx|0,f=idx-i
  return profile[i]+f*(profile[i+1]-profile[i])
}
function caudal(texture:T.Texture) {
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{art:{value:texture}},
    vertexShader:`
      varying vec2 p;
      varying vec3 n;
      void main() {
        p=uv;n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec3 n;
      uniform sampler2D art;
      void main() {
        vec4 paint=texture2D(art,p);
        if(paint.a<.29)discard;
        vec3 N=normalize(n);
        vec3 shade=vec3(.71,.76,.85)+.21*abs(N.z);
        vec3 c=paint.rgb*shade;
        c+=vec3(.029,.08,.18)*pow(1.-abs(N.z),3.2);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  return mat
}
function peduncle(art:T.Texture) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{art:{value:art}},
    vertexShader:`varying vec2 p; varying vec3 n;
    void main(){p=uv;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D art; varying vec2 p; varying vec3 n;
    float hash(vec2 a){return fract(sin(dot(a,vec2(71.8,42.35)))*85425.18);}
    void main(){
      vec3 N=normalize(n);
      float t=p.x, a=p.y*6.283185;
      float side=cos(a+.49+.19*sin(t*6.));
      float light=.5-.5*sin(a+.47+sin(t*3.)*.33);
      vec3 c=mix(vec3(.014,.020,.096),vec3(.06,.128,.46),light);
      c+=vec3(.019,.057,.165)*pow(light,38.);
      float streak=pow(max(0.,sin(-a+1.12+t*.73+.16*sin(t*4.))),64.);
      c+=vec3(.041,.075,.132)*streak;
      float marking=side+.19*t+.024*sin(t*49.)+.016*cos(a*29.);
      c=mix(c,vec3(.39,.62,.95),smoothstep(.82,.88,marking));
      c=mix(c,vec3(.79,.81,1.),smoothstep(.91,1.03,marking));
      vec2 u=vec2(t*57.,p.y*34.);
      vec2 b=floor(u);
      vec2 f=fract(u)-.5+.45*(vec2(hash(b),hash(b+7.))-.5);
      f.y*=1.14;
      c+=vec3(.23,.44,.79)*(1.-smoothstep(.03,.21*hash(b+51.)+.05,length(f)))*smoothstep(.24,.84,side);
      vec3 painted=texture2D(art,vec2(.5+.041*cos(a),.042+.20*t)).rgb;
      c=mix(c,painted,.28+.72*smoothstep(.79,1.,p.x));
      c+=vec3(.087,.19,.39)*pow(1.-abs(N.z),3.8);
      c+=vec3(.078,.115,.23)*pow(max(dot(N,normalize(vec3(-.45,.61,1.))),0.),21.);
      c*=.77+.16*abs(N.z);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  })
}
function shell(u:number,v:number) {
  const geo=new T.PlaneGeometry(1,1,u,v)
  const attr=geo.getAttribute('position') as T.BufferAttribute
  attr.setUsage(T.DynamicDrawUsage)
  return geo
}

export class Whale {
  root:T.Group
  private shaft=shell(56,30)
  private fin=shell(88,28)
  private tip:Vec3=[0,0,0]
  private curve=new T.CubicBezierCurve3()
  private normal=new T.Vector3()
  private side=new T.Vector3()
  private axis=new T.Vector3()
  private mid=new T.Vector3()
  private direction=new T.Vector3()
  private centre=new T.Vector3()
  private base=new T.Vector3()
  constructor(parent:T.Object3D,art:T.Texture) {
    this.root=group(parent)
    add(this.root,this.shaft,peduncle(art)).frustumCulled=false
    add(this.root,this.fin,caudal(art)).frustumCulled=false
    this.root.visible=false
  }

  update(p:Frame['tail'],time:number,back:T.Group|null) {
    this.root.visible=!!p
    if(!p)return
    this.root.scale.x=p.side
    position(this.tip,1,p.u,p.v,p.w-16+Math.min(p.flex*.45,4))
    const sweep=p.swap
    const fold=smooth((sweep-.31)/.63)
    const x=this.tip[0]+12*sweep-p.force*9
    const y=this.tip[1]
    const z=this.tip[2]-85*sweep
    const roll=(.92+.115*Math.sin(time*1.13)+.008*p.sway+.078*p.lean)*(1-sweep)
    const ca=Math.cos(roll),sa=Math.sin(roll)
    this.side.set(ca,sa,-.04).normalize()
    this.axis.set(-sa,ca,-.147).normalize()
    this.normal.crossVectors(this.side,this.axis).normalize()
    const span=83, length=63.4
    this.centre.set(x,y,z).addScaledVector(this.side,span).addScaledVector(this.axis,-length)
    const origin=this.centre
    const tipBend=(.88*p.curve+.58*p.sway)*(1-fold)
    if(back) {
      this.base.set(.013,-.275,.082)
      back.localToWorld(this.base).multiplyScalar(1000)
      this.base.x*=p.side
    } else this.base.set(54,-179,-260)
    // Follow the seated waist down behind the desk during an ear change.
    // Both branches use the same neutral path in world space. A side
    // switch can only mirror the hidden flukes, never the visible root.
    const out=1-fold
    origin.x+=(this.base.x-origin.x)*fold
    origin.y+=(this.base.y-154-origin.y)*sweep
    origin.z+=(this.base.z-102-origin.z)*fold
    this.curve.v0.copy(this.base)
    const lift=-147+(y-174*sweep)*.14
    this.curve.v1.set(this.base.x+(115+14*Math.sin(time*.82))*out,
      lift+(this.base.y-58-lift)*fold,(back?-106:-195)*out+(this.base.z-45)*fold)
    this.curve.v2.copy(origin).addScaledVector(this.axis,-126*out)
    this.curve.v2.y+=59*fold
    this.curve.v2.z=origin.z-52*out+18*fold
    this.curve.v3.copy(origin).addScaledVector(this.axis,12)
    const body=this.shaft.getAttribute('position') as T.BufferAttribute
    this.curve.updateArcLengths()
    for(let i=0;i<=56;i++) {
      const f=i/56
      this.curve.getPoint(f,this.mid)
      this.curve.getTangent(f,this.direction)
      const up=this.direction
      const r=8.05+16.2*Math.pow(1-f,1.08)+3*Math.sin(f*PI)
      const thin=(1-smooth((f-.96)/.04)*.34)
      const right=this.normal.set(up.y,-up.x,0).normalize()
      const front=this.axis.crossVectors(right,up).normalize()
      for(let j=0;j<=30;j++){
        const theta=2*PI*j/30
        const vr=r*Math.cos(theta)*thin, vf=r*.67*Math.sin(theta)*thin
        body.setXYZ(j*57+i,this.mid.x+right.x*vr+front.x*vf,this.mid.y+right.y*vr+front.y*vf,this.mid.z+right.z*vr+front.z*vf)
      }
    }
    body.needsUpdate=true
    this.shaft.computeVertexNormals()

    this.axis.set(-sa,ca,-.147).normalize()
    this.normal.crossVectors(this.side,this.axis).normalize()
    const surface=this.fin.getAttribute('position') as T.BufferAttribute
    const uv=this.fin.getAttribute('uv') as T.BufferAttribute
    for(let i=0;i<=88;i++) {
      const u=(i-44)/44
      const r=Math.abs(u)
      const pixel=8+(1-r)*879
      const top=heightAt(upper,pixel),bottom=heightAt(lower,pixel)
      const thickness=Math.min(10,(bottom-top)*.025)*(1.15-.47*r)
      const bend=tipBend*Math.sin((u+1)*2.4)*(.43+.57*r)
      for(let j=0;j<=28;j++) {
        const theta=PI*2*j/28
        const py=top+(bottom-top)*(.5-.5*Math.cos(theta))
        const a=u*span, b=(692-py)*.094+bend
        const h=Math.sin(theta)*thickness-4*Math.sin(PI*r)+tipBend*(u+1)*.49
        uv.setXY(j*89+i,(u<0?pixel:1774-pixel)/1774,1-py/887)
        surface.setXYZ(j*89+i,origin.x+this.side.x*a+this.axis.x*b+this.normal.x*h,
          origin.y+this.side.y*a+this.axis.y*b+this.normal.y*h,origin.z+this.side.z*a+this.axis.z*b+this.normal.z*h)
      }
    }
    uv.needsUpdate=true
    surface.needsUpdate=true
    this.fin.computeVertexNormals()
  }
}
