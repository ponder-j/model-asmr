import * as T from 'three'
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js'
import {clamp} from '../engine/models.ts'

// One continuous volume. The cross sections match the landmarks in the
// skin painting. Each row gives atlas Y, centre X, half width (pixels),
// the palmar and dorsal surfaces (millimetres from the plane of contact).
const px=.122
const map=(x:number,y:number)=>[(440-x)*px,(390-y)*px]
type Section=[number,number,number,number,number]
const palm:Section[]=[
  [286,446,.3,7,8],[299,458,54,4.7,11.4],[315,451,101,3.3,13.6],
  [342,442,129,1.4,15.6],[368,434,148,.4,17],[396,430,161,.05,18.9],
  [439,428,167,-.38,19.7],[482,433,171,-.44,19.9],[526,438,170,-.26,20.2],
  [570,442,164,.45,21.4],[607,446,155,1.65,23.3],[634,446,145,3.7,24.8],
  [667,444,127,5.8,26.6],[695,442,115,7.5,28.5],[715,441,108,8.65,29.7],
  [754,441,105,10.8,32.2],[807,441,102,13.5,35.7],[856,442,104,16.5,38.9],
  [884,442,101,18,39.3],[905,442,79,21,37],[919,442,.5,29.5,30]
]
const index:Section[]=[
  [58,511,.1,4,4.1],[61,511,15,2.1,6.8],[72,513,24,1.1,7.9],
  [95,516,29,.12,8.55],[121,518,30,.1,8.9],[148,522,30.5,.29,8.8],
  [162,523,31.5,.38,9.27],[188,525,31.5,.32,9.05],[217,528,33,.13,9.96],
  [239,531,35.8,.15,10.71],[255,532,36,.25,10.73],[276,534,35,.19,10.65],
  [305,536,36,.05,11.64],[342,539,37,.03,13.6],[376,544,40,.48,16.9],
  [397,542,39,1.15,18.9],[419,537,32,2.25,17.9],[466,528,2,7.8,11.4]
]
const middle:Section[]=[
  [18,462,.1,4,4.1],[21,462,15,2.8,6.8],[31,462,25,1.08,7.6],
  [52,461,30,.01,8.6],[81,461,32,.03,9.06],[114,459,32.4,.17,9.04],
  [132,458,33,.25,9.5],[168,457,33.7,.42,9.16],[196,456,35,.28,10],
  [216,456,37,.09,11],[239,456,37,.16,10.9],[261,456,36.7,.19,10.92],
  [305,456,37.5,-.07,12.04],[334,456,38.7,.12,13.98],[367,456,40,.15,17],
  [393,457,40,.41,19.46],[413,457,35,1,18.45],[475,461,2,9,12]
]
const ring:Section[]=[
  [46,403,.1,4,4.1],[49,403,14,2.15,6.8],[60,402,24,1,7.9],
  [80,400,29,.05,8.64],[106,398,30,.04,8.87],[138,394,30.7,.22,8.83],
  [154,393,32,.24,9.33],[190,390,32,.35,9.05],[215,388,33,.12,9.72],
  [235,385,35.1,.11,10.68],[253,384,34.8,.29,10.5],[274,382,34.73,.3,10.43],
  [312,380,36.3,.08,11.58],[345,378,37.5,.11,13.74],[379,378,39,.41,16.54],
  [403,378,38.5,.77,18.98],[429,382,32,1.6,17.64],[476,389,1,9,11]
]
const pinky:Section[]=[
  [135,341,.1,3.3,3.4],[139,340,13,1.86,6.39],[150,339,21,1,6.84],
  [178,332,25,.17,7.88],[201,326,26,.06,8.26],[224,321,26.5,.33,8.3],
  [240,320,27.6,.52,8.94],[267,315,28,.25,8.9],[289,312,29.7,.25,9.43],
  [307,310,30,.45,9.1],[324,307,30.5,.46,9.6],[356,304,32,.34,11.2],
  [383,301,34,.35,13.47],[420,303,38,.71,17.4],[445,309,35,1.3,17.25],
  [480,320,17,4.5,15.74],[516,337,1,9,12]
]
const thumb:Section[]=[
  [264,625,.2,8.7,8.9],[267,623,12,6.7,11.1],[277,617,23,3.67,14.23],
  [296,613,30,1.56,15.33],[325,613,35,.52,15.37],[351,615,37,.23,15.15],
  [380,618,42,.12,15.39],[400,618,43,.41,15.29],[429,615,43,.47,14.86],
  [468,604,50,.6,15.95],[511,589,67,.92,17.18],[543,576,76,.34,18.39],
  [571,564,74,.12,19.22],[595,548,75,.44,19.77],[625,523,72,1.63,20.34],
  [649,503,67,4.7,21.96],[687,485,1,11.4,12.3]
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
  const n=128
  const iso=new MarchingCubes(n,new T.MeshBasicMaterial(),false,false,108000)
  const W=33,H=61,D=24,Z=19,Y=-8
  iso.isolation=0
  for(let iy=0;iy<n;iy++){
    const y=Y+H*(2*iy/n-1)
    const row=shapes.map(profile=>section(profile,390-y/px))
    const web=clamp((10-y)/10)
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
          d=blend(d,field,k===5?4.7:k===4?3.9:.17+1.19*web)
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
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  geo.setIndex(tri)
  geo.computeBoundingBox()
  shared=geo
  return geo
}
export const fingertipPositions=shapes.filter((_,i)=>i!==4).map(rows=>{
  const [y,x,,,z]=rows[0],point=map(x,y)
  return new T.Vector3(point[0],point[1],z)
})
