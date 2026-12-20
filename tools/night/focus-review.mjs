// Review excerpts only. Recut from the final picture reels and their
// exact 48 kHz master, with a 40 ms edge ramp at each discontinuity.
import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {hands,release} from './edition.mjs'
import {chapters} from './show.mjs'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2]||'.local/final-ui')
const pieces=hands?[[6,19,5],[6,68,6],[6,107,7],[7,0,3],[13,89,9]]:[[6,19,12],[6,71,4],[11,12,10],[11,62,4]]
const out=join(release,hands?'重点审看-捂耳与换手-30秒.mp4':'重点审看-搓手捂耳与口腔音-30秒.mp4')
const ff=['-hide_banner','-nostdin','-loglevel','error','-n','-filter_complex_threads','3']
let filters='',concat='',total=0
for(const [i,[id,t,seconds]] of pieces.entries()){
  const chapter=chapters[id-1]
  assert.ok(chapter.start+t+seconds<=chapter.end)
  ff.push('-ss',String(t),'-t',String(seconds),'-threads','2','-i',join(root,'main-2560','chapter-'+id+'.mp4'))
  ff.push('-ss',String(chapter.start+t),'-t',String(seconds),'-i',join(root,'master.wav'))
  filters+='['+2*i+':v]trim=end_frame='+seconds*60+',setpts=PTS-STARTPTS[v'+i+'];'
  const lead=hands&&i===3?'':',afade=t=in:d=0.04'
  const end=hands&&i===2?'':',afade=t=out:st='+(seconds-.04)+':d=0.04'
  filters+='['+(2*i+1)+':a]atrim=end_sample='+seconds*48000+',asetpts=PTS-STARTPTS'+lead+end+'[a'+i+'];'
  concat+='[v'+i+'][a'+i+']'
  total+=seconds
}
assert.equal(total,30)
filters+=concat+'concat=n='+pieces.length+':v=1:a=1[vout][aout]'
ff.push('-filter_complex',filters,'-map','[vout]','-map','[aout]',
 '-c:v','libx264','-crf','16','-preset','fast','-threads','6','-tune','animation','-pix_fmt','yuv420p',
 '-r','60','-color_range','tv','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',
 '-c:a','aac','-b:a','320k','-ac','2','-ar','48000','-metadata',hands?'title=重点审看 · 搓手、捂耳与换手':'title=重点审看 · 搓手、捂耳与口腔音','-movflags','+faststart',out)
execFileSync('ffmpeg',ff,{stdio:'inherit',windowsHide:true})
const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_type,nb_frames,duration','-of','json',out],{windowsHide:true}))
assert.equal(Number(probe.streams.find(v=>v.codec_type==='video').nb_frames),1800)
assert.ok(probe.streams.every(s=>Math.abs(Number(s.duration)-30)<.001))
console.log(out,probe.streams)
