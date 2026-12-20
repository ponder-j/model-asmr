import type {SignalTrace} from './trace.ts'
import type {CandyState} from './candy.ts'
import type {LipPose} from './mouth.ts'
import type {BowlState} from './bowl.ts'
import {catalog} from './catalog.ts'
import type {Motion,Zone} from './catalog.ts'
import type { Playhead, Score, Turn } from './score.ts'
// Simulation units are millimetres, seconds, kilograms and Newtons.
export type Side = -1 | 1
export type Focus = 'both' | 'left' | 'right' | 'alternate'
export type Mode = 'auto' | 'touch'
export type Vec3 = [number, number, number]
export interface Settings {
  tool: number
  mode: Mode
  focus: Focus
  force: number
  tempo: number
  spread: number
  wet: number
  volume: number
  muted: boolean
  cycle: number
  technique: Motion | 'auto'
  zone: Zone
  insertion: number
}
export const defaults: Settings = {
  tool: 0, mode: 'auto', focus: 'both', force: .58, tempo: 1,
  spread: .86, wet: .20, volume: .5, muted: false, cycle: 0, technique:'auto',zone:'roam',insertion:.48
}

export type Gesture = { u: number, v: number, strength: number, gap: number, xyz?:Vec3 }
export interface Pose {
  tool: number, swap: number,
  technique:Motion, zone:Zone, insertion:number,
  lagX:number, lagY:number, turn:number, fill:number, flow:number, beads:number,
  paired:boolean, stroke:number, slide:number,
  bowl?:BowlState,
  candy?:CandyState,
  air:boolean, xyz:Vec3, grip:number, slosh:number, energy:number, phase:number,
  u: number, v: number, w: number, lean: number,
  force: number, speed: number, flex: number, bend: number, hit: number
}
export interface Frame {
  trace:SignalTrace
  turn:Turn|null
  lips:LipPose|null
  score: Playhead | null
  tail: (Pose & {side:Side, curve:number, sway:number}) | null
  visible:[boolean,boolean]
  hands: [Pose, Pose]
  levels: [number,number]
  time: number
  left: number
  tool: number
  running: boolean
  change: number
}
export type Command =
  | { type: 'score', score: Score, append: boolean }
  | { type: 'clear' }
  | { type: 'settings', value: Settings }
  | { type: 'gesture', index: number, data: Gesture | null }
  | { type: 'listener', rotation: [number,number,number,number] }
  | { type: 'timer', seconds: number }
  | { type: 'run', value: boolean }
  | { type: 'record', value: boolean }

export const clamp = (x: number, a=0, b=1) => x < a ? a : x > b ? b : x
export const mix = (a: number,b: number,f: number) => a+(b-a)*f
export const smooth = (x: number) => (x = clamp(x), x*x*(3-2*x))
export const TAU = Math.PI*2
export const SIDE_ANGLE = 43*Math.PI/180
export const EAR_X = 83
export const EAR_Z = 6
const c = Math.cos(SIDE_ANGLE), s = Math.sin(SIDE_ANGLE)

export function position(out: Vec3, side: Side, u: number, v: number, w: number) {
  out[0] = side * (EAR_X + c*u + s*w)
  out[1] = v
  out[2] = EAR_Z - s*u + c*w
  return out
}

// Modes: frequency in Hz, time to -60 dB in seconds, excitation weight.
// These are designed material presets, not measurements of individual tools.
export interface Material {
  name: string
  action: string
  radius: number
  mass: number
  k: number
  exponent: number
  damping: number
  hand: number
  press: number
  mu: number
  grain: number
  rate: number
  air: number
  rub: number
  strike: number
  pulse: number
  modes: number[][]
}

