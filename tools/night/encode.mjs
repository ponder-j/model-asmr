import {pipe} from './pipe.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {once} from 'node:events'
import {spawn,execFileSync} from 'node:child_process'
import {chapters} from './show.mjs'
import {openCamera,loadChapter,width,height,fps} from './capture.mjs'
import highlights from './highlights.json' with {type:'json'}

const dir=path.resolve(process.argv[2]||'.local/concert')
const mode=process.argv[3]||'main'
const first=Number(process.argv[4]||1)
const last=Number(process.argv[5]||15)
const proof=mode==='test'||mode==='preview'
const out=path.resolve(dir,mode+'-'+width+(process.env.NIGHT_TAG||''))
fs.mkdirSync(out,{recursive:true})

function valid(file,frames){
  if(!fs.existsSync(file))return false
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=nb_frames,width,height,avg_frame_rate','-of','json',file],{windowsHide:true})).streams[0]
  return Number(data.nb_frames)===frames&&data.width===width&&data.height===height&&data.avg_frame_rate===fps+'/1'
}
function encoder(name,total){
  const file=path.join(out,name+'.mp4')
  if(valid(file,total))return null
  if(fs.existsSync(file))throw Error('Unexpected existing file '+file)
  const tmp=path.join(out,'.'+name+'-'+Date.now()+'.mp4')
  const opts=['-v','error','-n','-filter_threads','2','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
    '-an','-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
    '-c:v','libx264','-crf','16','-preset','fast','-tune','animation','-threads','6','-rc-lookahead','16','-profile:v','high','-level:v','5.1',
    '-maxrate','32M','-bufsize','64M','-g','120','-keyint_min','24','-bf','3','-video_track_timescale','60000','-movflags','+faststart',tmp]
  const ff=spawn('ffmpeg',opts,{windowsHide:true,stdio:['pipe','ignore','inherit']})
  let fail=null
  ff.stdin.on('error',e=>{fail=e})
  const exit=once(ff,'close')
  return {
    put:async data=>{
      if(fail||ff.exitCode!==null)throw fail??Error('encoder stopped')
      if(!ff.stdin.write(Buffer.isBuffer(data)?data:Buffer.from(data,'base64')))await once(ff.stdin,'drain')
    },
    stop:()=>{if(ff.exitCode===null)ff.kill()},
    finish:async()=>{
      ff.stdin.end()
      const [status]=await exit
      if(status||!valid(tmp,total))throw Error('Bad output '+tmp)
      fs.renameSync(tmp,file)
    }
  }
}
// Spool the 4s highlights and encode them only after their full chapter.
// At no point do two encoders compete for GPU or host memory.
function excerpt(name,total){
  if(valid(path.join(out,name+'.mp4'),total))return null
  if(proof)return encoder(name,total)
  const tmp=path.join(out,'.'+name+'-'+Date.now()+'.mjpg')
  const stream=fs.createWriteStream(tmp,{flags:'wx'})
  const closed=once(stream,'close')
  let enc,packets=0
  return {
    async put(image){
      packets++
      if(!stream.write(Buffer.isBuffer(image)?image:Buffer.from(image,'base64')))await once(stream,'drain')
    },
    async finish(){
      stream.end();await closed
      if(packets!==total)throw Error('Incomplete highlight '+name)
      enc=encoder(name,total)
      for await(const chunk of fs.createReadStream(tmp,{highWaterMark:1<<20}))await enc.put(chunk)
      await enc.finish()
      fs.unlinkSync(tmp)
    },
    stop(){stream.destroy();enc?.stop()}
  }
}
const cam=await openCamera()
let fast
const time=()=>new Date().toISOString().slice(11,19)
try{
  fast=process.env.NIGHT_SLOW?null:await pipe(cam)
  const scenes=proof&&mode==='preview'?highlights.map(c=>chapters[c.chapter-1]):chapters.slice(first-1,last)
  for(const {score,...meta} of scenes){
    const list=loadChapter(dir,meta)
    const p=highlights.find(q=>q.chapter===meta.number)
    const start=p?Math.round(p.seconds*fps):0
    const total=mode==='test'?Math.min(list.length,Number(process.env.NIGHT_TEST||180)):list.length
    const intro=p&&mode!=='test'?excerpt('cut-'+p.number,4*fps):null
    const master=mode==='preview'?null:encoder('chapter-'+meta.number,total)
    if(!intro&&!master)continue
    const begin=master?0:start-100
    const limit=master?total:start+4*fps
    const clock=performance.now()
    let bytes=0
    try{
      console.log(time(),'Rendering',meta.number,meta.name,width,height,limit-begin)
      if(fast){
        for(let i=begin;i<limit;i+=40){
          const images=list.slice(i,Math.min(i+40,limit))
          bytes+=await fast.batch(images,meta,i,start,master,intro,p,i===begin)
          if((i-begin+images.length)%600===0)console.log(time(),meta.number,i+images.length,'/',limit,Math.round((i+images.length-begin)*1e4/(performance.now()-clock))/10,'fps')
        }
      }else for(let i=begin;i<limit;i++){
        const offset=i-start
        const clip=intro&&offset>=0&&offset<4*fps?{...p,time:offset/fps}:null
        const data=await cam.shot(list[i],meta,i,clip,i===begin)
        bytes+=data.main.length*.75
        if(master)await master.put(data.main)
        if(clip)await intro.put(data.preview)
        if((i-begin+1)%600===0){
          const fpsNow=(i-begin+1)*1000/(performance.now()-clock)
          console.log(time(),meta.number,i+1,'/',limit,Math.round(fpsNow*10)/10,'fps')
        }
      }
      if(master)await master.finish()
      if(intro)await intro.finish()
    }finally{master?.stop();intro?.stop()}
    console.log(time(),'Completed',meta.number,((limit-begin)*1000/(performance.now()-clock)).toFixed(2)+' fps',Math.round(bytes/1e6)+' MB of JPEG')
  }
}finally{fast?.close();await cam.close()}
