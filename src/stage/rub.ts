import * as T from 'three'
import {handSurface,fingertipPositions,palmBreadth} from './hand-surface.ts'
import {add,group} from './helpers.ts'
import {clamp,type Pose,type Side} from '../engine/models.ts'

// Rubbing uses a moving contact plane. Cupping uses independent hinges
// against the two ears on the same mesh. +X runs from the index to
// little finger, +Y follows the stroke and +Z leaves the contact patch.
// Negative world-X reflection is already applied by Arm for the other hand.
export type RubPlane={centre:T.Vector3,stroke:number,yaw:number,pitch:number,load:number,fan:number}
export function contactPlane(a:Pose,b:Pose):RubPlane|undefined{
  if(!a.paired||!b.paired||a.technique!=='rub'||b.technique!=='rub')return
  const centre=new T.Vector3().fromArray(a.xyz).lerp(new T.Vector3().fromArray(b.xyz),.5)
  const load=clamp(.5*(a.grip+b.grip))
  const stroke=clamp(b.xyz[1]-a.xyz[1],-32,32)
  const yaw=.366-.043*clamp(centre.x/60,-1,1)+.098*clamp(centre.y/33,-.5,1)+.022*Math.sin(a.phase*.085)
  const pitch=.68+.055*clamp((centre.z-72)/36,-1,1)-.132*clamp(centre.y/32,-1,1)
  const fan=.066+.039*(1-load)+.015*Math.cos(.18*a.phase)
  return {centre,stroke,yaw,pitch,load,fan}
}

