import {chromium} from 'playwright'
import {signalCamera} from './signal-camera.mjs'
import {envelope,atlas} from '../render.mjs'
import {experiment,difference} from '../../src/engine/experiment.ts'
import {all,release} from './edition.mjs'
import fs from 'node:fs'
import path from 'node:path'
import {once} from 'node:events'
import {spawn,execFileSync} from 'node:child_process'
import {wavHeader} from '../../control/bounce.mjs'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('../../',import.meta.url)))
const root=path.resolve(process.argv[2]||'.local/concert'),dir=path.join(root,'signal')
fs.mkdirSync(dir,{recursive:true})
const proof=process.argv.includes('--check')
const pageSource=fs.readFileSync(path.join(release,'今夜有鲸-声源回看.html'),'utf8')
const data=JSON.parse(pageSource.split('id="data">')[1].split('</script>')[0])
const chapter=(num,sec,voice,name,pick,note)=>({num,sec,voice,name,pick,note,mark:all[num].start+sec})
const shots=[
  chapter(3,16,2,'鲸尾拂耳','尾鳍 · 右耳','尾柄牵动尾鳍。贴上耳廓后，滑动和回弹一起激起振动。'),
  chapter(1,50,0,'化妆刷轻扫','左手 · 刷毛','刷毛掠过耳廓，摩擦力和滑动速度共同改变声音。'),
  chapter(5,25,0,'水豆腐','左手 · 凌空摇晃','手先换向，水团稍后撞向软膜。即使没有碰到耳朵也会发声。'),
  chapter(6,14,1,'搓手','双掌 · 相对运动','双掌相对滑动才会擦响。两手一起移动时，摩擦声会减弱。'),
  chapter(6,70,0,'捂耳','左手 · 合拢与放开','封住耳廓后，掌心下的空气被压缩。松开时又有一次压力变化。'),
  chapter(7,57,0,'棉签采耳','左耳 · 虚拟耳道','探入量改变遮挡和腔体反射，棉纤维摩擦声也会随之变化。')]
