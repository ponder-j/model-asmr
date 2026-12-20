import fs from 'node:fs'
import sharp from 'sharp'
const entries=[
  ['blink',[4,6,8,10,12,14,15,16],'poseblink',[140,126,299,155],[610,254]],
  ['blink-side',[4,5,6,7,8,9,10,11],'backblink',[166,133,230,122],[320,248]]
]
for(const [name,frames,rest,[x,y,width,height],[ex,ey]] of entries){
  const inputs=[]
  const source='.local/eyecels/output/'+name
  const path='art/motion/'+name
  if(fs.existsSync(source)){
    fs.mkdirSync(path,{recursive:true})
    fs.copyFileSync('.local/eyecels/'+name+'-api.json','art/motion/'+name+'-api.json')
    for(const i of frames)fs.copyFileSync(source+'/cel_'+String(i).padStart(5,'0')+'_.png',path+'/'+i+'.png')
  }
  for(const [j,i] of [...frames,0].entries()){
    const t=sharp(i?path+'/'+i+'.png':'art/'+rest+'.png')
    inputs.push({input:await t.extract({left:i?x:ex,top:i?y:ey,width,height}).png().toBuffer(),left:j%3*width,top:Math.floor(j/3)*height})
  }
  await sharp({create:{width:width*3,height:height*3,channels:3,background:'black'}}).composite(inputs)
    .webp({quality:97,smartSubsample:true}).toFile('src/assets/'+name+'.webp')
}
