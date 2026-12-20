import fs from 'node:fs'
import {Studio,RATE} from '../src/engine/studio.ts'
import {defaults,materials} from '../src/engine/models.ts'

export const to16 = xs => new Int16Array(xs.buffer,xs.byteOffset,xs.length/2)
export const envelope=to16(fs.readFileSync('src/assets/contact.bin'))
export const atlas=to16(fs.readFileSync('src/assets/ku100.bin'))
export const createStudio=(overrides={},seed)=>{
  const studio=new Studio(envelope,atlas,seed)
  studio.send({type:'settings',value:{...defaults,...overrides}})
  studio.send({type:'run',value:true})
  return studio
}

function bounce(tool,seconds) {
  const studio=createStudio({tool})
  const l=new Float32Array(128),r=new Float32Array(128)
  const data=new Float32Array(Math.round(seconds*RATE)*2)
  let peak=0, sum=0, hits=0, peakForce=0, peakSpeed=0,peakHit=0, contact=0
  const start=performance.now()
  for(let i=0;i<data.length/2;i+=128) {
    studio.render(l,r)
    for (const {p} of studio.hands) {
      peakSpeed=Math.max(peakSpeed,p.speed)
      peakForce=Math.max(peakForce,p.force)
      if (p.hit>peakHit)peakHit=p.hit
      if (p.force>.01)contact++
      if (p.hit>.05 && p.hit>hits)hits++
    }
    for(let j=0;j<128;j++) {
      data[2*(i+j)]=l[j];data[2*(i+j)+1]=r[j]
      peak=Math.max(peak,Math.abs(l[j]),Math.abs(r[j]))
      sum+=l[j]*l[j]+r[j]*r[j]
    }
  }
  console.log(materials[tool].name, {peak:peak.toFixed(3),rms:(10*Math.log10(sum/data.length)).toFixed(2),peakForce:peakForce.toFixed(2),peakSpeed:peakSpeed.toFixed(2), peakHit:peakHit.toFixed(2), contact:(contact*64/(seconds*RATE)).toFixed(2),reduction:studio.maxGainReduction.toFixed(3),cpu:((performance.now()-start)/(seconds*10)).toFixed(1)+'%'})
  fs.writeFileSync('.local/'+tool+'.raw',data)
}

if(import.meta.main){
  fs.mkdirSync('.local',{recursive:true})
  for(let i=0;i<materials.length;i++)bounce(i,Number(process.argv[2]||14))
}
