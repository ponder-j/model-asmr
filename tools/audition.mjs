// Build listening copies strictly from local synthesized PCM. No reference
// recordings, no normalisation that would mask differences between tools.
import fs from 'node:fs'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {catalog,motionName} from '../src/engine/catalog.ts'
import {RATE} from '../src/engine/studio.ts'
const source=path.resolve(process.argv[2]||'.local/bank')
const target=path.resolve(process.argv[3]||'takes/逐件试听')
const prefer='brush feather goose snow swab lash straw sponge heart red wipe pin spikes palms cover wood spoon stick glass ridge cone cards tape tube crinkle sand sachet soup tofu sakura stream goo candy mouth hollow lick kiss tail'.split(' ')
const order=[...new Set([...prefer,...catalog.map(t=>t.id)])].filter(id=>catalog.some(t=>t.id===id))
const bank=JSON.parse(fs.readFileSync(path.join(source,'bank.json'),'utf8'))
fs.mkdirSync(target,{recursive:true})
const two=n=>String(n).padStart(2,'0')
const ts=t=>two(Math.floor(t/60))+':'+two(t%60)
const volume='鲸眠 · 道具试听'
const filenames=[]
const chapterSeconds=8
const chapterData=[]
let words='',info=';FFMETADATA1\ntitle='+volume+'\nartist=大肥鱼\n'
function encode(file,title,input,chapters){
  const output=path.join(target,file)
  if(fs.existsSync(output))throw Error('已有文件 '+output)
  const proc=spawnSync('ffmpeg',['-n','-hide_banner','-loglevel','error','-f','f32le','-ar',String(RATE),'-ac','2','-i','pipe:0',
    ...(chapters?['-i',chapters,'-map_metadata','1','-map_chapters','1']:[]),'-map','0:a',
    '-metadata','artist=大肥鱼','-metadata','title='+title,'-metadata','album='+volume,
    '-codec:a','libmp3lame','-b:a','256k','-id3v2_version','3',output],{windowsHide:true,input})
  if(proc.status!==0)throw Error(proc.error?.message||proc.stderr.toString())
}
function fade(raw){
  const c=Float32Array.from(raw)
  const n=c.length/2
  for(let i=0;i<n;i++){
    const level=Math.min(1,i/(.095*RATE),(n-1-i)/(.22*RATE))
    const gain=level*level*(3-2*level)
    c[2*i]*=gain;c[2*i+1]*=gain
  }
  return Buffer.from(c.buffer)
}
for(const [i,id]of order.entries()){
  const m=catalog.find(t=>t.id===id)
  const time=i*chapterSeconds
  const name=two(i+1)+'-'+m.name
  for(const action of m.options){
    const entry=bank.find(t=>t.id===id&&t.technique===action)
    if(!entry||entry.seconds<chapterSeconds)throw Error('Missing bank sample '+id+' '+action)
    const bytes=fs.readFileSync(path.join(source,entry.file))
    const raw=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
    const label=m.name+' · '+motionName(id,action)
    const file=name+'-'+motionName(id,action)+'.mp3'
    encode(file,label,fade(raw))
    filenames.push({id,name:m.name,technique:action,label:motionName(id,action),file,main:entry.main,start:ts(time)})
    if(entry.main){
      chapterData.push(fade(raw.subarray(0,2*RATE*chapterSeconds)))
      info+='[CHAPTER]\nTIMEBASE=1/1000\nSTART='+time*1000+'\nEND='+(time+chapterSeconds)*1000+'\ntitle='+label+'\n'
      words+='['+ts(time)+'.00]'+two(i+1)+'　'+label+'\n'
    }
  }
}
if(chapterData.length!==order.length)throw Error('Missing entries')
const meta=path.join(source,'chapters.ffmeta')
fs.writeFileSync(meta,info)
const title='鲸眠-'+order.length+'种声音'
encode(title+'.mp3',volume,Buffer.concat(chapterData),meta)
fs.writeFileSync(path.join(target,title+'.lrc'),words,{flag:'wx'})
fs.writeFileSync(path.join(target,'index.json'),JSON.stringify(filenames,null,2),{flag:'wx'})
console.log(filenames.length,'MP3 gestures,',order.length,'chapters,',chapterData.length*chapterSeconds,'seconds')
