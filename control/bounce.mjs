import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Studio, RATE } from '../src/engine/studio.ts'
import { defaults } from '../src/engine/models.ts'
import { props } from '../src/engine/score.ts'
import { parseScore, totalSeconds, mixSchema } from './schema.mjs'

export const root=fileURLToPath(new URL('../',import.meta.url))
function load(name) {
  const b=fs.readFileSync(path.join(root,'src/assets',name+'.bin'))
  return new Int16Array(b.buffer,b.byteOffset,b.byteLength/2)
}

export function wavHeader(rate,frames) {
  const h=Buffer.alloc(44)
  h.write('RIFF')
  h.writeUInt32LE(frames*4+36,4)
  h.write('WAVEfmt ',8)
  h.writeUInt32LE(16,16)
  h.writeUInt16LE(1,20)
  h.writeUInt16LE(2,22)
  h.writeUInt32LE(rate,24)
  h.writeUInt32LE(rate*4,28)
  h.writeUInt16LE(4,32)
  h.writeUInt16LE(16,34)
  h.write('data',36)
  h.writeUInt32LE(frames*4,40)
  return h
}

export function bounce(value, file, settings={}, seed=24683) {
  const score=parseScore(value)
  const seconds=totalSeconds(score)
  if (seconds>7200) throw new Error('每次导出最多 2 小时')
  const studio=new Studio(load('contact'),load('ku100'),seed)
  const {timer,tool,...rest}=mixSchema.parse(settings)
  studio.send({type:'settings',value:{...defaults,...rest,tool:tool?props.indexOf(tool):0}})
  studio.send({type:'score',score:{...score,end:'pause'},append:false})
  studio.send({type:'run',value:true})
  const length=Math.round((seconds+.1)*RATE)
  const l=new Float32Array(1024),r=new Float32Array(1024),buf=Buffer.alloc(l.length*4)
  let peak=0,ls=0,rs=0
  fs.mkdirSync(path.dirname(file),{recursive:true})
  const fd=fs.openSync(file,'wx')
  try {
    fs.writeSync(fd,wavHeader(RATE,length))
    for(let i=0;i<length;i+=l.length) {
      studio.render(l,r)
      const n=Math.min(l.length,length-i)
      for(let j=0;j<n;j++) {
        peak=Math.max(peak,Math.abs(l[j]),Math.abs(r[j]))
        ls+=l[j]**2
        rs+=r[j]**2
        buf.writeInt16LE(Math.round(l[j]*32767),4*j)
        buf.writeInt16LE(Math.round(r[j]*32767),4*j+2)
      }
      fs.writeSync(fd,buf,0,4*n)
    }
  } finally { fs.closeSync(fd) }
  const db=power=>Number((10*Math.log10(Math.max(power,1e-12))).toFixed(2))
  return {file:path.resolve(file),seconds:length/RATE,rate:RATE,peakDb:db(peak*peak),rmsDb:[db(ls/length),db(rs/length)]}
}
