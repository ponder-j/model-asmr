// Local companion to the recorded show. All traces come from the solver
// snapshots and the stereo master. There are no external requests.
import fs from 'node:fs'
import path from 'node:path'
import {catalog,areas} from '../../src/engine/catalog.ts'
import {observation} from '../../src/engine/observations.ts'
import {all,release,movie} from './edition.mjs'
import parts from './highlights.json' with {type:'json'}

const dir=process.argv[2]||'.local/concert'
const rate=20,n=48000/rate
const recording=JSON.parse(fs.readFileSync(path.join(dir,'capture.json')))
const library=[],lookup=new Map()
const pcm=fs.openSync(path.join(dir,'master.wav'),'r')
const header=Buffer.alloc(1024)
fs.readSync(pcm,header,0,header.length,0)
const start=header.indexOf('data')+8
if(start<8||header.readUInt16LE(34)!==24)throw Error('Expected stereo 24-bit PCM')
const bytes=Buffer.alloc(n*6)
const db=x=>Number((10*Math.log10(Math.max(1e-12,x))).toFixed(1))
function readLevel(k){
  if(fs.readSync(pcm,bytes,0,bytes.length,start+bytes.length*k)!==bytes.length)throw Error('Missing audio '+k)
  let l=0,r=0
  for(let i=0;i<bytes.length;i+=6){
    l+=bytes.readIntLE(i,3)**2
    r+=bytes.readIntLE(i+3,3)**2
  }
  return [db(l/n/2**46),db(r/n/2**46)]
}
function item(p,f,i){
  if(!p)return null
  if(i<2&&(!f.visible[i]||(catalog[p.tool].player==='mouth'&&f.lips&&f.lips.side!==(i===0?-1:1))))return null
  const o=observation(p,f.trace.sources[i])
  const label=(i===0?'左 · ':i===1?'右 · ':'')+catalog[p.tool].name
  const motion=o.motion+(p.zone==='roam'?'':' · '+areas[p.zone])
  const key=[i,p.tool,p.technique,p.zone].join('/')
  let index=lookup.get(key)
  if(index===undefined){
    index=library.length
    lookup.set(key,index)
    library.push({name:label,motion,note:o.note,labels:o.lanes.map(l=>l.label)})
  }
  return [index,...o.lanes.map(l=>Math.round(l.amount*255)),...o.lanes.map(l=>l.value),
    p.zone==='canal'?Number((p.insertion*10).toFixed(1)):null]
}
const at=[]
for(const {number} of recording.chapters){
  const rows=fs.readFileSync(path.join(dir,number+'.jsonl'),'utf8').trim().split('\n')
  for(let i=1;i<rows.length;i+=3){
    const f=JSON.parse(rows[i])
    at.push([Math.round(f.trace.wet*100),Math.round(f.trace.spread*100),f.score.index,
      item(f.hands[0],f,0),item(f.hands[1],f,1),item(f.tail,f,2)])
  }
}
if(at.length!==rate*1764)throw Error('Mismatched solver trace length')
const frames=[]
for(let i=0;i<1800*rate;i++){
  const cut=i<36*rate?parts[Math.floor(i/(4*rate))]:undefined
  const origin=cut?Math.round((recording.chapters[cut.chapter-1].start-36+cut.seconds)*rate)+i%(4*rate):i-36*rate
  frames.push([origin,...readLevel(i),...at[origin]])
}
fs.closeSync(pcm)
const chapters=all.map(({start,end,number,name,action})=>({start,end,number,name,action}))
const cues=recording.counters.map(c=>({chapter:c.chapter,label:c.name,step:c.step,start:36+c.at,seconds:c.seconds}))
const data={rate,library,frames,chapters,cues,parts}
const logo=fs.readFileSync('public/whale.svg','utf8')
const page=fs.readFileSync('tools/night/review.html','utf8')
  .replace('<!--WHALER-->',logo).replace('MAGIC_VIDEO',movie)
  .replace('/*CAPTURE*/',JSON.stringify(data).replaceAll('<','\\u003c'))
fs.writeFileSync(path.join(release,'今夜有鲸-声源回看.html'),page)
console.log(frames.length,'synchronised intervals,',library.length,'source presentations,',Math.round(Buffer.byteLength(page)/1024)+' KiB')
