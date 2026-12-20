import * as T from 'three'
import {add,group,mat} from './helpers.ts'
import {clamp,type Side} from '../engine/models.ts'

// Stations measured along the humerus, in millimetres from the ball of
// the shoulder. The last three numbers describe a row on the 1024 x 1536
// diffuse map. The muscle, sleeve, gathers and elbow share one solid mesh.
const sections=[
  [-31,.35,65,510,13],[-30,6,75,510,51],[-27,12,92,510,78],
  [-22,17.5,119,510,107],[-15,22,164,510,134],[-8,25,211,510,153],
  [0,26.5,263,510,162],[7,26.8,306,509,163],[16,25.1,360,507,151],
  [23,23.6,405,507,144],[29,23.4,445,507,138],
  [31,25.5,458,510,151],[34,29.2,478,510,176],[38,30.7,498,510,181],
  [42,27.8,518,510,164],[43.8,26.7,528,510,157],
  [48,31.6,552,511,181],[54,36.2,585,511,207],
  [61,40.2,630,511,235],[68,42.2,670,511,252],
  [74,42.5,711,511,259],[81,41,752,511,249],
  [88,37.5,798,510,230],[94,33,837,510,199],
  [97,29.6,860,510,176],[100,31,883,510,181],
  [104,33.8,910,509,198],[107,34,921,509,202],
  [109,32.9,934,506,186],[112,26,954,502,160],
  [113,22,972,501,129],[121,21.7,1013,501,123],
  [134,21.4,1090,501,115],[147,21.7,1164,501,105],
  [154,22.2,1207,500,101],[165,23,1273,498,103],
  [171,22,1305,499,103],[176,21,1343,499,107],
  [184,18.5,1406,499,107],[191,14,1454,499,79],
  [195,8,1480,499,43],[197,.3,1489,499,9]
]
const facets=48
const step=facets+1
const radial=Array.from({length:step},(_,i)=>{
  const phi=i*Math.PI*2/facets
  return {c:Math.cos(phi),s:Math.sin(phi),phi}
})

