// Optional exact-file check for the pre-platform MP4. The independent
// synth checks are in verify-source.mjs and check-master.mjs.
import {digest} from './repro-data.mjs'
import {join} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'

const proof=process.argv.includes('--capture')&&process.argv.includes('--separate')?join(process.argv[2],'proof','edition.json'):'proof/edition.json'
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\ufeff/,''))
if(process.argv.includes('--capture')){
  const {release,movie,preview,all,solo,hands}=await import('./edition.mjs')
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
  let tailMotion
  if(solo){
    const state=read(join(dir,'kinematics.json'))
    assert.equal(state.restsBroken,0)
    assert.ok(state.tailFrames>13000&&state.swaps.length>0)
    assert.ok(state.swaps.every(q=>q.clearance>8&&q.lateralStep<1))
    tailMotion={frames:state.tailFrames,activeHandFrames:state.restsBroken,
      earChanges:state.swaps.map(q=>({atMovieSeconds:+(36+q.at).toFixed(4),
        belowTableMm:+q.clearance.toFixed(3),rootStepMm:+q.lateralStep.toFixed(4)}))}
  }
  let palmMotion
  if(hands){
    const state=read(join(dir,'kinematics.json'))
    assert.ok(state.covered&&state.sliding)
    assert.equal(state.rigErrors,0)
    palmMotion={coverFrames:state.covered,rubFrames:state.sliding,rigErrors:state.rigErrors}
  }
  const files={}
  const inventory=[['video',movie],['opening',preview],['lossless','今夜有鲸-双耳无损.flac']]
  if(solo)inventory.push(['tail','重点审看-鲸尾独奏-2分钟.mp4'])
  if(hands)inventory.push(['handReview','重点审看-捂耳与换手-30秒.mp4'])
  for(const [name,f] of inventory){
    const p=join(release,f)
    files[name]={filename:f,bytes:fs.statSync(p).size,sha256:await digest(p)}
  }
  const ref={title:'今夜有鲸',edition:hands?'全界面 · 手部修订版':solo?'全界面 · 鲸尾独奏版':'全界面送审版',audioReference:'master.json',
    note:'摘要只对应上传前的本地原件。平台重封装或转码后文件摘要会变化，另见 compare-audio.py。',
    seconds:1800,videoFrames:108000,videoSize:[2560,1440],fps:60,channels:2,sampleRate:48000,
    chapterMarks:all.map(({name,action,start,end})=>({name,action,start,end})),
    files,tailMotion,palmMotion,comparisonToReconstructedMaster:corr}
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
