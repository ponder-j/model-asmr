import {bounce} from '../control/bounce.mjs'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import night from '../examples/night.json' with {type:'json'}
import fluke from '../examples/fluke.json' with {type:'json'}
import duet from '../examples/whale.json' with {type:'json'}
import tide from '../examples/tide.json' with {type:'json'}
import water from '../examples/water.json' with {type:'json'}
import ears from '../examples/ears.json' with {type:'json'}
const target=process.argv[2]||'takes'
fs.mkdirSync(target,{recursive:true})
function render(score,name) {
  const file=path.join(target,name+'.wav')
  if(!fs.existsSync(file))console.log(bounce(score,file))
  return file
}
for(const [take,name] of [[tide,'月潮'],[duet,'鲸尾与羽毛'],[fluke,'鲸尾独奏']])render(take,name)
render(water,'水豆腐-近远之间')
render(ears,'棉签-由外到内')
const mp3=path.join(target,'深海晚安场.mp3')
if(!fs.existsSync(mp3)){
  const wave=render(night,'深海晚安场')
  const done=spawnSync('ffmpeg',['-hide_banner','-loglevel','warning','-n','-i',wave,
    '-metadata','title=深海晚安场','-metadata','artist=大肥鱼','-metadata','album=鲸眠 ASMR',
    '-codec:a','libmp3lame','-b:a','256k','-ar','48000',mp3],{stdio:'inherit'})
  if(done.status!==0)throw new Error('请检查 FFmpeg 安装。无损 WAV 已生成。')
  console.log(mp3)
}
