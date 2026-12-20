// Render the actual WebGL scene AND the native control layers, once per
// 800-sample frame. Each job owns only the requested chapter numbers.
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {chapters} from './show.mjs'
import cuts from './highlights.json' with {type:'json'}
import {installStudioCamera} from './ui-camera.mjs'
import {width,height,fps,movieEncoder} from './movie-encoder.mjs'
const [root='.local/ui-take',mode='proof',...jobs]=process.argv.slice(2)
if(!['proof','pilot','cuts','show'].includes(mode))throw Error('Expected proof, pilot, cuts, or show')
// An isolated per-reel job may point to a newly synthesized take. All its
// poses, scope PCM and output must be read/written under that same root.
const plan=path.resolve(root,'retakes.json')
const alternate=jobs.length===1&&fs.existsSync(plan)?JSON.parse(fs.readFileSync(plan,'utf8'))[mode+'-'+jobs[0]]:null
if(alternate&&!/^[a-z0-9_-]+$/i.test(alternate))throw Error('Expected an adjacent take name')
const dir=alternate?path.resolve(root,'..',alternate):path.resolve(root)
const port=Number(process.env.WHALE_CAMERA_PORT||43231)
if(alternate)console.log('Using revised take',alternate,'for',mode,jobs[0])
const proof=mode==='proof'
const out=path.join(dir,proof?'proof':mode==='pilot'?'pilot':'main-'+width)
fs.mkdirSync(out,{recursive:true})
const filename=path.join(dir,'master.wav')
const master=fs.openSync(filename,'r')
const header=Buffer.alloc(44)
fs.readSync(master,header,0,44,0)
if(header.toString('ascii',36,40)!=='data'||header.readUInt16LE(34)!==24||header.readUInt32LE(24)!==48000||header.readUInt16LE(22)!==2||fs.statSync(filename).size!==44+6*48000*1800)throw Error('Expected the exact 30:00 PCM24 master')
function block(global,initial){
  const samples=initial?4096:800
  const b=Buffer.alloc(samples*6)
  const begin=((global+1)*800-samples)*6
  const offset=Math.max(0,-begin)
  if(fs.readSync(master,b,offset,b.length-offset,44+Math.max(begin,0))!==b.length-offset)throw Error('Short read')
  return b.toString('base64')
}
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null,open:false},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:[...(process.env.WHALE_SOFTWARE?['--use-angle=swiftshader','--disable-gpu-compositing']:[]),'--enable-unsafe-swiftshader','--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding','--force-color-profile=srgb']})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1.6,reducedMotion:'no-preference'})
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,380));errors.push(m.text().slice(0,280))}})
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(()=>!!window.stage&&!!window.scope?.beginCapture,null,{timeout:18000})
  const info=await page.evaluate(installStudioCamera,{width,height,fps})
  if(info.pixels.join('x')!==width+'x'+height)throw Error('Resolution '+info.pixels)
  console.log(JSON.stringify(info),await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]))
  for(const key of (jobs.length?jobs:(mode==='cuts'?cuts.map(c=>c.number):proof?[...cuts.map(c=>'p'+c.number),...chapters.map(c=>c.number)]:chapters.map(c=>c.number)))){
    const [id,clock]=String(key).split(':')
    const cut=mode==='cuts'||id.startsWith('p')?cuts[Number(id.replace(/^p/,''))-1]:null
    const chapter=chapters[(cut?cut.chapter:Number(id))-1]
    const {number,name,start,end,action,focus}=chapter
    const meta={number,name,start,end,action,focus}
    const stem=cut?'cut-'+cut.number:'chapter-'+number
    const frames=proof?1:mode==='pilot'?Number(process.env.PILOT_FRAMES||120):cut?240:(end-start)*fps
    const offset=mode==='pilot'||proof?Math.round(Number(clock??(cut?2:16))*fps):0
    const label=stem+(mode==='pilot'?'-'+offset+'-'+frames:'')
    const writer=proof?null:movieEncoder(out,label,frames)
    if(!proof&&!writer){console.log('verified and skipped',label);continue}
    const states=fs.readFileSync(path.join(dir,number+'.jsonl'),'utf8').trim().split('\n')
    if(states.length!==(end-start)*fps)throw Error('Bad cue sheet '+number)
    const t0=performance.now()
    try{
      // Predictive rig filters use preceding states before an excerpt.
      const preroll=Math.min(42,Math.round((cut?.seconds||0)*fps)+offset)
      for(let i=-preroll;i<frames;i++){
        const index=i+offset
        const global=(cut?(cut.number-1)*240:start*fps)+index
        const frame=Math.round((cut?.seconds||0)*fps)+index
        const pose=JSON.parse(states[frame])
        if(i<0){
          await page.evaluate(async({pose,first})=>{
            const {stage}=window
            const cursor=pose.trace.frames/48000
            if(first){
              stage.pan=0
              stage.clock=stage.move=cursor-1/60
              stage.previous=(cursor-1/60)*1000
              stage.actress.nextBlink=cursor+3.1
              stage.actress.turning=0
              stage.actress.turned=pose.tail?1:0
            }
            stage.frame=pose
            await stage.actress.motion.prepare(pose.lips,pose.turn)
            stage.draw(cursor*1000)
          },{pose,first:i===-preroll})
          continue
        }
        const data=await page.evaluate(q=>window.studioShot(q),{pose,meta,cut,index,global,pcm:block(global,i===0),first:i===0,proof})
        const bytes=await page.screenshot({type:'jpeg',quality:97,scale:'device'})
        if(errors.length)throw Error(errors.join(' | '))
        if(bytes.length<(global<107640?60000:6200))throw Error('Frame size '+bytes.length+' at '+global)
        if(i===0){
          const file=await sharp(bytes).metadata()
          if(file.width!==width||file.height!==height)throw Error('Capture scaled to '+file.width+' × '+file.height)
        }
        if(proof){
          fs.writeFileSync(path.join(out,stem+(clock?'-'+clock:'')+'.jpg'),bytes)
          console.log(JSON.stringify(data))
        }else await writer.put(bytes)
        if(!proof&&((i+1)%300===0||i===frames-1))console.log(new Date().toISOString(),label,i+1+'/'+frames,((i+1)*1000/(performance.now()-t0)).toFixed(1),'fps')
      }
      if(writer)await writer.finish()
    }catch(error){writer?.stop();throw error}
  }
}finally{
  fs.closeSync(master)
  await browser.close()
  await server.close()
}
