import * as T from 'three'
import type {Pose} from '../engine/models.ts'
import {clamp} from '../engine/models.ts'
import {add,group,mat,cylinder,disk,PI,tube} from './helpers.ts'

const gold=mat(0xe8b671,.61,.21)
const rim=mat(0xfffaff,.19,.16,{transparent:true,opacity:.82,depthWrite:false})
const glass=mat(0xe9f5ff,.06,.09,{transparent:true,opacity:.26,depthWrite:false})
function drop(root:T.Group,m:T.Material,x:number,y:number,z:number,r:number) {
  return add(root,new T.SphereGeometry(r,20,12),m,x,y,z)
}

// A liquid surface defined in gravity coordinates. Turning the glass leaves
// the free surface level apart from the inertial tilt of the mobile mass.
function fill(parent:T.Group,r:number,shade:number) {
  const shader=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{
      tint:{value:new T.Color(shade)},height:{value:.3},incline:{value:0}
    },
    vertexShader:`
      varying vec3 n; varying vec3 sphere;
      void main() {
        n=normalMatrix*normal;
        sphere=normalize(n);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n; varying vec3 sphere;
      uniform vec3 tint; uniform float height; uniform float incline;
      void main() {
        vec3 N=normalize(n);
        float level=sphere.y-incline*sphere.x-height;
        float line=1.-smoothstep(.0,.043,abs(level));
        float liquid=1.-smoothstep(-.016,.016,level);
        float edge=pow(1.-abs(N.z),2.);
        float light=pow(max(0.,dot(N,normalize(vec3(-.48,.57,.72)))),65.);
        vec3 color=tint*(.56-.23*N.y)+.25*edge+line*.48+light*.7;
        gl_FragColor=vec4(color,.13+.52*liquid+.19*line+.15*edge);
        #include <colorspace_fragment>
      }`
  })
  const mesh=add(parent,new T.SphereGeometry(r,54,34),shader)
  mesh.renderOrder=1
  return shader.uniforms
}

export function sakura(root:T.Group) {
  const bottle=group(root)
  bottle.rotation.z=PI*.5
  add(bottle,new T.SphereGeometry(20.1,56,34),glass).renderOrder=2
  const fluid=fill(bottle,19.6,0xff8fa9)
  cylinder(bottle,6.8,12,glass,0,22)
  cylinder(bottle,5.3,7,mat(0xad6946,.03,.46),0,29,6.4)
  cylinder(bottle,7.4,2.5,gold,0,25)
  for(const s of [-1,1])tube(bottle,mat(0xc65371,.09,.35),[[0,23,8],[8*s,27,6],[10*s,22,6],[0,23,8],[s*11,15,6]],1)
  const petals=group(bottle)
  const flower=mat(0xffeffe,.02,.48)
  for(let k=0;k<6;k++){
    const f=group(petals)
    for(let j=0;j<5;j++){
      const a=j*PI*.4
      const lobe=drop(f,flower,2*Math.cos(a),2*Math.sin(a),0,1.87)
      lobe.scale.set(1,.71,.38)
      lobe.rotation.z=a
    }
    drop(f,gold,0,0,.45,1.16)
  }
  const bubbles=Array.from({length:4},()=>drop(petals,rim,0,0,0,1.25))
  return (p:Pose)=>{
    const turn=p.air?p.turn:0
    fluid.incline.value=p.slosh*.55+p.flow*.085
    fluid.height.value=p.air?(p.fill-.5)*1.52:.36
    petals.rotation.z=-turn
    for(let i=0;i<6;i++) {
      const a=i*2.31+p.beads*.25+turn*.36
      const f=petals.children[i]
      f.position.set(11.1*Math.sin(a),-5.6+2.3*(i-2.5)+p.slosh*3+2*Math.cos(a*1.46),11.1*Math.cos(a))
      f.rotation.set(.5*Math.sin(a),a*.61,a)
    }
    bubbles.forEach((b,i)=>{
      const f=(p.beads-i+4)%4*.25
      b.visible=p.flow>.019&&f<.78
      b.position.set(4*Math.cos(i*8+f*6),-12+25*f,13)
      b.scale.setScalar(.6+1.16*Math.sin(f*PI))
    })
  }
}

