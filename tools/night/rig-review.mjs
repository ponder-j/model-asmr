import {chromium} from 'playwright'
import {createServer} from 'vite'
import fs from 'node:fs'
import sharp from 'sharp'
import path from 'node:path'
import {chapters} from './show.mjs'
const dest=path.resolve(process.argv[2]||'.local/night')
const output=path.join(dest,'proofs')
fs.mkdirSync(output,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:43182,strictPort:true,open:false,hmr:false},logLevel:'error'})
await server.listen()
const b=await chromium.launch({channel:'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
 const w=800,h=450
 const page=await b.newPage({viewport:{width:w,height:h}})
 page.on('pageerror',e=>console.error(e.message))
 await page.goto(server.resolvedUrls.local[0]);await page.waitForFunction(()=>!!window.stage)
 await page.evaluate(()=>{
   stage.renderer.setAnimationLoop(null)
   stage.renderer.setPixelRatio(1)
   stage.renderer.setSize(innerWidth,innerHeight,false)
   stage.aimX=stage.aimY=stage.orbitX=stage.orbitY=stage.clock=stage.pan=stage.move=stage.previous=0
   stage.pausedMotion=false
   stage.reduced=false
   stage.fovHeight=420
   stage.camera.fov=2*Math.atan(420/(2*755))*180/Math.PI
   stage.camera.updateProjectionMatrix()
   window.take=async f=>{
     await stage.actress.motion.prepare(f.lips,f.turn)
     stage.frame=f;stage.clock=stage.move=f.time-1/60;stage.previous=(f.time-1/60)*1000;stage.draw(f.time*1000)
     return {jpg:stage.canvas.toDataURL('image/jpeg',.94).split(',')[1],
       poses:stage.hands.map(h=>{const a=h.hand;return h.root.visible?[Math.round(a.along.angleTo(a.wrist.clone().sub(a.elbow))*1800/Math.PI)/10,Math.round(a.elbow.y),Math.round(a.pivot.y)]:null})}
   }
 })
 const records=[]
 for(const s of chapters){
   if(s.number<+(process.argv[3]||1)||s.number>+(process.argv[4]||15))continue
   const lines=fs.readFileSync(path.join(dest,s.number+'.jsonl'),'utf8').trim().split('\n')
   const shots=[]
   let j=0
   for(const [i,q]of s.score.steps.entries()){
     const n=Math.round(q.seconds*60)
     const at=j+Math.round(n*(.283+(i*47%37)*.01))
     const f=JSON.parse(lines[at])
     j+=n
     const {jpg,poses}=await page.evaluate(f=>window.take(f),f)
     const buf=Buffer.from(jpg,'base64')
     const name=s.number+'-'+(i+1)
     fs.writeFileSync(path.join(output,name+'.jpg'),buf)
     records.push([name,at/60,poses])
     shots.push({input:await sharp(buf).resize(380,214).jpeg({quality:93}).toBuffer(),left:i%3*380,top:Math.floor(i/3)*214})
   }
   await sharp({create:{width:3*380,height:Math.ceil(shots.length/3)*214,channels:3,background:'#090e25'}}).composite(shots).jpeg({quality:95}).toFile(path.join(output,s.number+'.jpg'))
   console.log('Contact sheet',s.number)
 }
 fs.writeFileSync(path.join(output,'poses-'+(process.argv[3]||1)+'.json'),JSON.stringify(records))
}finally{await b.close();await server.close()}