export class Humerus {
  private mesh:T.Mesh<T.PlaneGeometry,T.ShaderMaterial>
  private badge:T.Group
  private basis=new T.Matrix4()
  private up=new T.Vector3()
  private axis=new T.Vector3()
  private width=new T.Vector3()
  private outward=new T.Vector3()
  private centre=new T.Vector3()
  private face=new T.Vector3()
  private n=new T.Vector3()
  readonly pin=new T.Vector3()
  readonly crest=new T.Vector3()
  readonly hem=new T.Vector3()
  constructor(parent:T.Group,texture:T.Texture,side:Side){
    const geo=new T.PlaneGeometry(1,1,facets,sections.length-1)
    const uv=geo.getAttribute('uv') as T.BufferAttribute
    for(const [i,station] of sections.entries()){
      const [, ,row,cx,span]=station
      for(const [j,{c}]of radial.entries()){
        const x=cx+c*span
        uv.setXY(i*step+j,x/1024,1-row/1536)
      }
    }
    for(const k of ['position','normal']){
      const attribute=geo.getAttribute(k) as T.BufferAttribute
      attribute.setUsage(T.DynamicDrawUsage)
    }
    this.badge=group(parent)
    const gold=mat(0xffc576,.39,.32,{emissive:0x663615,emissiveIntensity:.25})
    const pin=group(this.badge)
    pin.rotation.z=.13
    add(pin,new T.CapsuleGeometry(1.42,14.8,6,16),gold,0,-1.25,0)
    add(pin,new T.CapsuleGeometry(1.36,11.4,6,16),gold,0,.59,.09).rotation.z=Math.PI/2
    const fabric=new T.ShaderMaterial({
      uniforms:{map:{value:texture},side:{value:side}},
      side:T.DoubleSide,
      vertexShader:`
        varying vec2 tex;
        varying vec3 n;
        varying vec3 eye;
        void main(){
          vec4 q=modelViewMatrix*vec4(position,1.);
          tex=uv; n=normalMatrix*normal; eye=-q.xyz;
          gl_Position=projectionMatrix*q;
        }`,
      fragmentShader:`
        uniform sampler2D map;
        uniform float side;
        varying vec2 tex;
        varying vec3 n;
        varying vec3 eye;
        void main(){
          vec4 ink=texture2D(map,tex);
          float py=(1.-tex.y)*1536.;
          float cloth=smoothstep(438.,469.,py);
          vec3 N=normalize(n);
          float edge=1.-clamp(dot(N,normalize(eye)),0.,1.);
          float rim=pow(edge,2.55);
          float diffuse=.92+.115*dot(N,normalize(vec3(-.12,.61,.72)));
          vec3 edgeColor=side<0.?vec3(.057,.143,.44):vec3(.20,.087,.42);
          vec3 c=ink.rgb*mix(vec3(1.04,.91,.98),vec3(.78,.77,1.02),cloth)*diffuse;
          c*=1.-.18*smoothstep(840.,1320.,py);
          // Soft contact shadows from the seam and pin, in sleeve space.
          vec2 at=(vec2(tex.x,1.-tex.y)*vec2(1024.,1536.)-vec2(511.,709.))*.16;
          float vertical=length(at-vec2(0.,clamp(at.y,-6.,9.)));
          float horizontal=length(at-vec2(clamp(at.x,-6.,6.),0.));
          c*=.57+.43*smoothstep(.3,4.75,min(vertical,horizontal));
          c*=.78+.22*(1.-smoothstep(375.,437.,py))+.22*smoothstep(442.,474.,py);
          c*=1.-.23*(1.-cloth)*smoothstep(.53,.635,tex.x);
          if(side>0.)c+=vec3(.022,.005,.027)*cloth*rim;
          c+=edgeColor*rim*mix(.29,.53,cloth);
          c=mix(c,mix(vec3(.33,.12,.13),vec3(.008,.007,.04),cloth),smoothstep(.74,.995,edge)*.74);
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`
    })
    this.mesh=add(parent,geo,fabric)
    this.mesh.frustumCulled=false
  }
  update(pivot:T.Vector3,elbow:T.Vector3,collar:T.Vector3,roll:number,fold:number){
    const {axis,width,outward,centre,face,n}=this
    axis.subVectors(elbow,pivot).normalize()
    // Expressed in the reflected arm frame. A transported lateral axis
    // keeps the folds and the brooch on the anterior side of the bone.
    face.set(-pivot.x,28-pivot.y,755-pivot.z).normalize()
    width.crossVectors(face,axis)
    if(width.lengthSq()<.001)width.set(1,0,0)
    width.normalize().applyAxisAngle(axis,roll)
    outward.crossVectors(axis,width).normalize()
    const pos=this.mesh.geometry.getAttribute('position') as T.BufferAttribute
    const normals=this.mesh.geometry.getAttribute('normal') as T.BufferAttribute
    for(let i=0;i<sections.length;i++){
      const [s,r]=sections[i]
      const prev=sections[Math.max(0,i-1)],next=sections[Math.min(sections.length-1,i+1)]
      const slope=(next[1]-prev[1])/(next[0]-prev[0])
      const gather=Math.exp(-(((s-38)/6.5)**2))+Math.exp(-(((s-104)/7.8)**2))
      const pinch=Math.exp(-(((s-157)/17)**2))*fold
      centre.copy(pivot).addScaledVector(axis,s)
      // Only the inner part of the deltoid inserts under the collar.
      // The cap and lower edge are both transported with the upper bone.
      const shoulder=clamp((29-s)/60)
      if(s<29)centre.lerp(collar,.50*shoulder**2)
      if(s===0)this.crest.copy(centre)
      if(s===74){
        this.pin.copy(centre).addScaledVector(outward,r*.862+1.08)
        this.badge.position.copy(this.pin)
        this.badge.quaternion.setFromRotationMatrix(this.basis.makeBasis(width,this.up.copy(axis).negate(),outward))
      }
      if(s===107)this.hem.copy(centre)
      for(let j=0;j<step;j++){
        const {c,s:z,phi}=radial[j],ix=i*step+j
        const crease=.038*gather*Math.cos(9*phi+s*.146)+.035*pinch*Math.sin(s*.41+3*c)
        const radius=r*(1+crease)
        const depth=s<30?.875:.862
        const ax=radius*c,az=radius*z*depth
        pos.setXYZ(ix,centre.x+width.x*ax+outward.x*az,
          centre.y+width.y*ax+outward.y*az,centre.z+width.z*ax+outward.z*az)
        n.copy(width).multiplyScalar(c).addScaledVector(outward,z/depth).addScaledVector(axis,-slope).normalize()
        normals.setXYZ(ix,n.x,n.y,n.z)
      }
    }
    pos.needsUpdate=normals.needsUpdate=true
  }
}
