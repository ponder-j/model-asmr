// Render one deterministic stereo probe per gesture through the same engine
// as the AudioWorklet. Optional folder and duration in seconds, no playback.
import fs from 'node:fs'
import path from 'node:path'
import {createStudio} from './render.mjs'
import {catalog} from '../src/engine/catalog.ts'
import {RATE} from '../src/engine/studio.ts'
const out=path.resolve(process.argv[2]||'.local/bank')
const seconds=Number(process.argv[3]||12)
if(!Number.isFinite(seconds)||seconds<2||seconds>120)throw new RangeError('Use 2 to 120 seconds')
fs.mkdirSync(out,{recursive:true})
let list=[]
for(const [tool,instrument] of catalog.entries()){
  for(const technique of instrument.options) {
    const studio=createStudio({tool,technique})
    const frames=Math.round(seconds*RATE)
    const l=new Float32Array(frames),r=l.slice()
    studio.render(l,r)
    const data=new Float32Array(frames*2)
    let peak=0,energy=0
    for(let i=0;i<frames;i++){
      data[2*i]=l[i]; data[2*i+1]=r[i]
      peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))
      energy+=l[i]*l[i]+r[i]*r[i]
    }
    if(!(peak>.0001&&peak<.681&&Number.isFinite(energy)))throw Error('invalid '+instrument.id+' '+technique)
    const main=technique===instrument.action
    const file=String(tool)+(main?'':'-'+technique)+'.raw'
    fs.writeFileSync(path.join(out,file),data)
    list.push({tool,id:instrument.id,technique,main,file,seconds,peak,rms:Math.sqrt(energy/frames/2),reduction:studio.maxGainReduction})
  }
}
fs.writeFileSync(path.join(out,'bank.json'),JSON.stringify(list,null,2))
console.log('Rendered',list.length,'methods for',catalog.length,'instruments,',seconds,'seconds each.')
