import {catalog,ids} from './engine/catalog.ts'
import type {Frame,Pose,Settings} from './engine/models.ts'
import type {Score} from './engine/score.ts'
import {byId,text,toast} from './dom.ts'
import {wav} from './audio.ts'
import type {Controls} from './controls.ts'

type Mix=Partial<Omit<Settings,'tool'|'mode'>> & {tool?:string,timer?:number}
type Request =
  | {type:'perform',score:Score,append:boolean,play:boolean}
  | {type:'mix',settings:Mix}
  | {type:'listen',seconds:number}
  | {type:'transport',action:'play'|'pause'|'stop'|'auto'|'touch'}
const round=(v:number)=>Math.round(v*1000)/1000
function hand(p:Pose) {
  return {tool:ids[p.tool],name:catalog[p.tool].name,technique:p.technique,air:p.air,zone:p.zone,
    insertionMm:round(p.insertion*10),worldMm:p.xyz.map(round),squeeze:round(p.grip),motionEnergy:round(p.energy),
    paired:p.paired,stroke:round(p.stroke),relativeMmPerSecond:round(p.slide),tiltDegrees:round(p.turn*180/Math.PI),flow:round(p.flow),
    mm:[round(p.u),round(p.v),round(p.w)],forceN:round(p.force),mmPerSecond:round(p.speed),hit:round(p.hit)}
}
function base64(blob:Blob):Promise<string> {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve((reader.result as string).split(',')[1])
    reader.onerror=()=>reject(new Error('回听片段生成失败'))
    reader.readAsDataURL(blob)
  })
}

export function connect(controls:Controls) {
  if(!document.querySelector('meta[name=whale-live]'))return
  const audio=controls.player
  let ws:WebSocket,active=false,retry=0,previous=0,stopping=false
  function state() {
    const f:Frame=audio.frame,c=audio.config
    return {
      running:f.running,needsTap:audio.ctx?.state!=='running',mode:f.score?'score':c.mode,
      time:round(f.time),timer:round(f.left),
      score:f.score?{...f.score,elapsed:round(f.score.elapsed),remaining:round(f.score.remaining)}:null,
      left:f.visible[0]?hand(f.hands[0]):null,right:f.visible[1]?hand(f.hands[1]):null,
      tail:f.tail?{...hand(f.tail),side:f.tail.side===1?'right':'left'}:null,
      mouth:f.lips?{take:f.lips.take,frame:f.lips.cel,progress:round(f.lips.progress),side:f.lips.side<0?'left':'right',worldMm:f.lips.xyz.map(round),gapMm:round(f.lips.gap),opening:round(f.lips.opening),pressure:round(f.lips.pressure)}:null,
      model:{sampleFrames:f.trace.frames,steps:f.trace.ticks,wet:round(f.trace.wet),spread:round(f.trace.spread),
        turn:f.turn?{...f.turn,progress:round(f.turn.progress)}:null,
        sources:f.trace.sources.map((t,i)=>({id:['left','right','tail'][i],
          rmsDb:round(20*Math.log10(Math.max(1e-6,t.rms))),frictionN:round(t.friction),
          slipPowerMw:round(t.work),impact:round(t.impact),membraneDrive:round(t.membrane)}))},
      levelsDb:f.levels.map(v=>round(20*Math.log10(Math.max(v,.000001)))),
      settings:{...c,tool:ids[c.tool]},recording:audio.recording
    }
  }
  function emit(data:object) {
    if(ws?.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data))
  }
  function report(force=false) {
    if(!active)return
    const t=performance.now()
    if(force || t-previous>(audio.frame.running?120:1500)) {
      previous=t
      emit({kind:'state',body:state()})
    }
  }
  async function execute(op:Request) {
    if(op.type==='listen') {
      const take=(await audio.request(op)).take as Int16Array
      if(!take?.length)throw new Error('还没有生成可以回听的声音')
      return {audio:await base64(wav([take]))}
    }
    let play=false
    if(op.type==='perform') {
      if(!op.append)controls.release()
      await audio.request({type:'score',score:op.score,append:op.append})
      play=op.play
    }
    if(op.type==='mix') {
      const {tool,timer,...other}=op.settings
      if(tool)controls.choose(ids.indexOf(tool),false)
      Object.assign(audio.config,other)
      controls.apply(false)
      if(timer!==undefined)await audio.request({type:'timer',seconds:timer})
    }
    if(op.type==='transport') {
      if(op.action==='play')play=true
      else if(op.action==='touch'||op.action==='auto')controls.mode(op.action)
      else {
        controls.release()
        await audio.request({type:'run',value:false})
        if(op.action==='stop') {
          await audio.request({type:'clear'})
          await audio.request({type:'timer',seconds:0})
        }
      }
    }
    if(play && !audio.frame.running) {
      // A remote command never fakes a browser activation or changes the
      // system mixer. A prepared score survives until local playback.
      if(audio.ctx?.state!=='running') {
        toast('已收到演奏安排，点播放开始')
        return {ready:true,needsTap:true,notice:'点击直播间的播放按钮以解锁声音'}
      }
      await audio.request({type:'run',value:true})
    }
    return {ready:true}
  }

  function start() {
    ws=new WebSocket('ws://'+location.host+'/stage')
    ws.onopen=()=>{retry=0}
    ws.onmessage=async({data})=>{
      const m=JSON.parse(data)
      if(m.kind==='active'||m.kind==='standby') {
        active=m.kind==='active'
        byId('wish').hidden=!active
        if(active) {
          text('live-help','本机控制已连接。点播的文字可由正在主持的 Codex 读取，回听仅包含这里合成的声音。')
          report(true)
        } else {
          if(audio.frame.running)audio.pause()
          text('live-help','另一个标签页正与本机控制服务连接。播放即可接管。')
        }
      } else if(m.kind==='cmd'&&active) {
        try {
          const result=await execute(m.op)
          emit({kind:'ack',id:m.id,body:{...result,state:state()}})
        }catch(err){
          emit({kind:'ack',id:m.id,error:err instanceof Error?err.message:'控制失败'})
        }
      }
    }
    ws.onclose=()=>{
      active=false
      byId('wish').hidden=true
      text('live-help','本机控制服务已断开，演奏仍可继续。')
      if(!stopping)setTimeout(start,Math.min(8000,500*2**retry++))
    }
  }
  let before=false
  const observe=audio.onFrame
  audio.onFrame=f=>{
    observe(f)
    if(!active && f.running)emit({kind:'claim'})
    report(before!==f.running)
    before=f.running
  }
  controls.onChange=()=>report(true)
  byId('wish-form').onsubmit=e=>{
    e.preventDefault()
    const input=byId<HTMLTextAreaElement>('message')
    const wish=input.value.trim()
    if(!wish || !active)return
    emit({kind:'wish',text:wish})
    input.value=''
    controls.panel(null)
    toast('点播已留在本机，等待主播读取')
  }
  start()
  window.setInterval(()=>report(),1200)
  window.addEventListener('pagehide',()=>{stopping=true;ws.close()})
  window.addEventListener('pageshow',e=>{if(e.persisted){stopping=false;start()}})
}