type Slice=[number,number,number,number,number]
// Loft each rounded cross-section along the long axis of a finger or
// palm. Values per row are height, lateral centre, two radii and depth.
function loft(parent:T.Group,material:T.Material,sections:Slice[],facets=32){
  const v:number[]=[],index:number[]=[],uv:number[]=[]
  for(let i=0;i<sections.length;i++){
    const [h,x,w,d,z]=sections[i]
    for(let j=0;j<facets;j++){
      const phi=j*Math.PI*2/facets
      v.push(x+w*Math.cos(phi),h,z+d*Math.sin(phi))
      uv.push(.5+.5*Math.cos(phi),i/(sections.length-1))
      if(i){
        const a=i*facets+j,b=i*facets+(j+1)%facets
        index.push(a-facets,a,b,b,b-facets,a-facets)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setIndex(index)
  geometry.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.computeVertexNormals()
  return add(parent,geometry,material)
}

function skin(texture:T.Texture){
  return new T.ShaderMaterial({
    uniforms:{paint:{value:texture},toArm:{value:new T.Matrix3()},load:{value:0},slide:{value:0},cupping:{value:false},slope:{value:0}},
    vertexShader:`
      varying vec3 N;
      varying vec3 view;
      varying vec3 p;
      varying vec3 restNormal;
      uniform mat3 toArm;
      uniform float load;
      uniform float slide;
      uniform bool cupping;
      uniform float slope;
      attribute float digit;
      mat2 hinge(float theta){
        float c=cos(theta),s=sin(theta);
        return mat2(c,s,-s,c);
      }
      // All hinge rotations preserve segment length. Apply the outer
      // joint first and take the fingertip along with its parent joint.
      void bend(inout vec3 q,inout vec3 n,vec2 joint,float theta){
        float k=smoothstep(joint.x-2.5,joint.x+2.5,position.y);
        mat2 m=hinge(theta*k);
        q.yz=joint+m*(q.yz-joint);
        n.yz=m*n.yz;
      }
      void fan(inout vec3 q,inout vec3 n,vec2 centre,float theta){
        mat2 m=hinge(theta);
        q.xy=centre+m*(q.xy-centre);
        n.xy=m*n.xy;
      }
      void main(){
        // The entire bare wrist is part of the same manifold. Blend a
        // small joint rotation over the heel of the hand, in millimetres.
        vec3 heel=vec3(0.,-38.,19.);
        float w=1.-smoothstep(-51.,-28.,position.y);
        vec3 q=mix(position,heel+toArm*(position-heel),w);
        vec3 n=normalize(mix(normal,toArm*normal,w));
        p=position;
        float release=1.-load;
        if(digit<3.5){
          // Each finger has its own MCP, PIP and DIP. The little finger
          // is both lower and shorter. Pivot centres follow the painted
          // first two flexion creases, not a single horizontal line.
          bool index=digit<.5,middle=digit>.5&&digit<1.5,ring=digit>1.5&&digit<2.5;
          vec2 base=index?vec2(-12.6,-.8):middle?vec2(-2.,.35):ring?vec2(7.7,-1.6):vec2(16.8,-3.8);
          float pip=index?18.5:middle?21.1:ring?18.9:12.1;
          float dip=index?28.6:middle?31.8:ring?28.8:19.9;
          float along=index?1.:middle?.18:ring?-.32:-1.1;
          float offset=smoothstep(5.5,16.,p.y);
          float curl=(.027+.062*release+.009*(1.+slide*along))*(index?.93:middle?1.:ring?1.07:1.11);
          if(cupping){
            // Four fingers follow the same rounded rim with independent
            // hinges. Preserve a narrow web and a staggered fingertip arc.
            float outside=index?0.:middle?.11:ring?.44:1.;
            bend(q,n,vec2(dip,4.8),-.16-.14*load-.06*outside);
            bend(q,n,vec2(pip,5.4),-.34-.26*load-.09*outside);
            float arch=smoothstep(-7.,8.,p.y);
            mat2 fold=hinge((-slope+.27-.135*load-.08*outside)*arch);
            q.yz=vec2(0.,6.8)+fold*(q.yz-vec2(0.,6.8));
            n.yz=fold*n.yz;
            fan(q,n,base,along*(.012+.015*release)*offset);
          }else{
            bend(q,n,vec2(dip,4.8),-.46*curl);
            bend(q,n,vec2(pip,5.4),-1.68*curl);
            bend(q,n,vec2(base.y,6.8),curl*offset);
            fan(q,n,base,along*(.02+.037*release+.007*slide)*offset);
          }
        }else if(digit>4.5){
          // The thumb has a separate, oblique range of opposition and a
          // single interphalangeal hinge. During rubbing, adduct towards
          // the index and leave a narrow rounded web at the base.
          float web=smoothstep(15.1,23.6,-p.x)*smoothstep(-15.,-3.,p.y);
          bend(q,n,vec2(.52,10.2),cupping?-.39-.12*load:-.208-.023*release);
          bend(q,n,vec2(-8.,9.5),(cupping?-.55-.11*load:-.176)*web);
          fan(q,n,vec2(-16.,-18.),(cupping?-.125-.037*load:-.262+.017*release+.006*slide)*web);
          mat2 oppose=hinge((cupping?.245+.056*load:.068+.026*load)*web);
          q.xz=vec2(-18.,9.)+oppose*(q.xz-vec2(-18.,9.));
          n.xz=oppose*n.xz;
        }
        if(!cupping)q.z=max(.026,q.z);
        restNormal=normal;
        N=normalMatrix*n;
        vec4 v=modelViewMatrix*vec4(q,1.);
        view=-v.xyz;
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:`
      uniform sampler2D paint;
      varying vec3 N;
      varying vec3 view;
      varying vec3 p;
      varying vec3 restNormal;
      void main(){
        vec3 n=normalize(N),v=normalize(view),local=normalize(restNormal);
        float front=clamp(dot(n,v),0.,1.);
        vec2 at=vec2(440.,390.)-p.xy/.122+local.xy*2.4;
        // Keep the illustrated silhouette out of the lateral surface.
        // Here the contour comes from the actual grazing angle.
        float wide=1.-smoothstep(-13.,8.,p.y);
        at.x=mix(at.x,mix(at.x,440.,.057),wide*(1.-smoothstep(16.,21.,-p.x)));
        at.y+=.38*max(0.,p.y-20.);
        // The back and the palm occupy opposite halves of the atlas.
        // Surface normals choose the side, even at oblique camera angles.
        vec2 uv=vec2(at.x/1536.,1.-at.y/1024.);
        vec4 back=texture2D(paint,uv);
        vec4 palm=texture2D(paint,vec2(1.-uv.x-.01,uv.y));
        vec4 ink=local.z>0.?back:palm;
        vec3 neutral=mix(vec3(.958,.657,.583),vec3(.977,.53,.494),.64*smoothstep(12.,40.,p.y));
        float inked=smoothstep(.16,.54,ink.r)*smoothstep(.88,1.,ink.a);
        float face=smoothstep(.11,.65,abs(local.z));
        vec3 c=mix(neutral,ink.rgb,inked*face);
        // Silhouette ink in the painting would otherwise mark the webs
        // twice, once in the atlas and once on the true curved surface.
        float seam=min(abs(at.x-342.),min(abs(at.x-416.),abs(at.x-493.)));
        float webbing=(1.-smoothstep(7.,28.,seam))*smoothstep(228.,354.,at.y)*(1.-smoothstep(363.,440.,at.y));
        c=mix(c,neutral,.72*webbing);
        float edge=pow(1.-front,2.9);
        float key=dot(n,normalize(vec3(-.27,.65,.75)));
        key=mix(key,.185,.62*webbing);
        edge*=1.-.8*webbing;
        float crease=1.-smoothstep(.35,5.7,p.z);
        c*=vec3(1.,.919,.986)*(.87+.191*key);
        c=mix(c,c*vec3(.79,.54,.57),crease*.94);
        c+=vec3(.07,.12,.29)*edge*smoothstep(.39,.92,abs(n.x));
        // The thumbnail follows the thumb's oblique distal phalanx.
        // Place the plate in material coordinates before the joint turns.
        vec2 r=p.xy-vec2(-29.1,7.76);
        vec2 plate=vec2(dot(r,vec2(.91,.414))/3.29,dot(r,vec2(-.414,.91))/3.56);
        float d=dot(plate,plate);
        float shell=smoothstep(.085,.52,local.z)*smoothstep(12.35,14.74,p.z);
        float nail=(1.-smoothstep(.82,1.09,d))*shell;
        vec3 enamel=mix(vec3(.91,.37,.38),vec3(1.,.642,.608),.48+.42*plate.y);
        enamel=mix(enamel,vec3(.58,.17,.137),smoothstep(.57,.97,d)*.64);
        enamel+=vec3(.29)*pow(max(0.,dot(n,normalize(v+vec3(-.23,.67,.63)))),33.);
        c=mix(c,enamel,nail);
        float fold=exp(-((p.y+46.)*(p.y+46.))/46.24);
        c*=mix(vec3(1.),vec3(.78,.66,.79),fold);
        float line=(1.-smoothstep(.035,.27,front))*(1.-.76*webbing);
        c=mix(c,vec3(.24,.063,.083),.78*line);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
}

function sleeve(cuff:T.Group,texture:T.Texture){
  const fabric=new T.ShaderMaterial({
    uniforms:{cloth:{value:texture}},
    vertexShader:`
      varying vec2 p;
      varying vec3 N;
      void main(){
        p=vec2(uv.x,position.y);
        N=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D cloth;
      varying vec2 p;
      varying vec3 N;
      void main(){
        vec3 n=normalize(N);
        float y=404.-p.y*4.15;
        float radius=91.;
        vec2 uv=vec2((898.+(p.x-.5)*radius*1.87)/1312.,1.-y/1199.);
        vec4 print=texture2D(cloth,uv);
        vec3 c=mix(vec3(.38,.31,.52),print.rgb,smoothstep(.08,.68,print.a));
        c*=.78+.22*max(n.z,0.)+.11*n.y;
        c*=mix(.48,1.,smoothstep(-58.,-39.,p.y));
        c=mix(c,vec3(.035,.02,.088),.55*pow(1.-abs(n.z),3.));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  })
  const profile:Slice[]=[
    [-57,0,14,14,0],[-53,0,17,16,0],[-49,0,24,21,0],[-45,0,23,21,0],
    [-40,0,17,17,0],[-38,0,19,18,0],[-28,0,18.6,17.5,0],[-25,0,19,18,0],
    [-23,0,17,17,0],[-16,0,23,20,0],[-12,0,22,19,0],[-10,0,14,13,0],
    [-12.8,0,11,10,0],[-15,0,8,8,0]
  ]
  const mesh=loft(cuff,fabric,profile,64)
  const pos=mesh.geometry.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const t=i%64*Math.PI/32
    const row=Math.floor(i/64)
    if(![2,3,9,10].includes(row))continue
    const f=.054*Math.cos(10*t+.35*row)
    pos.setXYZ(i,pos.getX(i)*(1+f),pos.getY(i)+1.9*Math.sin(9*t+.31*row),pos.getZ(i)*(1+f))
  }
  mesh.geometry.computeVertexNormals()
}

export class PalmRig {
  readonly shape:T.Group
  readonly band:T.Group
  readonly tips=fingertipPositions
  readonly breadth=palmBreadth(handSurface())
  private skin:T.ShaderMaterial
  private axis=new T.Vector3()
  private neutral=new T.Vector3(0,1,-.508).normalize()
  private rotation=new T.Quaternion()
  readonly heel=new T.Vector3(0,-38,19)
  private x=new T.Vector3()
  private y=new T.Vector3()
  private z=new T.Vector3()
  private matrix=new T.Matrix4()
  private side:Side
  constructor(fore:T.Group,base:T.Group,texture:T.Texture,atlas:T.Texture,side:Side){
    this.side=side
    this.shape=group(fore)
    this.band=group(base)
    this.band.visible=false
    sleeve(this.band,texture)
    this.skin=skin(atlas)
    const hand=add(this.shape,handSurface(),this.skin)
    hand.frustumCulled=false
  }

  place(fore:T.Group,plane:RubPlane,grip:T.Vector3,wrist:T.Vector3){
    const {centre,stroke,pitch,yaw,load}=plane,s=this.side
    const sn=Math.sin(yaw),cs=Math.cos(yaw),up=Math.cos(pitch),fwd=Math.sin(pitch)
    this.x.set(s*sn*up,-fwd,cs*up)
    this.y.set(s*sn*fwd,up,cs*fwd)
    this.z.set(-cs,0,s*sn)
    fore.quaternion.setFromRotationMatrix(this.matrix.makeBasis(this.x,this.y,this.z))
    // Let the finger axes differ by a few degrees within the plane.
    // Both palms still slide along its single longitudinal tangent.
    fore.rotateZ(-s*plane.fan)
    // The sounding patch is on the proximal fingers. Moving the wrist
    // backwards along the stroke keeps the fingertips below the face.
    const origin=10+3*clamp(centre.y/15)
    grip.set(-s*centre.x,centre.y,centre.z).addScaledVector(this.y,s*stroke*.5-origin)
    grip.addScaledVector(this.z,-.025+.88*clamp(1-load/.25))
    fore.position.copy(grip)
    wrist.copy(this.heel).applyQuaternion(fore.quaternion).add(grip)
    this.skin.uniforms.cupping.value=false
    this.skin.uniforms.load.value=load
    this.skin.uniforms.slide.value=s*stroke/32
  }
  cup(fore:T.Group,wrist:T.Vector3,elbow:T.Vector3,cuff:T.Vector3,load:number,pitch:number){
    this.skin.uniforms.cupping.value=true
    this.skin.uniforms.load.value=load
    this.skin.uniforms.slope.value=pitch
    this.skin.uniforms.slide.value=0
    this.attach(fore,wrist,elbow,cuff)
  }
  attach(fore:T.Group,wrist:T.Vector3,elbow:T.Vector3,cuff:T.Vector3){
    this.axis.subVectors(wrist,elbow).normalize().applyQuaternion(this.rotation.copy(fore.quaternion).invert())
    this.rotation.setFromUnitVectors(this.neutral,this.axis)
    this.skin.uniforms.toArm.value.setFromMatrix4(this.matrix.makeRotationFromQuaternion(this.rotation))
    this.y.subVectors(wrist,elbow).normalize()
    this.x.set(this.y.y,-this.y.x,0).normalize()
    this.z.crossVectors(this.x,this.y).normalize()
    this.band.position.copy(wrist).addScaledVector(this.y,6.75)
    this.band.quaternion.setFromRotationMatrix(this.matrix.makeBasis(this.x,this.y,this.z))
    cuff.copy(wrist).addScaledVector(this.y,-41.75)
  }
}