const footprints: Material[] = [
  { name:'绒毛刷', action:'轻扫', radius:13, mass:.012, k:.024, exponent:1.16, damping:.00051,
    hand:.132, press:6.9, mu:.44, grain:.047, rate:37, air:3900, rub:1.42, strike:.045, pulse:3.5,
    modes:[[92,.105,.5],[187,.048,.36],[367,.043,.28],[823,.019,.17],[1560,.010,.12],[2410,.009,.072]] },
  { name:'羽毛', action:'拂过', radius:5, mass:.0045, k:.009, exponent:1.18, damping:.00021,
    hand:.063, press:6.1, mu:.32, grain:.022, rate:12, air:6600, rub:1.41, strike:.023, pulse:2.9,
    modes:[[143,.08,.4],[310,.036,.27],[970,.026,.18],[1892,.016,.20],[3491,.012,.11],[5430,.006,.087]] },
  { name:'棉签', action:'打圈', radius:3, mass:.006, k:.094, exponent:1.1, damping:.0007,
    hand:.153, press:3.7, mu:.56, grain:.072, rate:26, air:2930, rub:1.03, strike:.12, pulse:2.7,
    modes:[[112,.116,.51],[239,.076,.33],[521,.040,.25],[1170,.021,.22],[2145,.013,.15],[3940,.007,.09]] },
  { name:'海绵球', action:'按揉', radius:16, mass:.016, k:.029, exponent:1.23, damping:.00097,
    hand:.195, press:9.6, mu:.73, grain:.157, rate:7.1, air:1740, rub:1.21, strike:.084, pulse:3.9,
    modes:[[83,.142,.68],[162,.085,.42],[308,.055,.26],[691,.023,.16],[1250,.014,.108],[2430,.009,.087]] },
  { name:'小木槌', action:'轻叩', radius:10, mass:.021, k:.49, exponent:1.37, damping:.0016,
    hand:.44, press:2.3, mu:.34, grain:.13, rate:2.4, air:3650, rub:.46, strike:.83, pulse:.44,
    modes:[[152,.105,.22],[341,.124,.41],[537,.137,.74],[853,.10,.68],[1195,.076,.57],[1960,.062,.53],[3280,.034,.37],[5030,.022,.26]] },
  { name:'水晶棒', action:'点触', radius:11, mass:.026, k:.61, exponent:1.43, damping:.0019,
    hand:.51, press:1.9, mu:.27, grain:.048, rate:.7, air:2900, rub:.27, strike:.84, pulse:.39,
    modes:[[138,.135,.42],[366,.117,.37],[739,.64,.62],[1117,.45,.50],[1748,.32,.32],[2576,.26,.23],[3659,.18,.19],[4933,.125,.14]] },
]

// Separate modal banks. A damped wooden bowl, a flexible strip and a glass
// head do not have the same overtones or decay as a scaled maple mallet.
const resonances:Record<string,number[][]>={
  spoon:[[86,.056,.64],[153,.064,.81],[268,.045,.64],[458,.034,.38],[796,.027,.27],[1481,.02,.11],[2510,.011,.06]],
  stick:[[329,.039,.36],[802,.052,.46],[1468,.028,.64],[2160,.047,.32],[3533,.029,.26],[5370,.018,.17]],
  glass:[[134,.064,.49],[372,.052,.15],[982,.092,.12],[1750,.126,.14],[2937,.213,.32],[4247,.185,.62],[5419,.154,.48],[7345,.089,.23]],
  wood:[[145,.08,.29],[321,.083,.47],[551,.103,.69],[804,.063,.57],[1186,.067,.62],[2017,.046,.64],[3040,.031,.38],[4950,.022,.32]]
}

export const materials = catalog.map(c => {
  const m=footprints[c.basis]
  return {...m,...c,
    modes:resonances[c.id]??m.modes.map(([f,t,g])=>[f*(c.tuning??1),t*(c.decay??1),g])}
})

export class Pinna {
  map: Int16Array
  constructor(map: Int16Array) { this.map = map }
  // u: toward the outer helix, v: up, w: normal to silicone carrier.
  // Each layer holds the height of the scanned pinna under a rounded probe.
  height(tool: number, u: number, v: number) {
    const x=clamp(u+32,0,63.999), y=clamp(v+40,0,79.999)
    const ix=x|0, iy=y|0, f=x-ix, i=materials[tool].basis*5265+iy*65+ix, a=this.map
    return mix(mix(a[i],a[i+1],f),mix(a[i+65],a[i+66],f),y-iy)*.01
  }
}
