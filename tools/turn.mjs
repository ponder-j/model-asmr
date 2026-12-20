// Build a local video guide on the projection plane of the neutral camera.
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
const graph=JSON.parse(fs.readFileSync('art/motion/left-1152-api.json','utf8'))
const rev=process.argv.includes('--return')
const folder=rev?'turn-home':'turn-away'
const root='.local/eyecels'
graph[13]={class_type:'ImageScale',inputs:{image:['12',0],upscale_method:'lanczos',width:1728,height:1152,crop:'disabled'}}
graph[2]={class_type:'EmptyImage',inputs:{...graph[1].inputs,width:1728,height:1152}}
graph[20].inputs.image='back.png'
graph[30].inputs.image='profile.png'
Object.assign(graph[22].inputs,{destination:['2',0],x:412,y:14})
Object.assign(graph[32].inputs,{destination:['2',0],x:326,y:14})
graph[40].inputs.frame_idx=rev?19:17
graph[129].inputs.noise_seed=rev?69132:61974
const turn=rev?'Initially seen from behind as she glances over her left shoulder, she turns at the waist towards screen left, passing through left-facing profile with her eyes gently closed. She continues the graceful turn to face the camera and opens her blue eyes with a friendly little smile.':'She turns her head toward screen left. Her shoulders and torso turn to follow the head, passing through a seated profile with her eyes closed and face pointed to screen left. She continues the turn at the waist until her back is towards the camera. She opens her blue eyes and glances affectionately back over her left shoulder, as in the final drawing.'
Object.assign(graph[131].inputs,{
  width:1152,height:768,length:39,
  first_frame:[rev?'22':'13',0],last_frame:[rev?'13':'22',0],
  prompt:'Locked camera, fixed framing, hand-painted anime animation of one seated adult blue-haired whale maid. '+turn+' Single continuous fluid half turn, her long hair and little side bows follow with soft delayed motion. Her hands stay low below the bottom of the picture; arms relaxed. Keep her proportions and size perfectly consistent throughout. Same detailed character, ribbons, hair curl, maid headband. Completely flat solid green background, chroma key. No camera motion, no text, no talking, no new objects, no cut.'
})
graph[92].inputs.filename_prefix=folder+'/cel'
fs.mkdirSync(root,{recursive:true})
fs.writeFileSync(root+'/'+folder+'-api.json',JSON.stringify(graph,null,2))
if(process.argv.includes('--run')){
  const result=await fetch('http://127.0.0.1:43149/prompt',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({prompt:graph,client_id:randomUUID()})})
  const data=await result.json()
  if(!result.ok)throw Error(JSON.stringify(data).slice(0,630))
  fs.writeFileSync(root+'/'+folder+'-id.txt',data.prompt_id)
  console.log(folder,data.prompt_id)
}