const series=shots.map(s=>data.frames.slice((s.mark-4)*20,(s.mark+8)*20))
for(const [i,part] of series.entries())if(part.some(p=>!p[6+shots[i].voice]))throw Error('missing source '+i)
const tables=[envelope,atlas]
const samples=[experiment(tables,'wood',1),experiment(tables,'glass',1),experiment(tables,'glass',2.45)]
const repeat=difference(samples[1],experiment(tables,'glass',1))
if(difference(samples[0],samples[1]).ticks||difference(samples[1],samples[2]).ticks||repeat.frames)throw Error('trial results')
function reduce(v,fn){
  const size=600,points=[]
  for(let k=0;k<size;k++){
    let maxi=0
    for(let i=v.length*k/size;i<(k+1)*v.length/size;i++)maxi=Math.max(maxi,fn(i))
    points.push(maxi)
  }
  return points
}
const tests=samples.map((o,i)=>({
  label:['木质','玻璃','玻璃 · 较大阻尼'][i],freq:o.frequency,decay:o.decay,
  force:reduce(o.force,j=>o.force[j]/.4),level:reduce(o.left,j=>Math.max(0,(20*Math.log10(Math.max(Math.abs(o.left[j]),Math.abs(o.right[j]),1e-8))+84)/78))
}))
const cmd=(args)=>execFileSync('ffmpeg',['-v','error','-n',...args],{windowsHide:true})
function audio(){
  const sr=48000,out=Buffer.alloc(60*sr*4),master=fs.openSync(path.join(root,'master.wav'),'r')
  const header=Buffer.alloc(128);fs.readSync(master,header,0,header.length,0)
  const start=header.indexOf('data')+8
  for(const [i,s] of shots.entries()){
    const a=Buffer.alloc(8*sr*6);fs.readSync(master,a,0,a.length,start+6*sr*s.mark)
    for(let j=0;j<sr*8;j++){
      const edge=Math.min(1,j/(sr*.19),(sr*8-1-j)/(sr*.22))
      const level=edge*edge*(3-2*edge)
      for(let k=0;k<2;k++)out.writeInt16LE(Math.round(a.readIntLE(j*6+k*3,3)*level/256.2),((sr*8*i+j)*2+k)*2)
    }
  }
  fs.closeSync(master)
  for(const [i,o] of samples.entries()){
    for(let j=0;j<o.left.length;j++){
      const offset=(j+Math.round((48+4*i+.65)*sr))*4
      out.writeInt16LE(Math.round(1.72*o.left[j]*32767),offset)
      out.writeInt16LE(Math.round(1.72*o.right[j]*32767),offset+2)
    }
  }
  fs.writeFileSync(path.join(dir,'track.wav'),Buffer.concat([wavHeader(sr,60*sr),out]))
}
const b=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio','--disable-gpu']})
const count=7,fps=30
try{
  const p=await b.newPage({viewport:{width:1920,height:1080}})
  await p.evaluate(signalCamera,{series,library:data.library,tests,shots,proof:repeat})
  const clip=async(i,n)=>Buffer.from(await p.evaluate(([i,n])=>window.signalFrame(i,n),[i,n]),'base64')
  for(let i=0;i<count;i++){
    const seconds=i===6?12:8
    const name=path.join(dir,i+'.mp4')
    const s=shots[i]
    const args=['-hide_banner','-loglevel','error','-n','-filter_threads','2','-filter_complex_threads','2','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0']
    if(s)args.push('-threads','2','-ss',String(s.sec),'-t','8','-i',path.join(root,'main-2560','chapter-'+s.num+'.mp4'))
    let f='[0:v]scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p'
    if(s)f+='[base];[1:v]fps=30,scale=1280:720:flags=lanczos,setsar=1[act];[base][act]overlay=64:172:shortest=1'
    f+=',fade=t=in:d=.16,fade=t=out:st='+(seconds-.21)+':d=.21[v]'
    args.push('-filter_complex',f.replaceAll('d=.','d=0.'),'-map','[v]','-an','-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709')
    if(proof){
      const j=i===6?11:4
      const file=path.join(dir,'proof-'+i+'.jpg')
      const run=args.slice(4).map(v=>v.startsWith('[0:v]')?v.split(',fade=')[0]+'[v]':v)
      execFileSync('ffmpeg',['-v','error','-y',...run,'-color_range','pc','-pix_fmt','yuvj420p','-frames:v','1','-q:v','2','-update','1',file],{input:await clip(i,j),windowsHide:true})
      continue
    }
    if(fs.existsSync(name))continue
    const tmp=name+'.'+Date.now()+'.mp4'
    const ff=spawn('ffmpeg',args.concat(['-c:v','libx264','-crf','16','-threads','5','-preset','veryfast','-g','60','-pix_fmt','yuv420p',tmp]),{stdio:['pipe','ignore','inherit'],windowsHide:true})
    const done=once(ff,'close')
    let error
    ff.stdin.on('error',e=>error=e)
    try{
      for(let j=0;j<seconds*fps;j++){
        const image=await clip(i,j/fps)
        if(error)throw error
        if(!ff.stdin.write(image))await once(ff.stdin,'drain')
      }
      ff.stdin.end()
      if((await done)[0])throw Error('signal clip '+i)
      const frames=Number(JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=nb_frames','-select_streams','v:0','-of','json',tmp],{encoding:'utf8',windowsHide:true})).streams[0].nb_frames)
      if(frames!==seconds*fps)throw Error('unexpected frame count '+frames)
      fs.renameSync(tmp,name)
      console.log('Signal shot',i,frames)
    }finally{if(ff.exitCode===null)ff.kill()}
  }
}finally{await b.close()}
if(!proof){
  audio()
  fs.writeFileSync(path.join(dir,'list.txt'),Array.from({length:7},(_,i)=>'file '+i+'.mp4').join('\n')+'\n')
  cmd(['-f','concat','-i',path.join(dir,'list.txt'),'-i',path.join(dir,'track.wav'),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','320k','-movflags','+faststart','-metadata','title=鲸眠 · 声源观察与同轨试听',path.join(release,'番外-声源观察与同轨试听.mp4')])
}
