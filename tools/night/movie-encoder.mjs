import fs from 'node:fs'
import path from 'node:path'
import {once} from 'node:events'
import {spawn,execFileSync} from 'node:child_process'

export const width=2560,height=1440,fps=60
export function valid(file,frames){
  if(!fs.existsSync(file))return false
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=nb_frames,width,height,avg_frame_rate','-of','json',file],{windowsHide:true})).streams[0]
  return Number(data.nb_frames)===frames&&data.width===width&&data.height===height&&data.avg_frame_rate===fps+'/1'
}
export function movieEncoder(out,name,total){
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
