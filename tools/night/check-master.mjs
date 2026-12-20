// Compare PCM, even if libsndfile generated different RIFF metadata.
import {openSync,statSync,readSync,closeSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {digest} from './repro-data.mjs'
const folder=process.argv[2]||'.local/replay'
const ref=JSON.parse(readFileSync('proof/master.json','utf8'))
assert.equal(await digest('tools/night/highlights.json'),ref.highlights)
for(const key of ['studio.f32','main.f32']){
  assert.equal(await digest(join(folder,key)),ref.files[key],key+' differs')
  console.log(key,'OK')
}
const wav=join(folder,'master.wav')
const f=openSync(wav,'r')
const size=statSync(wav).size
function read(at,n){
  const b=Buffer.alloc(n)
  assert.equal(readSync(f,b,0,n,at),n)
  return b
}
assert.equal(read(0,4).toString(),'RIFF')
assert.equal(read(8,4).toString(),'WAVE')
let start=-1,format=false,bytes=0
for(let offset=12;offset+8<=size;){
  const name=read(offset,4).toString(),n=read(offset+4,4).readUInt32LE()
  if(name==='fmt '){
    const fmt=read(offset+8,16)
    format=fmt.readUInt16LE(0)===1&&fmt.readUInt16LE(2)===2&&fmt.readUInt32LE(4)===48000&&fmt.readUInt16LE(14)===24
  }else if(name==='data'){start=offset+8;bytes=n;break}
  offset+=8+n+(n&1)
}
closeSync(f)
assert.ok(format&&start>=0&&bytes===1800*48000*6&&start+bytes===size,'Expected stereo PCM24 at 48 kHz')
assert.equal(await digest(wav,start),ref.stereo24le,'The mastered PCM differs')
console.log('86,400,000 stereo PCM24 frames including all 9 preview cuts OK')
console.log('RIFF:',(await digest(wav))===ref.files['master.wav']?'byte-identical':'header differs, samples match')
