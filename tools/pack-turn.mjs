import fs from 'node:fs'
import sharp from 'sharp'
for(const take of ['away','home']){
  const source='.local/eyecels/output/turn-'+take
  fs.copyFileSync('.local/eyecels/turn-'+take+'-api.json','art/motion/turn-'+take+'-api.json')
  const chunks=[]
  for(let i=2;i<=38;i++){
    const data=await sharp(source+'/cel_'+String(i).padStart(5,'0')+'_.png').resize(1008,672)
      .webp({quality:90,smartSubsample:true,effort:4}).toBuffer()
    const bytes=Buffer.alloc(4)
    bytes.writeUInt32LE(data.length)
    chunks.push(bytes,data)
  }
  fs.writeFileSync('src/assets/sequence-'+take+'.bin',Buffer.concat(chunks))
}
