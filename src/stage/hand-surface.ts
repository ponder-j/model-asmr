import * as T from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'
import {clamp,smooth} from '../engine/models.ts'

// One continuous volume. The cross sections match the landmarks in the
// skin painting. Each row gives atlas Y, centre X, half width (pixels),
// the palmar and dorsal surfaces (millimetres from the plane of contact).
const px=.122
const map=(x:number,y:number)=>[(440-x)*px,(390-y)*px]
type Section=[number,number,number,number,number]
// The dorsal profile continues through the metacarpals. A high dome at
// the proximal end of each finger would create four false ridges where
// they join the palm. Stagger the centres along the knuckle arch instead.
const palm:Section[]=[
  [319,446,.3,7,8],[327,446,61,4.7,9.4],[335,445,99,3.3,10.4],
  [342,442,129,1.4,11.35],[368,434,148,.4,12.2],[396,430,161,.05,13.3],
  [439,428,167,-.38,14.7],[482,433,171,-.44,15.9],[526,438,170,-.26,17.3],
  [570,442,164,.45,19.76],[607,446,155,1.65,22.48],[634,446,145,3.7,24.17],
  [667,444,127,5.8,26.42],[695,442,115,7.5,28.5],[715,441,108,8.65,29.7],
  [754,441,105,10.8,32.2],[807,441,102,13.5,35.7],[856,442,104,16.5,38.9],
  [884,442,101,18,39.3],[905,442,79,21,37],[919,442,.5,29.5,30]
]
const index:Section[]=[
  [58,511,.1,4,4.1],[61,511,15,2.1,6.8],[72,513,24,1.1,7.9],
  [95,516,29,.12,8.45],[121,518,30,.1,8.78],[148,522,30.5,.29,8.88],
  [162,523,31.5,.38,9.22],[188,525,31.5,.32,9.44],[217,528,33,.13,9.88],
  [239,531,35.8,.15,10.42],[255,532,36,.25,10.49],[276,534,35,.19,10.72],
  [305,536,36,.05,11.21],[342,539,37,.03,12.2],[376,544,40,.48,13.08],
  [397,542,39,1.15,13.65],[419,537,32,2.25,13.66],[466,528,2,7.8,11.4]
]
const middle:Section[]=[
  [18,462,.1,4,4.1],[21,462,15,2.8,6.8],[31,462,25,1.08,7.6],
  [52,461,30,.01,8.54],[81,461,32,.03,8.94],[114,459,32.4,.17,9.02],
  [132,458,33,.25,9.44],[168,457,33.7,.42,9.53],[196,456,35,.28,10.02],
  [216,456,37,.09,10.75],[239,456,37,.16,10.76],[261,456,36.7,.19,10.87],
  [305,456,37.5,-.07,11.76],[334,456,38.7,.12,12.46],[367,456,40,.15,13.36],
  [393,457,40,.41,14.02],[413,457,35,1,13.96],[475,461,2,9,12]
]
const ring:Section[]=[
  [46,403,.1,4,4.1],[49,403,14,2.15,6.8],[60,402,24,1,7.9],
  [80,400,29,.05,8.64],[106,398,30,.04,8.87],[138,394,30.7,.22,8.92],
  [154,393,32,.24,9.36],[190,390,32,.35,9.46],[215,388,33,.12,9.96],
  [235,385,35.1,.11,10.42],[253,384,34.8,.29,10.45],[274,382,34.73,.3,10.65],
  [312,380,36.3,.08,11.48],[345,378,37.5,.11,12.27],[379,378,39,.41,13.12],
  [403,378,38.5,.77,13.76],[429,382,32,1.6,13.72],[476,389,1,9,11]
]
const pinky:Section[]=[
  [135,341,.1,3.3,3.4],[139,340,13,1.86,6.39],[150,339,21,1,6.84],
  [178,332,25,.17,7.88],[201,326,26,.06,8.26],[224,321,26.5,.33,8.4],
  [240,320,27.6,.52,8.85],[267,315,28,.25,8.89],[289,312,29.7,.25,9.22],
  [307,310,30,.45,9.37],[324,307,30.5,.46,9.72],[356,304,32,.34,10.62],
  [383,301,34,.35,11.47],[420,303,38,.71,12.55],[445,309,35,1.3,12.98],
  [480,320,17,4.5,13.87],[516,337,1,9,12]
]
// The CMC joint is low on the palm, separate from the four MCP joints.
// Preserve an open first web space rather than welding the thumb to the
// first finger. At the tip the nail faces obliquely away from the pads.
const thumb:Section[]=[
  [294,705,.1,12.75,12.95],[297,703,13,10,15.9],[302,701,22,8.57,16.85],
  [311,695,28,7.64,17.41],[326,685,31,6.43,17.33],[340,677,33,5.63,16.64],
  [355,670,33,5.09,16.67],[369,666,32.5,4.78,16.24],[386,663,33.5,4.43,16.04],
  [400,658,35,3.74,15.72],[420,649,34.8,2.33,15.46],[435,641,36,1.7,15.5],
  [451,630,38,1.22,15.5],[473,617,43,.58,15.32],[499,596,52,.65,15.4],
  [523,575,62,.27,15.66],[557,545,65,.56,17.65],[595,519,66,1.3,19.31],
  [620,500,51,3.25,20.25],[678,467,1,11.4,12.3]
]
const shapes=[index,middle,ring,pinky,palm,thumb]
// Smooth distance union only near the webbing, thenar and wrist. The
// distal parts of the digits have distinct profiles and bend independently.
function blend(a:number,b:number,k:number){
  const h=Math.max(0,k-Math.abs(a-b))
  return Math.max(a,b)+h*h*.25/k
}
function section(rows:Section[],y:number){
  const n=rows.findIndex(row=>row[0]>=y)
  if(n<=0)return null
  const a=rows[n-1],b=rows[n]
  const t=(y-a[0])/(b[0]-a[0])
  const sample=(i:number)=>a[i]+(b[i]-a[i])*t
  const x=sample(1),width=sample(2),low=sample(3),high=sample(4)
  return {x:(440-x)*px,w:width*px,z:(low+high)*.5,r:(high-low)*.5}
}
let shared:T.BufferGeometry|undefined
export function handSurface(){
  if(shared)return shared
  const n=136
  const iso=new MarchingCubes(n,new T.MeshBasicMaterial(),false,false,128000)
  const W=39,H=61,D=24,Z=19,Y=-8
  iso.isolation=0
  for(let iy=0;iy<n;iy++){
    const y=Y+H*(2*iy/n-1)
    const row=shapes.map(profile=>section(profile,390-y/px))
    // Keep the volumes separate from the interdigital web onward.
    // The drawing has tightly grouped fingers, so blended ellipses alone
    // can silently weld several tips into a single flat silhouette.
    const opening=smooth((y-3)/5)
    for(let i=0;i<4;i++){
      const a=row[i]
      if(a)a.x+=(i-1.5)*.62*opening*smooth((y-5)/28)
    }
    for(let i=0;i<3;i++){
      const a=row[i],b=row[i+1]
      if(!a||!b)continue
      const span=b.x-a.x
      const target=span-1.12
      if(a.w+b.w>target){
        const scale=1+opening*(target/(a.w+b.w)-1)
        a.w*=scale
        b.w*=scale
      }
    }
    const web=clamp((9-y)/10)
    for(let iz=0;iz<n;iz++){
      const z=Z+D*(2*iz/n-1)
      const start=(iz*n+iy)*n
      for(let ix=0;ix<n;ix++){
        const x=W*(2*ix/n-1)
        let d=-24
        for(let k=0;k<row.length;k++){
          const s=row[k]
          if(!s)continue
          const u=(x-s.x)/s.w,v=(z-s.z)/s.r
          const r=k===4?u*u*(.64+.36*u*u)+v*v:u*u+v*v
          const field=(1-Math.sqrt(r))*Math.min(s.r,s.w)
          d=blend(d,field,k===5?3.5:k===4?3.2:.20+1.38*web)
        }
        // Planar pad compression prevents opposing hands interpenetrating.
        iso.field[start+ix]=-blend(-d,.026-z,.39)
      }
    }
  }
  iso.update()
  if(iso.count<10000||3*iso.count>iso.positionArray.length)throw Error('Hand isosurface is incomplete')
  // Weld the triangles exported by the extractor, then discard the volume.
  const ids=new Map<number,number>(),vertices:number[]=[],normals:number[]=[],tri:number[]=[]
  const v=iso.positionArray,g=iso.normalArray
  const normal=new T.Vector3()
  for(let i=0;i<iso.count;i++){
    const t=3*i
    const key=Math.round((1+v[t])*50000)+100002*(Math.round((1+v[t+1])*50000)+100002*Math.round((1+v[t+2])*50000))
    let id=ids.get(key)
    if(id===undefined){
      id=vertices.length/3
      ids.set(key,id)
      vertices.push(v[t]*W,Y+v[t+1]*H,Z+v[t+2]*D)
      normal.set(g[t]/W,g[t+1]/H,g[t+2]/D).normalize()
      normals.push(normal.x,normal.y,normal.z)
    }
    tri.push(id)
  }
  iso.geometry.dispose()
  if(!Array.isArray(iso.material))iso.material.dispose()
  // Assign each vertex a phalanx chain. The roots are welded into the
  // palm and have zero rotation weight. The free tips keep their own arc.
  const digit:number[]=[]
  for(let j=0;j<vertices.length;j+=3){
    const x=vertices[j],y=vertices[j+1]
    const atlasX=440-x/px,atlasY=390-y/px
    let best=4,min=1e5
    for(const k of [0,1,2,3,5]){
      const row=section(shapes[k],atlasY)
      if(!row)continue
      const d=Math.abs(x-row.x)/(row.w+.01)
      if(d<min){best=k;min=d}
    }
    if(atlasY>450)best=atlasX>599?5:4
    digit.push(best)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('digit',new T.Float32BufferAttribute(digit,1))
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setIndex(tri)
  geo.computeBoundingBox()
  shared=geo
  return geo
}
export function palmBreadth(g:T.BufferGeometry){
  const p=g.getAttribute('position')
  let min=Infinity,max=-Infinity
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getY(i)+13.5)>.95)continue
    const x=p.getX(i)
    min=Math.min(min,x)
    max=Math.max(max,x)
  }
  return max-min
}
export const fingertipPositions=shapes.filter((_,i)=>i!==4).map(rows=>{
  const [y,x,,,z]=rows[0],point=map(x,y)
  return new T.Vector3(point[0],point[1],z)
})
