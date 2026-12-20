// Capture the actual state following each 800 stereo frames. Keeping
// state next to the PCM prevents asynchronous re-recording drift.
import fs from 'node:fs'
import path from 'node:path'
import {createStudio} from '../render.mjs'
import {RATE} from '../../src/engine/studio.ts'
import {full,chapters,previewLength,title} from './show.mjs'
const dest=path.resolve(process.argv[2]||'.local/night')
fs.mkdirSync(dest,{recursive:true})
const fps=60,n=RATE/fps
const studio=createStudio()
studio.send({type:'score',score:full,append:false})
const l=new Float32Array(n),r=l.slice(),buf=Buffer.alloc(n*8)
let frame=0
const counters=[],summary=[],poseCheck=[]
const out=fs.openSync(path.join(dest,'studio.f32'),'wx')
try{
for(const chapter of chapters){
  const shots=fs.openSync(path.join(dest,chapter.number+'.jsonl'),'wx')
  const time=frame/fps
  if(chapter.start!==time+previewLength)throw Error('clock slip')
  let peak=0,l2=0,r2=0,maxStep=0,idx=0
  let checkpoint
  try{
    for(const [j,step] of chapter.score.steps.entries()){
      const count=Math.round(step.seconds*fps)
      if(Math.abs(count-step.seconds*fps)>1e-5)throw Error(step.label+' is not frame-exact')
      const cue={chapter:chapter.number,step:j+1,name:step.label,seconds:step.seconds,at:frame/fps,
        left:step.left?.tool,right:step.right?.tool,tail:step.tail?.side,turn:step.turn,mix:step.mix}
      counters.push(cue)
      for(let k=0;k<count;k++){
        studio.render(l,r)
        const f=studio.frame()
        if(Math.abs(f.trace.frames-(frame+1)*n)>.5)throw Error('PCM clock')
        for(let i=0;i<n;i++){
          peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
          l2+=l[i]*l[i]
          r2+=r[i]*r[i]
          buf.writeFloatLE(l[i],8*i)
          buf.writeFloatLE(r[i],8*i+4)
        }
        if(!Number.isFinite(peak))throw Error('bad PCM '+frame)
        fs.writeSync(out,buf)
        fs.writeSync(shots,JSON.stringify(f)+'\n')
        if(checkpoint){
          for(let hand=0;hand<2;hand++){
            const prev=checkpoint.hands[hand],next=f.hands[hand]
            if(!checkpoint.visible[hand]||!f.visible[hand]||prev.tool!==next.tool||prev.swap>.1||next.swap>.1)continue
            const movement=Math.hypot(...prev.xyz.map((v,i)=>next.xyz[i]-v))
            if(movement>maxStep){maxStep=movement;idx=frame}
            if(movement>25)poseCheck.push([chapter.number,step.label,hand,frame/fps,movement])
          }
        }
        checkpoint=f
        frame++
      }
    }
  }finally{fs.closeSync(shots)}
  const db=v=>+(10*Math.log10(v)).toFixed(2)
  const summaryLine={chapter:chapter.number,at:time,frames:frame-time*fps,peak:db(peak*peak),rms:[db(l2/(frame-time*fps)/n),db(r2/(frame-time*fps)/n)],maxStep:+maxStep.toFixed(2),atMax:+(idx/fps).toFixed(2)}
  summary.push(summaryLine)
  console.log(chapter.name,JSON.stringify(summaryLine))
}
}finally{fs.closeSync(out)}
fs.writeFileSync(path.join(dest,'capture.json'),JSON.stringify({title,rate:RATE,fps,frames:frame,duration:frame/fps,maxGainReduction:studio.maxGainReduction,chapters:chapters.map(({score,...meta})=>meta),summary,counters,poseCheck},null,2))
console.log('Rendered',frame,'pictures,',frame*n,'stereo frames,',poseCheck.length,'large displacements')
