import { z } from 'zod'
import { props } from '../src/engine/score.ts'

import {catalog,indexFor,motions,areas,isAir,earTools} from '../src/engine/catalog.ts'
const names=catalog.flatMap(c=>[c.name,...(c.aliases||[])])
const id=z.enum([...props,...names]).transform(name=>props[indexFor(name)])
const unit=z.number().min(0).max(1)
const signed=z.number().min(-1).max(1)
const point=z.tuple([unit,signed,signed,signed]).describe('Normalized [time, outwards, height, pressure]. Negative pressure means lift.')
const waypoint=z.tuple([unit,z.number().min(19).max(218),z.number().min(-66).max(100),z.number().min(-91).max(115),unit])
const zone=z.enum(Object.keys(areas)).describe('Pinna target: roam, rim (helix), bowl (concha) or canal')
export const track=z.strictObject({
  tool:id,
  motion:z.enum(Object.keys(motions)).optional(),
  zone:zone.optional(),
  depth:unit.optional().describe('Virtual insertion, 0 at canal entrance, 1 at instrument limit'),
  distance:z.number().min(-100).max(100).optional().describe('Air or mouth offset in mm, positive toward listener. For mouth, negative values back away from the ear.'),
  path3d:z.array(waypoint).min(2).max(128).optional().describe('Air motion [time 0..1, outward mm, height mm, toward camera mm, squeeze 0..1]'),
  cycles:z.number().int().min(1).max(120).optional(),
  timing:z.array(z.number().min(.2).max(2)).min(2).max(16).optional().describe('Relative speeds at equal time intervals; area is normalized to preserve cycles.'),
  pressure:unit.optional().describe('Force multiplier, defaults to 0.79'),
  x:signed.optional(), y:signed.optional(), dx:signed.optional(),dy:signed.optional(),
  phase:unit.optional().describe('Offset within one cycle'),
  angle:z.number().min(18).max(52).optional().describe('Grip elevation in degrees'),
  curve:z.enum(['smooth','linear']).optional(),
  path:z.array(point).min(2).max(128).optional().describe('Free trajectory, first time 0 and last time 1, strictly increasing')
}).superRefine((t,c)=>{
  const m=catalog[indexFor(t.tool)]
  if(t.zone&&t.zone!=='roam'&&!earTools.includes(m.id))c.addIssue({code:'custom',message:'Select an ear tool for this target'})
  if(t.depth!=null&&t.zone!=='canal')c.addIssue({code:'custom',message:'depth is for zone canal'})
  if(t.path3d){
    if(t.path||!isAir(t.motion??m.action)||m.player==='tail')c.addIssue({code:'custom',message:'path3d requires one free-space motion such as shake'})
    if(t.path3d[0][0]!==0 || t.path3d.at(-1)[0]!==1 || t.path3d.some(([v],i)=>i&&v<=t.path3d[i-1][0]))c.addIssue({code:'custom',message:'path3d times must increase strictly from 0 to 1'})
  }
  if((t.motion==='patter'&&m.id!=='mouth')||(t.motion==='peck'&&m.id!=='kiss'))
    c.addIssue({code:'custom',message:'patter belongs to mouth and peck belongs to kiss'})
  if(t.motion && isAir(t.motion) && !m.options.includes(t.motion)) c.addIssue({code:'custom',message:'Available techniques: '+m.options.join(', ')})
  if(!t.path) return
  if(t.motion || ['x','y','dx','dy'].some(k=>t[k]!=null)) c.addIssue({code:'custom',message:'Use a path or motion parameters, not both'})
  if(t.path[0][0]!==0 || t.path.at(-1)[0]!==1 || t.path.some(([v],i)=>i && v<=t.path[i-1][0])) {
    c.addIssue({code:'custom',message:'Path times must strictly increase from 0 to 1'})
  }
})
export const cue=z.strictObject({
  seconds:z.number().min(.25).max(180),
  label:z.string().max(56).optional(),
  ease:z.number().min(.1).max(3).optional().describe('Blend the physical target into this cue over this many seconds, up to a quarter of the cue.'),
  turn:z.enum(['away','home']).optional().describe('Silent full-body transition to the whale tail or back to the front. Separate cue with both hands resting.'),
  mix:z.strictObject({
    wet:unit.optional(),spread:unit.optional(),gainDb:z.number().min(-24).max(6).optional(),
    ramp:z.number().min(0).max(15).optional()
  }).optional().describe('Per-cue reverb, width and gain trim. Ramp is settling time in seconds. Does not change the listener volume.'),
  left:track.optional(),right:track.optional(),
  tail:track.safeExtend({tool:z.literal('tail').default('tail'),side:z.enum(['left','right'])}).optional().describe('One whale tail. The performer turns and rests both hands on her lap. Use a separate cue for hand props.')
}).superRefine((step,c)=>{
  if(step.turn&&(step.left||step.right||step.tail))c.addIssue({code:'custom',message:'Rest the hands and tail during turn'})
  if(step.left?.tool==='tail'||step.right?.tool==='tail')c.addIssue({code:'custom',message:'Use tail: {side:"left" or "right", ...}, not left.tool or right.tool for the single whale tail'})
  for(const key of ['left','right','tail']) {
    const t=step[key]
    if(!t) continue
    let speed=t.cycles??1
    if(t.timing){
      if(!t.cycles)c.addIssue({code:'custom',message:'timing requires cycles'})
      const q=t.timing,mean=q.slice(1).reduce((n,r,i)=>n+.5*(q[i]+r),0)/(q.length-1)
      speed*=Math.max(...q)/mean
    }
    if(speed>step.seconds*5+1e-8) c.addIssue({code:'custom',message:'Maximum 5 cycles per second'})
  }
})
export const scoreSchema=z.strictObject({
  title:z.string().max(60).optional(),
  fadeOut:z.number().min(0).max(180).optional().describe("Fade the final seconds to silence"),
  end:z.enum(['pause','rest','auto']).optional().describe('pause on finish (default), rest while waiting for more, or return to auto mode'),
  steps:z.array(cue).min(1).max(256)
})
export const mixSchema=z.strictObject({
  tool:id.optional(),volume:unit.optional(),muted:z.boolean().optional(),
  technique:z.enum(['auto',...Object.keys(motions)]).optional(),
  zone:zone.optional(),insertion:unit.optional(),
  force:unit.optional(),tempo:z.number().min(.45).max(1.6).optional(),
  focus:z.enum(['left','right','both','alternate']).optional(),
  spread:unit.optional(),wet:unit.optional(),
  timer:z.number().min(0).max(14400).optional().describe('Playing seconds left, 0 cancels the sleep timer'),
  cycle:z.union([z.literal(0),z.number().int().min(10).max(1800)]).optional()
})
export const transport=z.enum(['play','pause','stop','auto','touch'])
export const runSchema=z.strictObject({
  score:scoreSchema,
  append:z.boolean().default(false).describe('Append instead of interrupting the current take'),
  play:z.boolean().default(true).describe('Start now if the audio device has been unlocked')
})
export const command=z.discriminatedUnion('type',[
  z.strictObject({type:z.literal('perform'), ...runSchema.shape}),
  z.strictObject({type:z.literal('mix'),settings:mixSchema}),
  z.strictObject({type:z.literal('transport'),action:transport}),
  z.strictObject({type:z.literal('listen'),seconds:z.number().min(.25).max(6)})
])
export function parseScore(value) {
  return scoreSchema.parse(value)
}
export function totalSeconds(score) {
  return score.steps.reduce((s,c)=>s+c.seconds,0)
}
export function explanation(err) {
  if(err instanceof z.ZodError) return err.issues.slice(0,5).map(i=>i.path.join('.')+' '+i.message).join(' / ')
  return String(err?.message??err)
}
