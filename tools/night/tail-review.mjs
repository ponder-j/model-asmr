// A continuous two-minute review of the revised performance, reusing
// the exact compressed picture and the corresponding 48 kHz master.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import {all,release,solo} from './edition.mjs'
if(!solo)throw Error('Pass the isolated take directory and --solo')
const chapter=all[14]
const dir=path.resolve(process.argv[2])
const duration=chapter.end-chapter.start
assert.equal(duration,120)
const source=path.join(dir,'main-2560','chapter-14.mp4')
const file=path.join(release,'重点审看-鲸尾独奏-2分钟.mp4')
const meta=[';FFMETADATA1','title=今夜有鲸 · 潮汐再来','artist=鲸眠 ASMR']
let t=0
for(const s of chapter.score.steps){
  assert.ok(!s.left&&!s.right)
  const end=t+Math.round(s.seconds*1000)
  meta.push('[CHAPTER]','TIMEBASE=1/1000','START='+t,'END='+end,'title='+s.label)
  t=end
}
assert.equal(t,120000)
const chapters=path.join(dir,'tail-chapters.ffmeta')
fs.writeFileSync(chapters,meta.join('\n')+'\n')
execFileSync('ffmpeg',['-nostdin','-n','-v','error','-i',source,
  '-ss',String(chapter.start),'-t',String(duration),'-i',path.join(dir,'master.wav'),
  '-f','ffmetadata','-i',chapters,'-map','0:v:0','-map','1:a:0','-map_metadata','2','-map_chapters','2',
  '-c:v','copy','-c:a','aac','-b:a','320k','-ar','48000','-ac','2',
  '-video_track_timescale','60000','-movflags','+faststart',file],{stdio:'inherit',windowsHide:true})
const {streams,chapters:marks}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries',
  'stream=codec_type,nb_frames,duration:chapter=start_time,end_time:chapter_tags=title','-of','json',file],{windowsHide:true}))
assert.equal(Number(streams.find(s=>s.codec_type==='video').nb_frames),duration*60)
assert.equal(Number(streams.find(s=>s.codec_type==='audio').duration),duration)
assert.deepEqual(marks.map(m=>m.tags.title),chapter.score.steps.map(s=>s.label))
console.log('Tail review',duration,'seconds',marks.length,'cues')
