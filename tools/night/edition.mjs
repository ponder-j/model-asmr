import {chapters,previewLength,title} from './show.mjs'
import {catalog,areas,ids,motionName} from '../../src/engine/catalog.ts'
import highlights from './highlights.json' with {type:'json'}
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'

export const hands=process.argv.includes('--hands')
export const solo=hands||process.argv.includes('--solo')
const review=solo||process.argv.includes('--review')
export const ui=review||process.argv.includes('--ui')
const suffix=hands?'-手部修订版':solo?'-鲸尾独奏版':review?'-送审版':ui?'-全界面版':''
export const release=path.resolve('takes',title+suffix)
export const movie=title+'-大肥鱼双耳助眠-30分钟'+suffix+'.mp4'
export const preview=title+'-36秒精选预览'+suffix+'.mp4'
// The review page and the excerpt encoder must agree on the source frame.
export const focusPieces=hands?[[6,19,5],[6,68,6],[6,107,7],[7,0,3],[13,89,9]]:[[6,19,12],[6,71,4],[11,12,10],[11,62,4]]
export const all=[{name:'精选预览',action:'鲸尾开场 · 九个触发音片段',start:0,end:previewLength,number:0},...chapters]
export const two=x=>String(x).padStart(2,'0')
export function mmss(s){return two(Math.floor(s/60))+':'+two(Math.floor(s%60))}
function subtitle(s){
  const ms=Math.round(s*1000)
  return '00:'+mmss(s)+','+String(ms%1000).padStart(3,'0')
}
export const timeLine=all.map(q=>mmss(q.start)+'  '+q.name+'｜'+q.action).join('\n')
function makeDocs(dir){
  const meta=[';FFMETADATA1','title=今夜有鲸｜大肥鱼的双耳助眠室','artist=鲸眠 ASMR','album=今夜有鲸','comment=虚拟场景与双耳建模音源 · 21 种触发音 · 无人声解说']
  const srt=[]
  const tag=(a,b,v)=>srt.push((srt.length+1)+'\n'+subtitle(a)+' --> '+subtitle(b)+'\n'+v+'\n')
  for(const cut of highlights)tag((cut.number-1)*4+.14,cut.number*4-.18,'预览 · '+cut.name)
  for(const q of all){
    meta.push('[CHAPTER]','TIMEBASE=1/1000','START='+1000*q.start,'END='+1000*q.end,'title='+q.name+' · '+q.action)
    if(q.number)tag(q.start+.75,q.start+7.35,two(q.number)+'　'+q.name+'　｜　'+q.action)
  }
  writeFileSync(path.join(dir,'chapters.ffmeta'),meta.join('\n')+'\n')
  writeFileSync(path.join(release,'今夜有鲸-章节字幕.srt'),'\uFEFF'+srt.join('\n'))
  const body=`${ui?'【双耳 ASMR】今夜有鲸｜大肥鱼的鲸尾拂耳与水豆腐 · 30 分钟物理建模助眠｜附源码':'《今夜有鲸》大肥鱼的 30 分钟双耳 ASMR｜鲸尾拂耳、棉签采耳、水豆腐、羽毛与轻吻'}

戴上耳机，把音量调到舒服的位置。今晚的第一阵风，是鲸尾从右耳拂过。

前 36 秒是九个片段的预览。想直接听正片从 00:36 开始，想看鲸尾可以跳到 04:12 和 26:12。第二段里，尾鳍从右耳缓缓滑到左耳，沿着耳缘绕圈，再回到右耳轻压。

${ui?'右侧可以看到双耳波形、频谱和发声时的动作参数。前 36 秒会依次演示几个面板，正片保留常驻界面。\n\n源码、160 段动作谱及声源复算清单\nhttps://github.com/ponder-j/model-asmr\n下载后可用 Node.js 24 运行 node tools/night/verify-source.mjs --quick，复算正片开头 11 秒。线上视频经过有损编码，校验在编码之前进行。\n\n':''}${timeLine}

关于声音
这一场由鲸眠的双耳模型合成。刷毛摩擦、木槌碰撞、水袋里的晃动和尾鳍回弹都由动作驱动。弹舌和轻吻在耳边隔空完成，用程序模拟唇舌的释压和气流。没有采入真人主播的表演音轨，也没有使用生成式音频模型。动作编排和程序制作由 Codex 协助完成，角色基于提供的大肥鱼设定图，画面使用 AI 辅助绘制、MiniMax H3 动作帧与 Three.js 场景。

测量数据
Hark Braren 与 Janina Fels，RWTH Aachen University，KEMAR 三维扫描。提取并处理耳廓接触面。
https://publications.rwth-aachen.de/record/807373
CC BY 4.0　https://creativecommons.org/licenses/by/4.0/

Johannes M. Arend，TH Köln，Neumann KU100 近场 HRIR。插值、分离时延并截短量化，用于双耳定位。
https://audiogroup.web.th-koeln.de/ku100nfhrir.html
原 SOFA 元数据 CC BY-SA 3.0　https://creativecommons.org/licenses/by-sa/3.0/
派生滤波表 CC BY-SA 4.0　https://creativecommons.org/licenses/by-sa/4.0/
`
  writeFileSync(path.join(release,'今夜有鲸-B站标题与简介.txt'),'\uFEFF'+body.replaceAll('\n','\r\n'))
  const capture=JSON.parse(readFileSync(path.join(dir,'capture.json'),'utf8'))
  const cues=JSON.parse(readFileSync(path.join(dir,'master.json'),'utf8')).cues
  const csv=[['片中开始','结束','编号','章节','动作','左手','右手','鲸尾','混响目标','宽度目标','后期增益 dB','响度 LUFS','峰值 dBFS']]
  for(const c of cues){
    const q=capture.chapters[c.chapter-1],entry=chapters[c.chapter-1].score.steps[c.step-1]
    const field=h=>{
      if(!h)return ''
      const prop=catalog[ids.indexOf(h.tool)]
      const desc=[prop.name,h.path?'自定义轨迹':h.path3d?'空间路径':motionName(h.tool,h.motion??prop.action)]
      if(h.zone)desc.push(areas[h.zone])
      if(h.depth)desc.push('深度 '+Math.round(h.depth*100)+'%')
      if(h.distance)desc.push('前后偏移 '+h.distance+' mm')
      if(h.y!==undefined)desc.push('高度 '+h.y)
      if(h.angle)desc.push('握角 '+h.angle+'°')
      if(h.cycles)desc.push(h.cycles+' 周期')
      if(h.pressure!==undefined)desc.push('力度 '+Math.round(h.pressure*100)+'%')
      return desc.join(' · ')
    }
    csv.push([subtitle(c.at+36),subtitle(c.at+c.seconds+36),two(c.chapter)+'-'+two(c.step),q.name,c.name,field(entry.left),field(entry.right),entry.tail?(c.tail==='left'?'左 · ':'右 · ')+field(entry.tail):'',c.mix?.wet??'',c.mix?.spread??'',c.trim,c.master.lufs,c.master.peak])
  }
  writeFileSync(path.join(release,'今夜有鲸-160段动作明细.csv'),'\uFEFF'+csv.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n')
}
function montage(dir){
  const order=highlights.map(c=>'file main-2560/cut-'+c.number+'.mp4\nduration 4\n').join('')
  const list=path.join(dir,'preview.ffconcat')
  writeFileSync(list,'ffconcat version 1.0\n'+order)
  execFileSync('ffmpeg',['-hide_banner','-v','error','-n','-f','concat','-safe','1','-i',list,'-i',path.join(dir,'montage.wav'),
    '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','320k','-ar','48000','-ac','2',
    '-video_track_timescale','60000','-movflags','+faststart','-metadata','title=今夜有鲸 · 精选预览',path.join(release,preview)],{stdio:'inherit',windowsHide:true})
}
function assemble(dir){
  const files=[...highlights.map(c=>'cut-'+c.number),...chapters.map(q=>'chapter-'+q.number)]
  const list=files.map((id,i)=>{
    const file='main-2560/'+id+'.mp4',p=path.join(dir,file)
    if(!existsSync(p))throw Error('Missing reel '+file)
    const row=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,nb_frames,duration,avg_frame_rate','-of','json',p],{windowsHide:true})).streams[0]
    const expected=i<highlights.length?4:chapters[i-highlights.length].end-chapters[i-highlights.length].start
    if(row.width!==2560||row.height!==1440||row.avg_frame_rate!=='60/1'||Number(row.nb_frames)!==expected*60||Number(row.duration)!==expected)throw Error('Timeline mismatch '+file)
    return 'file '+file+'\nduration '+expected+'\n'
  }).join('')
  writeFileSync(path.join(dir,'cuts.ffconcat'),'ffconcat version 1.0\n'+list)
  const args=['-hide_banner','-v','warning','-n','-f','concat','-safe','1','-i',path.join(dir,'cuts.ffconcat'),
     '-i',path.join(dir,'master.wav'),'-f','ffmetadata','-i',path.join(dir,'chapters.ffmeta'),
     '-map','0:v:0','-map','1:a:0','-map_metadata','2','-map_chapters','2','-c:v','copy','-c:a','aac','-b:a','320k',
     '-ar','48000','-ac','2','-video_track_timescale','60000','-movflags','+faststart','-metadata:s:a:0','language=zxx',path.join(release,movie)]
  execFileSync('ffmpeg',args,{stdio:'inherit',windowsHide:true})
}
if(import.meta.main){
  const dir=path.resolve(process.argv[2]||'.local/concert')
  mkdirSync(release,{recursive:true})
  makeDocs(dir)
  console.log(timeLine)
  if(process.argv.includes('--preview'))montage(dir)
  if(process.argv.includes('--assemble'))assemble(dir)
}
