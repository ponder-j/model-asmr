import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
const rear=process.argv.includes('--back')
const folder=rear?'blink-side':'blink'
const root='.local/eyecels'
const graph=JSON.parse(fs.readFileSync('art/motion/left-1152-api.json','utf8'))
for(const n of [1,11,12,21,22,30,31,32,40])delete graph[n]
const width=576,height=384
for(const [i,file] of (rear?['back.png','backblink.png']:['body.png','poseblink.png']).entries()){
  const node=10+10*i
  graph[node].inputs.image=file
  graph[node+2]={class_type:'ImageCrop',inputs:{image:[String(node),0],width,height,x:rear?154:470,y:rear?115:128}}
}
graph[126].inputs.conditioning=['131',0]
Object.assign(graph[131].inputs,{
  width,height,length:22,
  prompt:'Locked extreme close-up of the face of our blue-haired adult anime maid. Fixed camera and completely still face. A very slow sleepy eye closure in one fluid movement, continuous even motion. Her eyes look slightly down as the upper eyelids lower gradually through a relaxed halfway position, covering the blue irises with the eyelids, then resting fully shut in a contented smile. Only the eyelids move. No talking, no change in framing, tilt, hair or colors. Preserve the ink and the shape of the eyes. No camera motion or zoom. No cut.'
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
