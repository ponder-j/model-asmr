// Publish only hashes, timing metadata and numbers. This is run after the
// performance and master have been generated in a private working folder.
import {createHash} from 'node:crypto'
import {createReadStream,readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
export async function digest(file,offset=0){
  const h=createHash('sha256')
  for await(const chunk of createReadStream(file,{start:offset}))h.update(chunk)
  return h.digest('hex')
}
if(import.meta.main){
  const dir=process.argv[2]
  if(!dir)throw Error('Pass the capture directory')
  const {rate,fps,frames,duration,chapters,counters}=JSON.parse(readFileSync(join(dir,'capture.json'),'utf8'))
  const files={}
  for(const name of ['studio.f32','main.f32','master.wav']){
    files[name]=await digest(join(dir,name))
  }
  const master=Buffer.alloc(44)
  for await(const header of createReadStream(join(dir,'master.wav'),{end:43}))header.copy(master)
  assert.equal(master.toString('ascii',36,40),'data')
  assert.equal(master.readUInt32LE(40),1800*48000*6)
  assert.equal(rate,48000)
  assert.equal(frames,duration*fps)
  assert.equal(counters.length,160)
  const info={rate,fps,frames,duration,chapters,counters}
  const result={hash:'SHA-256',files,stereo24le:await digest(join(dir,'master.wav'),44),
    highlights:await digest('tools/night/highlights.json'),description:'studio.f32 为正片的原始输出，main.f32 经过响度整理。master.wav 含 36 秒预览，stereo24le 只校验其中的交错 24 位采样。'}
  const target=process.argv.includes('--separate')?join(dir,'proof'):'proof'
  mkdirSync(target,{recursive:true})
  for(const [name,data] of Object.entries({'performance.json':info,'master.json':result})){
    writeFileSync(join(target,name),JSON.stringify(data,null,2)+'\n',{flag:'wx'})
  }
  console.log(result)
}
