import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {all,release,movie} from './edition.mjs'

const file=path.join(release,movie)
const dir=process.argv[2]||'.local/concert'
const ffprobe=(...args)=>execFileSync('ffprobe',['-v','error',...args,file],{windowsHide:true,maxBuffer:16*1024*1024,encoding:'utf8'})
const {streams,chapters,format}=JSON.parse(ffprobe('-show_entries','format=duration,size:stream=index,codec_name,nb_frames,duration,width,height,avg_frame_rate,channels,sample_rate,time_base,start_time,color_space:chapter=start_time,end_time:chapter_tags=title','-of','json'))
const v=streams.find(q=>q.codec_name==='h264')
const a=streams.find(q=>q.codec_name==='aac')
assert.equal(v.width,2560)
assert.equal(v.height,1440)
assert.equal(v.color_space,'bt709')
assert.equal(v.avg_frame_rate,'60/1')
assert.equal(a.channels,2)
assert.equal(Number(a.sample_rate),48000)
assert.equal(Number(v.nb_frames),108000)
for(const s of [v,a]){
  assert.equal(Number(s.start_time),0)
  assert.ok(Math.abs(Number(s.duration)-1800)<.001)
}
assert.equal(Number(format.duration),1800)
assert.equal(chapters.length,all.length)
for(const [i,ch] of chapters.entries()){
  assert.equal(Number(ch.start_time),all[i].start)
  assert.equal(Number(ch.end_time),all[i].end)
  assert.equal(ch.tags.title,all[i].name+' · '+all[i].action)
}
const scale=v.time_base.split('/').map(Number)
const idx=new Uint8Array(Number(v.nb_frames))
const packetTimes=ffprobe('-select_streams','v:0','-show_entries','packet=pts','-of','csv=p=0').trim().split(/\r?\n/).filter(Boolean)
for(const line of packetTimes){
  const index=Number(line.split(',')[0])*60*scale[0]/scale[1]
  assert.ok(Number.isInteger(index)&&index>=0&&index<idx.length,'Off-grid timestamp '+line)
  assert.equal(idx[index],0,'Duplicate presentation timestamp '+line)
  idx[index]=1
}
assert.equal(idx.indexOf(0),-1,'Missing frame')
const info={durationSeconds:Number(format.duration),sizeBytes:Number(format.size),framesChecked:idx.length,video:v,audio:a,chapterStarts:chapters.map(c=>Number(c.start_time))}
fs.writeFileSync(path.join(dir,'delivery.json'),JSON.stringify(info,null,2))
console.log(JSON.stringify(info,null,2))
