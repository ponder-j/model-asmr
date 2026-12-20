import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

await mkdir('src/assets', { recursive: true })
await import('./arm-art.mjs')
await sharp('art/palm-open.png').webp({quality:97,alphaQuality:100,effort:5}).toFile('src/assets/palm-open.webp')
for (const name of ['room','body','precision-side','pinch','back','flukes','ear-cup','cradle','rubbing','profile','mobile']) {
  await sharp('art/'+name+'.png').webp({quality: name === 'cradle' ? 94 : 92, alphaQuality: 96, effort: 5})
    .toFile('src/assets/'+name+'.webp')
}
await sharp('art/back-sleeve.png').extract({left:208,top:782,width:300,height:352}).webp({quality:95,alphaQuality:98}).toFile('src/assets/back-under.webp')
await sharp('art/phonemes.png').webp({quality:95,effort:5}).toFile('src/assets/phonemes.webp')
await sharp('art/sleeves.png').extract({left:0,top:794,width:1536,height:230}).webp({quality:94}).toFile('src/assets/under.webp')
await sharp('art/smile.png').extract({left:742,top:400,width:94,height:62}).webp({quality:97}).toFile('src/assets/lips.webp')
await sharp('art/backblink.png').extract({left:320,top:248,width:230,height:122}).webp({quality:97}).toFile('src/assets/rear-eyes.webp')
// The only part of the resting expression used by the face shader.
await sharp('art/poseblink.png').extract({left:610,top:254,width:299,height:155})
  .webp({quality:96}).toFile('src/assets/lids.webp')
for (let i=0; i<6; i++) {
  await sharp('art/icons.png')
    .extract({left: (i%3)*512, top: Math.floor(i/3)*512,width:512,height:512})
    .resize(192,192).webp({quality:95}).toFile('src/assets/prop-'+i+'.webp')
}
let offset=6
for(const [name,rows] of [['props1',3],['props2',3],['props3',2]]) {
  const path='art/'+name+'.png'
  const {width,height}=await sharp(path).metadata()
  const w=Math.floor(width/4),h=Math.floor(height/rows)
  for(let i=0;i<4*rows;i++) {
    await sharp(path).extract({left:i%4*w,top:Math.floor(i/4)*h,width:w,height:h})
      .resize(168,168).webp({quality:92}).toFile('src/assets/prop-'+(offset++)+'.webp')
  }
}
// The matching 2 x 2 atlas supersedes the early placeholder icons.
await import('./props.mjs')