export function hourglass(root:T.Group){
  const stem=group(root)
  stem.rotation.z=PI*.5
  // A fixed thumb wheel turns the two chambers about a transverse pin.
  const bar=cylinder(stem,1.8,18,gold,-10,0,8)
  bar.rotation.z=PI*.5
  disk(stem,3.5,3,gold,-19,0,8)
  const body=group(stem)
  const panes=[-1,1].map(s=>{
    const chamber=group(body,0,s*15,0)
    const water=fill(chamber,12.05,0x53c0ff)
    add(chamber,new T.SphereGeometry(12.6,42,26),glass).renderOrder=2
    cylinder(body,9.4,2,gold,0,s*26)
    return water
  })
  cylinder(body,4.1,9,glass)
  cylinder(body,4.45,2.5,gold)
  for(const s of [-1,1])cylinder(body,.65,51,gold,s*12.4,0,-2)
  const stream=Array.from({length:6},()=>drop(body,mat(0x7cd9ff,.1,.16),0,0,0,1))
  return (p:Pose)=>{
    body.rotation.z=p.turn
    const dir=Math.cos(p.turn)>0?-1:1
    panes.forEach((u,i)=>{
      u.height.value=(i?p.fill-.5:.5-p.fill)*1.62-.21
      u.incline.value=.24*p.slosh
    })
    stream.forEach((b,i)=>{
      const t=(p.beads+6-i)%6/6
      b.visible=p.flow>.034
      b.position.set(Math.sin(PI*t*3)*.8,(t-.5)*27*dir,1.5)
      b.scale.set(1,1.57,1).multiplyScalar((.54+.7*p.flow)*(.4+Math.sin(t*PI)))
    })
  }
}

export function pouch(root:T.Group){
  const g=group(root)
  g.rotation.z=PI*.5
  // Deform a single closed surface around a fixed neck. Compression along
  // one principal axis displaces water along the other two axes.
  const skin=new T.ShaderMaterial({
    uniforms:{sway:{value:0}},
    vertexShader:`
      varying vec3 N; varying vec3 v;
      void main(){
        N=normalMatrix*normal;v=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 N; varying vec3 v;
      uniform float sway;
      void main(){
        vec3 n=normalize(N);
        float f=pow(1.-abs(n.z),2.35);
        float l=smoothstep(-.8,.82,n.y-.26*n.x);
        float level=v.y-12.-v.x*sway*.68;
        vec3 c=mix(vec3(.28,.37,.64),vec3(.93,.90,.86),l*.84+.13);
        c=mix(c,vec3(.89,.78,.98),.18+.10*n.x);
        c+=.037*smoothstep(0.,1.,level)+vec3(.14,.18,.27)*f;
        c+=.019*exp(-abs(level)*.91);
        c+=.46*pow(max(0.,dot(n,normalize(vec3(-.45,.56,.73)))),56.);
        c+=.18*pow(max(0.,dot(n,normalize(vec3(.65,-.47,.55)))),19.);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const sphere=add(g,new T.SphereGeometry(1,58,46),skin)
  const buffer=sphere.geometry.getAttribute('position') as T.BufferAttribute
  const rest=Float32Array.from(buffer.array)
  return (p:Pose)=>{
    const f=p.technique==='squeeze'?p.grip:(p.air?.49*p.grip:clamp(p.flex/16))
    const distortion=clamp(Math.hypot(p.lagX,p.lagY)/8)
    const sx=1-f*.28+.085*distortion,sy=1/Math.sqrt(sx)
    skin.uniforms.sway.value=p.slosh
    for(let i=0;i<buffer.count;i++){
      const x=rest[i*3],y=rest[i*3+1],z=rest[i*3+2]
      const free=clamp(.59+.43*x-.19*y)
      const power=3.96-1.27*distortion-f*.38
      const radius=(Math.abs(x)**power+Math.abs(y)**power+Math.abs(z)**power)**(-1/power)
      const puff=.93+.09*free
      const squeeze=Math.max(0,-.86*x+.48*y)**5
      const edge=(x*radius+1)*20.4*sx*puff-20.4
      buffer.setXYZ(i,edge+free*p.lagX*1.6+1.4*squeeze,
        y*18.3*sy*radius+free*(p.lagY*1.62-3.6*f)-squeeze*1.25,
        16.1*sy*z*radius*(1-.17*squeeze))
    }
    buffer.needsUpdate=true
    sphere.geometry.computeVertexNormals()

  }
}
