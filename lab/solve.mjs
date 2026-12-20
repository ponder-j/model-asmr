// The browser proof uses the live solver. Its only input files are the
// action score and two small geometry / binaural calibration tables.
import {Studio,RATE} from '../src/engine/studio.ts'
import {experiment,difference} from '../src/engine/experiment.ts'
import {defaults} from '../src/engine/models.ts'
const notify=(event,body,transfer=[])=>self.postMessage({event,...body},transfer)
const unpack=base64=>Uint8Array.from(atob(base64),ch=>ch.charCodeAt(0))
const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
let source,score,tables,portable
const size=RATE/60
async function open(data){
  if(!self.crypto?.subtle)throw Error('请在浏览器中直接打开本地文件，或使用 localhost。')
  if(new Uint8Array(new Uint16Array([1]).buffer)[0]!==1)throw Error('复算需要小端设备。')
  source=data.reference
  portable=data.portable
  const inputs={}
  for(const k of ['score','ear','hrir']){
    inputs[k]=unpack(data.files[k])
    if(await hash(inputs[k])!==source.inputs[k])throw Error(k+' 与清单不符，请重新构建。')
  }
  tables=[new Int16Array(inputs.ear.buffer),new Int16Array(inputs.hrir.buffer)]
  score=JSON.parse(new TextDecoder().decode(inputs.score))
  notify('ready',{entries:score.steps.length,bytes:inputs.ear.length+inputs.hrir.length})
}
function solver(){
  const studio=new Studio(...tables,source.seed)
  studio.send({type:'settings',value:{...defaults}})
  studio.send({type:'run',value:true})
  studio.send({type:'score',score,append:false})
  return studio
}
async function run(complete){
  const s=solver()
  const l=new Float32Array(size),r=l.slice()
  const parts=complete?source.chapters:[{name:'化妆刷',first:0,count:11*RATE,sha256:source.first11Seconds}]
  const total=parts.reduce((n,q)=>n+q.count,0)
  let cursor=0,exact=0,match16=0
  for(const [index,q] of parts.entries()){
    if(q.first!==cursor||q.count%size)throw Error('章节时钟不连续')
    const result=new Float32Array(q.count*2)
    const force=complete?null:new Float32Array(q.count/size)
    for(let i=0;i<q.count;i+=size){
      s.render(l,r)
      if(force)force[i/size]=s.hands[0].p.force
      for(let j=0;j<size;j++){
        result[(i+j)*2]=l[j]
        result[(i+j)*2+1]=r[j]
      }
      cursor+=size
      if(cursor%(RATE/2)===0||i===0)notify('progress',{complete,cursor,total,index})
    }
    const sha=await hash(result)
    const ok=sha===q.sha256
    if(!complete)notify('clip',{sha,ok,result,force},[result.buffer,force.buffer])
    else {
      // Browser engines may use different implementations of transcendentals.
      // Report both comparisons independently. Never change the original PCM.
      const scaled=new Int16Array(result.length)
      for(let i=0;i<result.length;i++)scaled[i]=Math.round(result[i]*32767)
      const sha16=await hash(scaled)
      const ok16=sha16===portable.chunks[index].sha256
      if(ok)exact++
      if(ok16)match16++
      notify('segment',{index,ok,sha,ok16,sha16})
    }
  }
  if(complete)notify('finish',{cursor,exact,match16})
}
function tap(loss){
  const a=experiment(tables,'wood',1)
  const b=experiment(tables,'glass',loss)
  const comparison=difference(a,b)
  const repeat=difference(b,experiment(tables,'glass',loss))
  notify('experiment',{a,b,comparison,repeat},[a.left.buffer,a.right.buffer,b.left.buffer,b.right.buffer])
}
self.onmessage=async({data})=>{
  try{
    if(data.action==='open')await open(data)
    else if(data.action==='tap')tap(data.loss)
    else await run(data.action==='full')
  }catch(error){notify('fail',{message:String(error.message??error)})}
}
