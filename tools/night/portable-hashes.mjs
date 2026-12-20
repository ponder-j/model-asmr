// Compute secondary, explicitly quantized checksums from the reference run.
// Keep the exact Float32 hashes independent. Never promote a PCM16 match
// to a bit-identical Float32 result.
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {strict as assert} from 'node:assert'
const raw=fs.openSync(path.join(process.argv[2]||'.local/replay','studio.f32'),'r')
const target=process.argv.includes('--separate')?path.join(process.argv[2],'proof'):'proof'
const model=JSON.parse(fs.readFileSync(path.join(target,'sources.json'),'utf8'))
const chunks=[]
const whole=createHash('sha256')
try{
  const buf=Buffer.alloc(1024*1024)
  const scaled=Buffer.alloc(buf.length/2)
  for(const c of model.chapters){
    const input=createHash('sha256'),out=createHash('sha256')
    for(let at=0;at<c.count*8;at+=buf.length){
      const n=Math.min(buf.length,c.count*8-at)
      assert.equal(fs.readSync(raw,buf,0,n,c.first*8+at),n)
      input.update(buf.subarray(0,n))
      for(let i=0;i<n;i+=4){
        const x=buf.readFloatLE(i)
        if(!Number.isFinite(x)||Math.abs(x)>1)throw Error('Invalid PCM')
        scaled.writeInt16LE(Math.round(x*32767),i/2)
      }
      out.update(scaled.subarray(0,n/2))
      whole.update(scaled.subarray(0,n/2))
    }
    assert.equal(input.digest('hex'),c.sha256)
    chunks.push({name:c.name,frames:c.count,sha256:out.digest('hex')})
  }
}finally{fs.closeSync(raw)}
const data={format:'Math.round(float32 * 32767) → Int16LE, interleaved',sha256:whole.digest('hex'),chunks}
const file=path.join(target,'pcm16.json')
if(fs.existsSync(file))assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),data)
else fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
console.log('PCM16',data.sha256)
