import sharp from 'sharp'

const file='art/props4.png'
const {width,height}=await sharp(file).metadata()
const w=Math.floor(width/2),h=Math.floor(height/2)
for(const [i,id] of [12,26,29,30].entries()){
  await sharp(file).extract({left:i%2*w,top:Math.floor(i/2)*h,width:w,height:h})
    .resize(192,192).webp({quality:94,alphaQuality:96}).toFile('src/assets/prop-'+id+'.webp')
}
