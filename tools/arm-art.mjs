import sharp from 'sharp'
// Preserve the authored scales in the three projection plates. Only the
// lower part of the torso is needed behind the moving upper arms.
for(const [name,rect] of [
  ['shoulder-plate',{left:0,top:448,width:1536,height:576}],
  ['rear-shoulder-plate',{left:160,top:416,width:494,height:726}],
  ['deltoid-fabric',null]
]){
  const src=sharp('art/'+name+'.png')
  if(rect)src.extract(rect)
  await src.webp({quality:95,alphaQuality:98,effort:5}).toFile('src/assets/'+name+'.webp')
}
