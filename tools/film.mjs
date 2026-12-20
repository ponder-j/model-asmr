import {monitor,installMeter} from './take-monitor.mjs'
// Frame-exact local video export. The scene and WAV use identical scores,
// seeds and sample clocks. No capture of the user's screen or speakers.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { bounce } from '../control/bounce.mjs'
import { parseScore,totalSeconds } from '../control/schema.mjs'
import { createStudio } from './render.mjs'

const rate=48000
const fps=Number(process.env.FILM_FPS??30)
if(![30,60].includes(fps))throw Error('FILM_FPS 仅支持 30 或 60')
const file=process.argv[2]||'examples/showcase.json'
const target=process.argv[3]||'takes/耳畔潮汐.mp4'
const plan=parseScore(JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'')))
const seconds=totalSeconds(plan)
const scope=process.env.FILM_MONITOR==='1'?monitor(seconds,plan.title):null
const width=Number(process.env.FILM_WIDTH??1920)
const height=Math.round(width*9/16)
if(fs.existsSync(target))throw new Error('输出文件已存在 '+target)
const tmp=path.resolve('.local/film-'+Date.now()+'.wav')
const s=createStudio()
s.send({type:'score',score:plan,append:false})
const l=new Float32Array(rate/fps),r=l.slice()
console.log('Preparing',width,height,seconds)
console.log(bounce(plan,tmp))
fs.mkdirSync(path.dirname(target),{recursive:true})
const vite=await createServer({server:{port:43131,host:'127.0.0.1',open:false},logLevel:'error'})
await vite.listen()
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
let encoder
try{
  const page=await b.newPage({viewport:{width,height}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,160))})
  await page.goto(vite.resolvedUrls.local[0])
  await page.waitForFunction(()=>!!window.stage)
  if(scope)await page.evaluate(installMeter,fps)
  await page.evaluate(()=>{
    stage.renderer.setAnimationLoop(null)
    stage.clock=stage.previous=stage.move=stage.pan=0
    stage.renderer.setPixelRatio(1)
    stage.renderer.setSize(innerWidth,innerHeight,false)
    const canvas=document.createElement('canvas')
    canvas.width=innerWidth;canvas.height=innerHeight
    const g=canvas.getContext('2d',{alpha:false})
    const top=g.createLinearGradient(0,0,0,innerHeight)
    top.addColorStop(0,'#070b242e');top.addColorStop(.2,'#070b2400');top.addColorStop(.73,'#070b2400');top.addColorStop(1,'#0509198c')
    window.film=async(frame,ms,stats)=>{
      await stage.actress.motion.prepare(frame.lips,frame.turn)
      stage.frame=frame
      stage.draw(ms)
      g.drawImage(stage.canvas,0,0)
      g.fillStyle=top
      g.fillRect(0,0,canvas.width,canvas.height)
      if(stats)globalThis.paintMeter(g,stats)
      return canvas.toDataURL('image/jpeg',.968).split(',')[1]
    }
  })
  encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-n','-thread_queue_size','8','-f','image2pipe','-vcodec','mjpeg','-r',String(fps),'-i','-','-i',tmp,'-shortest','-c:v','libx264','-crf','16','-preset','medium','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-c:a','aac','-b:a','256k','-movflags','+faststart','-metadata','title='+plan.title,target],{windowsHide:true,stdio:['pipe','ignore','inherit']})
  encoder.stdin.on('error',e=>errors.push(e.message))
  const exit=once(encoder,'close')
  for(let i=0;i<Math.round(fps*seconds);i++){
    s.render(l,r)
    const frame=s.frame()
    const stats=scope?scope(l,r,frame):null
    const img=await page.evaluate(([frame,t,stats])=>window.film(frame,t,stats),[frame,(i+1)*1000/fps,stats])
    if(!encoder.stdin.write(Buffer.from(img,'base64')))await once(encoder.stdin,'drain')
    if(errors.length)throw new Error(errors.join('\n'))
    if(i%(fps*5)===0)console.log('Rendered',i/fps,'s')
  }
  encoder.stdin.end()
  const [code]=await exit
  if(code!==0)throw new Error('Video encoding error '+code)
  console.log('Finished',target)
}finally{
  if(encoder?.exitCode===null)encoder.kill()
  await b.close()
  await vite.close()
  fs.unlinkSync(tmp)
}
