// A reproducibility test for this particular edition, not a copyright
// detector. Hash interleaved Float32LE before any mastering or AAC encoding.
import fs from 'node:fs'
import path from 'node:path'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {createStudio} from '../render.mjs'
import {RATE,STEP} from '../../src/engine/studio.ts'

const root=fileURLToPath(new URL('../../',import.meta.url))
process.chdir(root)
const target=process.argv.includes('--capture')&&process.argv.includes('--separate')?path.join(process.argv[2],'proof'):'proof'
const manifest=path.join(target,'sources.json')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const fileHash=p=>sha(fs.readFileSync(p))
const model='examples/whale-night.json'
// This exact score is already validated by show.mjs. We verify its bytes
// before interpretation so the audit needs only Node and local files.
const score=JSON.parse(fs.readFileSync(model,'utf8'))
const seed=24683
const inputs={score:fileHash(model),ear:fileHash('src/assets/contact.bin'),hrir:fileHash('src/assets/ku100.bin')}
const size=RATE/60
if(process.argv.includes('--capture')){
  const dir=path.resolve(process.argv[2])
  const meta=JSON.parse(fs.readFileSync(path.join(dir,'capture.json'),'utf8'))
  const pcm=fs.openSync(path.join(dir,'studio.f32'),'r')
  function inspect(start,n){
    const h=createHash('sha256'),buf=Buffer.alloc(1024*1024)
    for(let p=0;p<8*n;p+=buf.length){
      const len=Math.min(8*n-p,buf.length)
      assert.equal(fs.readSync(pcm,buf,0,len,start*8+p),len)
      h.update(buf.subarray(0,len))
    }
    return h.digest('hex')
  }
  const chapters=meta.chapters.map(ch=>({
    name:ch.name,first:(ch.start-36)*RATE,count:(ch.end-ch.start)*RATE,sha256:inspect((ch.start-36)*RATE,(ch.end-ch.start)*RATE)
  }))
  const info={edition:'今夜有鲸',notes:'各章校验的是响度整理与编码之前的 48 kHz 左右声道浮点数据，不含剪辑的 36 秒片头。仅用于复算对照。',format:'Float32LE × 2, interleaved',seed,rate:RATE,step:STEP,
    first11Seconds:inspect(0,11*RATE),node:process.version,inputs,chapters}
  fs.closeSync(pcm)
  fs.mkdirSync(target,{recursive:true})
  fs.writeFileSync(manifest,JSON.stringify(info,null,2)+'\n',{flag:'wx'})
  console.log('Saved source manifest for',chapters.length,'chapters')
}else{
  const ref=JSON.parse(fs.readFileSync(manifest,'utf8'))
  assert.equal(ref.seed,seed)
  assert.deepEqual(ref.inputs,inputs)
  assert.equal(ref.rate,RATE)
  assert.equal(ref.step,STEP)
  const quick=process.argv.includes('--quick')
  const arg=process.argv.indexOf('--write')
  const dir=arg===-1?null:process.argv[arg+1]
  if(arg>=0&&!dir)throw Error('Supply a new output folder after --write')
  if(dir&&fs.existsSync(dir))throw Error('Output folder already exists: '+dir)
  if(dir)fs.mkdirSync(dir,{recursive:true})
  const output=dir?fs.openSync(path.join(dir,quick?'brush.f32':'studio.f32'),'wx'):null
  const whole=createHash('sha256')
  const studio=createStudio({},seed)
  studio.send({type:'score',score,append:false})
  const l=new Float32Array(size),r=l.slice(),buf=Buffer.alloc(8*size)
  const acts=quick?[{name:'开场第一次轻扫',first:0,count:11*RATE,sha256:ref.first11Seconds}]:ref.chapters
  let t=0
  for(const ch of acts){
    const h=createHash('sha256')
    assert.equal(ch.first,t)
    for(let i=0;i<ch.count;i+=size){
      studio.render(l,r)
      for(let i=0;i<size;i++){
        buf.writeFloatLE(l[i],8*i)
        buf.writeFloatLE(r[i],8*i+4)
      }
      h.update(buf)
      whole.update(buf)
      if(output!==null)assert.equal(fs.writeSync(output,buf),buf.length)
      t+=size
    }
    const computed=h.digest('hex')
    assert.equal(computed,ch.sha256,ch.name+' Float32LE PCM differs. Use '+ref.node+' and the original solver/inputs.')
    console.log(ch.name,ch.count,'stereo frames',computed.slice(0,16),'OK')
  }
  if(output!==null)fs.closeSync(output)
  assert.equal(t,(quick?11:1764)*RATE)
  const hash=whole.digest('hex')
  const master=JSON.parse(fs.readFileSync('proof/master.json','utf8'))
  assert.equal(hash,quick?ref.first11Seconds:master.files['studio.f32'])
  console.log('SHA-256',hash)
  if(dir&&!quick)fs.copyFileSync('proof/performance.json',path.join(dir,'capture.json'),fs.constants.COPYFILE_EXCL)
  if(dir&&quick){
    const head=Buffer.alloc(44)
    head.write('RIFF');head.writeUInt32LE(36+t*8,4);head.write('WAVEfmt ',8)
    head.writeUInt32LE(16,16);head.writeUInt16LE(3,20);head.writeUInt16LE(2,22)
    head.writeUInt32LE(RATE,24);head.writeUInt32LE(RATE*8,28);head.writeUInt16LE(8,32);head.writeUInt16LE(32,34)
    head.write('data',36);head.writeUInt32LE(t*8,40)
    fs.writeFileSync(path.join(dir,'brush.wav'),Buffer.concat([head,fs.readFileSync(path.join(dir,'brush.f32'))]),{flag:'wx'})
  }
  console.log(t,'stereo frames reconstructed from actions and model tables.')
}
