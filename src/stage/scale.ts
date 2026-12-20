import {HEIGHT_MM} from '../engine/approach.ts'
// One metric set for the actor, hands and sleeves. A display resize only
// changes the camera gate. Poses, muscles and prop attachment points stay put.
export const LENS=755
export const BODY_DEPTH=164
export const FIGURE=HEIGHT_MM
export const INSET=FIGURE*LENS/(LENS+BODY_DEPTH)
export const TABLE=-158
export const ELBOW_RADIUS=21
export const DESK_STOP=TABLE+ELBOW_RADIUS+3
export const PORTRAIT_HEIGHT=INSET
export const PALM_BREADTH=FIGURE*(269/1024)*.445

// Landmark coordinates measured in the original paintings. The drawn palm
// width at the knuckles is the scale fiducial, not the size of the sheet.
export const registration={
  grip:  {x:518,y:171,centre:429,wrist:586,cuff:913,width:318,palmY:360,palmX:402},
  pinch: {x:587,y:120,centre:465,wrist:477,cuff:741,width:254,palmY:244,palmX:479},
  cradle:{x:588,y:220,centre:489,wrist:474,cuff:774,width:307,palmY:345,palmX:509},
  palm:  {x:510,y:318,centre:494,wrist:505,cuff:773,width:278,palmY:325,palmX:525},
  rubIn: {x:402,y:221,centre:402,wrist:382,cuff:603,width:222,palmY:246,palmX:411},
  rubOut:{x:899,y:221,centre:899,wrist:382,cuff:603,width:222,palmY:246,palmX:909}
}
export type Hold=keyof typeof registration
export function handUnit(hold:Hold) {
  return PALM_BREADTH/registration[hold].width
}
export function composition(width:number,height:number) {
  const aspect=width/height
  const gate=Math.max(height<550&&aspect>1?437:420,542/aspect)
  // The microphone remains reachable on a phone, with space for the player
  // controls. Interpolate through tablet sizes, without an actor scale jump.
  const portrait=aspect<1.22
  const p=Math.min(1,Math.max(0,(aspect-.70)/.61))
  return {portrait,gate,eye:5+25*p*p*(3-2*p),distance:LENS}
}
