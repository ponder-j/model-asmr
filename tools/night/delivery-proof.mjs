// Optional exact-file check for the pre-platform MP4. The independent
// synth checks are in verify-source.mjs and check-master.mjs.
import {digest} from './repro-data.mjs'
import {join} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const proof='proof/edition.json'
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\ufeff/,''))
if(process.argv.includes('--capture')){
  const {release,movie,preview,all}=await import('./edition.mjs')
  const dir=process.argv[2]
  const info=read(join(dir,'delivery.json'))
  const measure=read(join(dir,'audio-check.json')).report
  const corr=read(join(dir,'correlation.json'))
  const master=read('proof/master.json')
  assert.equal(info.framesChecked,108000)
  assert.equal(info.sizeBytes,fs.statSync(join(release,movie)).size)
  assert.equal(measure.stereoFrames,86400000)
  assert.deepEqual(measure.lowCorrelation,[])
  assert.equal(corr.framesCompared,86400000)
  assert.equal(corr.offsetFrames,0)
  assert.equal(await digest(join(dir,'master.wav')),master.files['master.wav'])
  const files={}
  for(const [name,f] of [['video',movie],['opening',preview],['lossless','今夜有鲸-双耳无损.flac']]){
    const p=join(release,f)
    files[name]={filename:f,bytes:fs.statSync(p).size,sha256:await digest(p)}
  }
  const ref={title:'今夜有鲸',edition:'全界面送审版',audioReference:'master.json',
    note:'摘要只对应上传前的本地原件。平台重封装或转码后文件摘要会变化，另见 compare-audio.py。',
    seconds:1800,videoFrames:108000,videoSize:[2560,1440],fps:60,channels:2,sampleRate:48000,
    chapterMarks:all.map(({name,action,start,end})=>({name,action,start,end})),
    files,comparisonToReconstructedMaster:corr}
  fs.writeFileSync(proof,JSON.stringify(ref,null,2)+'\n',{flag:'wx'})
  console.log('Prepared',proof)
}else{
  const file=process.argv[2]
  if(!file||!fs.statSync(file).isFile())throw Error('Pass a local file')
  const ref=read(proof)
  const actual=await digest(file)
  const known=Object.values(ref.files).find(s=>s.sha256===actual)
  if(!known)throw Error('No byte-identical source file. Use compare-audio.py to assess transcoded copies.')
  assert.equal(known.bytes,fs.statSync(file).size)
  console.log('Exact match',known.filename,actual)
}
