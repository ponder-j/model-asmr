import {openCamera,loadChapter,writeJpeg,fps} from './capture.mjs'
import fs from 'node:fs'
import {chapters} from './show.mjs'

const dir=process.argv[2]||'.local/night2'
const c=await openCamera()
try{
  for(const [n,sec,cut,name] of [[3,8,1,'鲸尾拂耳'],[1,2,2,'化妆刷'],[6,2,5,'掌心轻搓'],[4,1.65,4,'木槌与水晶'],[7,62,6,'棉签采耳'],[11,66.5,8,'轻吻'],[14,41.5,9,'尾鳍绕左耳'],[15,101,0,'晚安']]){
    if(!fs.existsSync(dir+'/'+n+'.jsonl'))continue
    const {score,...s}=chapters[n-1],poses=loadChapter(dir,s)
    const i=Math.round(sec*fps)
    const r=await c.shot(poses[i],s,i,{name,time:1.8,number:cut},true)
    writeJpeg(dir+'/hero'+n+'.jpg',r.main)
    writeJpeg(dir+'/pre'+n+'.jpg',r.preview)
  }
}finally{await c.close()}
