import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const PI=Math.PI
export function mat(color:T.ColorRepresentation,metalness=.08,roughness=.44,extra:T.MeshStandardMaterialParameters={}) {
  return new T.MeshStandardMaterial({color,metalness,roughness,...extra})
}
export function group(parent:T.Object3D,x=0,y=0,z=0) {
  const g=new T.Group()
  parent.add(g)
  g.position.set(x,y,z)
  return g
}
export function add<G extends T.BufferGeometry,M extends T.Material>(parent:T.Object3D,geo:G,material:M,x=0,y=0,z=0) {
  const m=new T.Mesh(geo,material)
  m.position.set(x,y,z)
  parent.add(m)
  return m
}
export function box(parent:T.Object3D,w:number,h:number,d:number,r:number,m:T.Material,x=0,y=0,z=0) {
  return add(parent,new RoundedBoxGeometry(w,h,d,4,r),m,x,y,z)
}
export function cylinder(parent:T.Object3D,r:number,h:number,m:T.Material,x=0,y=0,z=0,rt=r) {
  return add(parent,new T.CylinderGeometry(rt,r,h,56),m,x,y,z)
}
export function disk(parent:T.Object3D,r:number,d:number,m:T.Material,x:number,y:number,z:number) {
  const obj=cylinder(parent,r,d,m,x,y,z)
  obj.rotation.x=PI/2
  return obj
}
export function lathe(parent:T.Object3D,m:T.Material,points:number[][],x=0,y=0,z=0,n=64) {
  return add(parent,new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),n),m,x,y,z)
}
export function tube(parent:T.Object3D,m:T.Material,pts:number[][],r:number) {
  const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],p[1],p[2])))
  return add(parent,new T.TubeGeometry(curve,36,r,9,false),m)
}
export function canvasMap(w:number,h:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const c=document.createElement('canvas')
  c.width=w
  c.height=h
  draw(c.getContext('2d')!)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
export function decal(parent:T.Object3D,map:T.Texture,w:number,h:number,x=0,y=0,z=0) {
  const obj=add(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z)
  return obj
}
export function glow(parent:T.Object3D,size:number,color:number,x:number,y:number,z:number) {
  const map=canvasMap(64,64,ctx=>{
    const gradient=ctx.createRadialGradient(32,32,0,32,32,32)
    gradient.addColorStop(0,'rgba(255,255,255,1)')
    gradient.addColorStop(.15,'rgba(255,255,255,.53)')
    gradient.addColorStop(.45,'rgba(255,255,255,.13)')
    gradient.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=gradient
    ctx.fillRect(0,0,64,64)
  })
  const sprite=new T.Sprite(new T.SpriteMaterial({map,color,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  sprite.position.set(x,y,z)
  sprite.scale.setScalar(size)
  parent.add(sprite)
  return sprite
}
export function random(seed:number) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
}

export const whaleShape=`M7 33 C9 18 24 11 39 14 C56 16 61 30 75 29 C73 22 78 15 89 14 C90 23 86 28 81 30 C90 28 97 31 99 36 C88 42 82 38 78 35 C68 55 47 66 23 56 C12 52 5 42 7 33Z`
export function drawWhale(ctx:CanvasRenderingContext2D,ink:string,detail:string) {
  ctx.fillStyle=ink
  ctx.fill(new Path2D(whaleShape))
  ctx.fill(new Path2D('M31 10Q29 -1 20 3 Q20 10 31 10 M35 10Q34 0 42 0 Q45 6 35 10'))
  ctx.fillStyle=detail
  ctx.beginPath();ctx.arc(23,32,2.8,0,Math.PI*2);ctx.fill()
  ctx.fill(new Path2D('M11 40 Q25 57 55 53 Q27 62 11 40 M39 40 Q45 50 55 44 Q44 43 39 40'))
}
export function fourPoint(ctx:CanvasRenderingContext2D,x:number,y:number,r:number) {
  ctx.save();ctx.translate(x,y);ctx.scale(r,r)
  ctx.fill(new Path2D('M0 -1.3 Q.11 -.12 1 0 Q.11 .12 0 1.3 Q-.11 .12 -1 0 Q-.11 -.12 0 -1.3'))
  ctx.restore()
}
