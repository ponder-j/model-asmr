import * as T from 'three'
import {sequences,type Take} from '../engine/pose-data.ts'
import type {LipPose} from '../engine/mouth.ts'
import type {Turn} from '../engine/score.ts'
type Reel=Take|Turn['take']
import leftNear from '../assets/left-near.webp'
import rightNear from '../assets/right-near.webp'
import leftMouth from '../assets/left-breath.webp'
import rightMouth from '../assets/right-breath.webp'

const rolls=import.meta.glob('../assets/sequence-*.bin',{eager:true,import:'default',query:'?url'}) as Record<string,string>
type Decoded={texture?:T.Texture,pending?:Promise<void>,access:number}
const key=(take:Reel,i:number)=>take+'-'+i

async function unpack(file:string,expected:number){
  const bytes=await (await fetch(file)).arrayBuffer()
  const view=new DataView(bytes)
  const frames:Blob[]=[]
  for(let p=0;p<bytes.byteLength;){
    const n=view.getUint32(p,true);p+=4
    if(n<=0||p+n>bytes.byteLength)throw Error('动画帧不完整')
    frames.push(new Blob([new Uint8Array(bytes,p,n)],{type:'image/webp'}))
    p+=n
  }
  if(expected!==frames.length)throw Error('动画与定位点数量不一致')
  return frames
}

// Compressed cels are independent so reversing a gesture does not require
// random seeking in a video stream. Pin just the next few decoded images.
export class PoseBank {
  near:T.Texture[]
  breath:T.Texture[]
  private clips=new Map<Reel,Blob[]>()
  private cache=new Map<string,Decoded>()
  private tick=0
  private selected=''
  private playing?:T.Texture
  private lastTake?:Reel
  private previous=0
  static async load(loader:T.TextureLoader){
    const [nearL,nearR,breathL,breathR]=await Promise.all([leftNear,rightNear,leftMouth,rightMouth].map(url=>loader.loadAsync(url)))
    const bank=new PoseBank([nearL,nearR],[breathL,breathR])
    await Promise.all((Object.keys(sequences) as Take[]).map(async take=>{
      const file=rolls['../assets/sequence-'+take+'.bin']
      bank.clips.set(take,await unpack(file,sequences[take].points.length-2))
    }))
    for(const turn of ['away','home'] as const){
      const url=rolls['../assets/sequence-'+turn+'.bin']
      bank.clips.set(turn,await unpack(url,37))
    }
    await Promise.all(['left','right'].flatMap(id=>[1,2,3].map(i=>bank.get(id as Take,i))))
    return bank
  }
  private constructor(near:T.Texture[],breath:T.Texture[]){
    this.near=near;this.breath=breath
    for(const t of [...near,...breath])t.colorSpace=T.SRGBColorSpace
  }
  private get(take:Reel,i:number) {
    const blob=this.clips.get(take)?.[i-1]
    if(!blob)return
    const id=key(take,i)
    const old=this.cache.get(id)
    if(old){
      old.access=++this.tick
      return old.pending
    }
    const slot:Decoded={access:++this.tick}
    this.cache.set(id,slot)
    slot.pending=this.decode(blob).then(source=>{
      const t=new T.Texture(source)
      t.flipY=false
      t.minFilter=t.magFilter=T.LinearFilter
      t.generateMipmaps=false
      t.needsUpdate=true
      slot.texture=t
      slot.pending=undefined
      this.trim()
    }).catch(error=>{this.cache.delete(id);console.warn('动画解码失败',error)})
    return slot.pending
  }
  private async decode(blob:Blob){
    if(typeof createImageBitmap==='function')return createImageBitmap(blob)
    const url=URL.createObjectURL(blob)
    try{
      const img=new Image()
      img.src=url
      await img.decode()
      return img
    }finally{URL.revokeObjectURL(url)}
  }
  private trim(){
    // At most twelve 1008 x 672 textures are kept after outstanding decodes.
    while(this.cache.size>12){
      let entry:Decoded|undefined,chosen=''
      for(const [id,item] of this.cache){
        if(!item.texture||id===this.selected)continue
        if(!entry||item.access<entry.access){entry=item;chosen=id}
      }
      if(!entry?.texture)return
      entry.texture.dispose()
      const image=entry.texture.image as ImageBitmap
      image.close?.()
      this.cache.delete(chosen)
    }
  }
  private turnIndex(p:Turn){return Math.max(1,Math.min(37,Math.round(p.progress*36)+1))}
  async prepare(lips:LipPose|null,turn?:Turn|null){
    if(turn)await this.get(turn.take,this.turnIndex(turn))
    else if(lips)await this.get(lips.take,lips.cel)
  }
  shoulderTurn(p:Turn){
    const i=this.turnIndex(p)
    const id=key(p.take,i)
    this.get(p.take,i)
    const ready=this.cache.get(id)?.texture
    if(ready){
      this.selected=id
      this.playing=ready
    }else if(this.lastTake!==p.take)this.playing=undefined
    if(i!==this.previous||this.lastTake!==p.take){
      for(let j=1;j<=6;j++)this.get(p.take,i+j)
    }
    this.lastTake=p.take;this.previous=i
    return this.playing
  }
  sample(take:Take,i:number){
    const id=key(take,i)
    const direction=this.lastTake===take?Math.sign(i-this.previous)||1:1
    const count=sequences[take].points.length-1
    if(i===0||i===count){
      this.playing=undefined;this.selected=''
      const side=i===0?sequences[take].start:sequences[take].end
      if(side){
        const out=side<0?'riseL':'riseR'
        for(let j=1;j<=3;j++){
          this.get(out,j)
          this.get('across',side<0?j:sequences.across.points.length-1-j)
        }
      }else{
        for(let j=1;j<=3;j++){this.get('left',j);this.get('right',j)}
      }
      this.lastTake=take;this.previous=i
      return
    }
    this.get(take,i)
    const ready=this.cache.get(id)?.texture
    if(ready){
      this.selected=id
      this.playing=ready
    }else if(this.lastTake!==take)this.playing=undefined
    if(i!==this.previous||take!==this.lastTake){
      for(let n=1;n<=5;n++)this.get(take,i+direction*n)
    }
    this.lastTake=take;this.previous=i
    return this.playing
  }
}
