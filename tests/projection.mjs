// Measure the result of the actual WebGL vertex and fragment shaders.
// All fiducials use original artwork pixels, measured after rasterization.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {createStudio} from '../tools/render.mjs'
const dev=await createServer({server:{host:'127.0.0.1',port:43155,strictPort:true,open:false},logLevel:'error'})
await dev.listen()
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
const sizes=[[2519,1307],[1440,900],[1024,768],[390,844],[3440,1440]]
const poses=[[0,1.17],[37,1.2],[37,7.3],[6,2]].map(([tool,t])=>{
  const s=createStudio({tool})
  const buf=new Float32Array(Math.round(48000*t))
  s.render(buf,buf.slice())
  return s.frame()
})
const errors=[]
try{
  const p=await b.newPage({viewport:{width:2519,height:1307}})
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(dev.resolvedUrls.local[0])
  await p.waitForFunction(()=>window.stage)
  await p.evaluate(()=>{
    stage.renderer.setAnimationLoop(null);stage.pausedMotion=true
    stage.orbitX=stage.orbitY=0
    const a=stage.actress
    const pts=[[682,9],[804,493],[404,441],[1128,336],[687,365],[840,319],[522,717],[1067,720],[517,302],[942,233],[784,53],[780,427]]
    const map=(side,n)=>{
      const canvas=document.createElement('canvas');canvas.width=side;canvas.height=n
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='black';ctx.fillRect(0,0,side,n)
      for(let k=0;k<pts.length;k++){
        const [x,y]=pts[k]
        ctx.fillStyle='white';ctx.fillRect(x-6,y-6,12,12)
      }
      const t=a.room.material.map.clone()
      t.source=new t.source.constructor(canvas)
      t.needsUpdate=true
      return t
    }
    const paint=map(1536,1024),rear=map(1254,1254)
    for(const child of stage.root.children)if(child!==a.root&&child!==a.back)child.visible=false
    a.particles.visible=false
    const render=stage.renderer.render.bind(stage.renderer)
    window.probe=f=>{
      stage.frame=f
      stage.renderer.render=()=>{}
      stage.draw(stage.previous+17)
      for(const child of stage.root.children)if(child!==a.root&&child!==a.back)child.visible=false
      const target=f.tail?a.rear:a.portrait,mat=target.material
      const w=stage.canvas.width,h=stage.canvas.height
      mat.uniforms.photo.value=f.tail?rear:paint
      if(!f.tail){
        mat.uniforms.blink.value=mat.uniforms.mouth.value=mat.uniforms.cel.value=0
        mat.uniforms.hands.value.set(0,0)
      }
      const ratio=a.room.scale.x/a.room.scale.y/(a.room.material.map.image.width/a.room.material.map.image.height)
      const gl=stage.renderer.getContext()
      render(stage.scene,stage.camera)
      const data=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
      const pixels=new Uint8Array(w*h)
      for(let i=0;i<w*h;i++)pixels[i]=+(data[4*i]>110)
      const groups=[]
      for(let n=0;n<w*h;n++){
        if(!pixels[n])continue
        const bag=[n]
        let sx=0,sy=0,count=0
        while(bag.length){
          const idx=bag.pop()
          if(!pixels[idx])continue
          pixels[idx]=0
          sx+=(idx%w+.5)/w*stage.width
          sy+=(h-Math.floor(idx/w)-.5)/h*stage.height
          count++;bag.push(idx-1,idx+1,idx-w,idx+w)
        }
        if(count>=3)groups.push([sx/count,sy/count])
      }
      const root=f.tail?a.back:a.root
      const size=f.tail?1254:1024
      const markers=pts.map(([x,y])=>{
        const p=root.position.clone().set((x-(f.tail?627:768))/size,.5-y/size,0)
        const v=root.localToWorld(p).project(stage.camera)
        const center=[(v.x+1)*stage.width*.5,(1-v.y)*stage.height*.5]
        const diff=q=>Math.hypot(q[0]-center[0],q[1]-center[1])
        const actual=groups.slice().sort((a,b)=>diff(a)-diff(b))[0]
        return {center,actual,error:actual?diff(actual):999}
      })
      const length=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
      const scale=(a,b)=>length(markers[a].actual,markers[b].actual)/length(pts[a],pts[b])
      return {ratio,found:groups.length,head:scale(0,1)/scale(2,3),forehead:scale(10,11)/scale(4,5),
        shoulder:scale(6,7)/scale(4,5),max:Math.max(...markers.map(m=>m.error)),top:markers[0].actual[1]}
    }
  })
  let worst=0,misfit=0
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    const data=await p.evaluate(poses=>{stage.resize();return poses.map(f=>window.probe(f))},poses)
    console.log(width+'×'+height,data.map(d=>[d.found,+d.head.toFixed(4),+d.forehead.toFixed(4),+d.max.toFixed(2),+d.ratio.toFixed(4)]))
    for(const result of data){
      assert.equal(result.found,12)
      assert.ok(Math.abs(result.head-1)<.012 && Math.abs(result.forehead-1)<.013)
      worst=Math.max(worst,result.max)
      misfit=Math.max(misfit,Math.abs(1-result.ratio))
    }
  }
  assert.ok(worst<1.42,'screen registration error in pixels '+worst)
  assert.ok(misfit<.001,'room aspect ratio')
  assert.deepEqual(errors,[])
}finally{await b.close();await dev.close()}
