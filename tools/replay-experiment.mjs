// Recreate the experiment locally. No exported code, paths, URLs or scores
// are executed. Only a known pair of resonators and the loss are accepted.
import { readFileSync } from 'node:fs'
import { deepStrictEqual,strictEqual,ok } from 'node:assert'
import {envelope,atlas} from './render.mjs'
import {experiment,difference,probeSeed,probeScore} from '../src/engine/experiment.ts'
import {RATE,STEP} from '../src/engine/studio.ts'

const file=process.argv[2]
const data=file?JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,'')):null
if(data){
  strictEqual(data.version,1)
  strictEqual(data.step,STEP)
  strictEqual(data.sampleRate,RATE)
  deepStrictEqual(data.score,probeScore)
  strictEqual(data.seed,probeSeed)
  ok(typeof data.b?.loss==='number')
}
const run=()=>experiment([envelope,atlas],data?.b.body??'glass',data?.b.loss??1)
const a=experiment([envelope,atlas],'wood',1),b=run(),c=run()
const ab=difference(a,b),bb=difference(b,c)
if(data){
  for(const [key,t] of [['a',a],['b',b]]){
    deepStrictEqual(data[key],{body:t.body,loss:t.loss,dominantHz:t.frequency,t60ms:t.decay})
  }
  strictEqual(data.frames,b.left.length)
  strictEqual(data.points,b.force.length)
  deepStrictEqual(data.difference,ab)
}
deepStrictEqual(bb,{frames:0,ticks:0})
strictEqual(ab.ticks,0)
console.log(JSON.stringify({seed:probeSeed,hz:RATE,technique:'同轨轻叩',A:a.body,B:b.body,loss:b.loss,
  impacts:b.impact.filter(n=>n>0).length,points:b.force.length,frames:b.left.length,AB:ab,repeatB:bb},null,2))
