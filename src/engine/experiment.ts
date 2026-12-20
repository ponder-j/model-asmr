import {defaults, materials} from './models.ts'
import {Studio,RATE,STEP} from './studio.ts'
import {ids} from './catalog.ts'
import type {Score} from './score.ts'

// Both takes run the very same physical stylus over the ear surface. Only
// the acoustic resonator is exchangeable. A fixed trajectory alone would
// not guarantee a matching force if we also swapped the mass or stiffness.
const frames=RATE*2
export const probeSeed=724183
export const probeScore:Score={
  title:'同轨轻叩',fadeOut:.08,end:'pause',
  steps:[{seconds:2,left:{tool:'wood',cycles:1,pressure:.72,path:[
    [0,.17,.08,-.52],[.088,.17,.08,-.39],[.119,.17,.08,.72],[.167,.17,.08,-.45],
    [.40,.17,.08,-.55],[.446,.17,.08,-.47],[.468,.17,.08,.92],[.512,.17,.08,-.44],
    [1,.17,.08,-.5]
  ]}}]
}
export type Resonator='wood'|'glass'
export function experiment(tables:[Int16Array,Int16Array],body:Resonator,loss:number){
  if(!['wood','glass'].includes(body)||!Number.isFinite(loss)||loss<.5||loss>3)throw Error('超出实验范围')
  const studio=new Studio(...tables,probeSeed)
  studio.send({type:'settings',value:{...defaults,tool:ids.indexOf('wood'),wet:0,volume:.42}})
  const modes=materials[ids.indexOf(body)].modes
  studio.voices[0].setResponse(modes,loss)
  studio.send({type:'score',score:probeScore,append:false})
  studio.send({type:'run',value:true})
  const left=new Float32Array(frames),right=new Float32Array(frames)
  const force=new Float32Array(frames/STEP),impact=force.slice()
  const l=new Float32Array(STEP),r=new Float32Array(STEP)
  const hand=studio.hands[0]
  for(let i=0;i<frames;i+=STEP){
    studio.render(l,r)
    force[i/STEP]=hand.p.force
    impact[i/STEP]=hand.impact
    left.set(l,i);right.set(r,i)
  }
  const dominant=modes.reduce((a,b)=>a[2]<b[2]?b:a)
  return {left,right,force,impact,body,loss,frequency:dominant[0],decay:Math.round(dominant[1]*1000/loss)}
}
export type Trial=ReturnType<typeof experiment>
export function difference(a:Trial,b:Trial){
  let frames=0,ticks=0
  for(let i=0;i<a.left.length;i++)if(a.left[i]!==b.left[i]||a.right[i]!==b.right[i])frames++
  for(let i=0;i<a.force.length;i++)if(a.force[i]!==b.force[i]||a.impact[i]!==b.impact[i])ticks++
  return {frames,ticks}
}
