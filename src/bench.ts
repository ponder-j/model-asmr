import workerCode from './engine/experiment-worker.ts?processor'
import {type Audio,tables} from './audio.ts'
import {byId as el,text,pressed,range,warn,toast} from './dom.ts'
import {difference,probeScore,probeSeed,type Trial,type Resonator} from './engine/experiment.ts'
import {RATE,STEP} from './engine/studio.ts'
import {icon} from './template.ts'

const num=(n:number)=>n.toLocaleString('en-US')
const name=(t:Resonator)=>t==='wood'?'木质':'玻璃'
const lossName=(n:number)=>n.toFixed(2)+' ×'
const waitMessage='正在计算两次轻叩…'
const audition=(i:number)=>el<HTMLButtonElement>('trial-play-'+i)
const tools=['wood','glass'] as const
const buttons=['trial-repeat','trial-save','trial-play-0','trial-play-1']
const input=()=>el<HTMLInputElement>('trial-loss')

export class Bench {
  private audio:Audio
  private worker?:Worker
  private takes?:[Trial,Trial]
  private body:Resonator='glass'
  private loss=1
  private version=0
  private timer=0
  private playing=-1
  private opened=false
  private pending=false

  constructor(player:Audio){
    this.audio=player
    el('trial-repeat').onclick=()=>this.solve(true)
    el('trial-save').onclick=()=>this.save()
    input().oninput=()=>{
      this.loss=input().valueAsNumber*.01
      this.solve()
    }
    for(const [i,key] of tools.entries()){
      el('trial-'+key).onclick=()=>{if(this.body!==key){this.body=key;this.solve()}}
      audition(i).onclick=()=>void this.play(i)
    }
    new ResizeObserver(()=>this.draw()).observe(el('trial-results'))
  }
  open(yes:boolean){
    if(yes===this.opened)return
    this.opened=yes
    if(yes)this.solve()
    else {
      this.stop()
      clearTimeout(this.timer)
      this.version++
      this.worker?.terminate()
      this.worker=undefined
      this.takes=undefined
    }
  }
  private stop(){
    this.audio.stopTrial()
    this.mark(-1)
  }
  private mark(which:number){
    if(which===this.playing)return
    this.playing=which
    for(const i of [0,1]){
      const btn=audition(i)
      const label=i===which?'停止':'试听'
      btn.innerHTML=icon(i===which?'Square':'Play')+label
      btn.setAttribute('aria-label',label+(i?' B 组':' A 组'))
    }
  }
  private async play(i:number){
    if(this.playing===i){this.stop();return}
    this.stop()
    if(this.audio.config.muted||!this.audio.config.volume){toast('直播间已静音，请先打开声音');return}
    if(!this.takes||this.pending)return
    this.mark(i)
    const v=this.version
    try{await this.audio.audition(this.takes[i],()=>{if(this.version===v&&this.playing===i)this.mark(-1)})}
    catch(e){this.mark(-1);warn(e)}
  }
  private busy(on:boolean){
    this.pending=on
    for(const id of buttons)el<HTMLButtonElement>(id).disabled=on
    el('trial-results').classList.toggle('pending',on)
  }
  private solve(again=false){
    if(!this.opened)return
    clearTimeout(this.timer)
    this.stop()
    this.busy(true)
    const id=++this.version
    for(const key of tools)pressed(el('trial-'+key),key===this.body)
    range('trial-loss',Math.round(this.loss*100),lossName(this.loss))
    text('trial-check',waitMessage)
    text('trial-same','')
    this.timer=window.setTimeout(async()=>{
      const buffers=await tables
      if(id!==this.version)return
      const first=!this.worker
      const fail=()=>{
        if(this.version!==id)return
        this.worker?.terminate();this.worker=undefined
        text('trial-check','计算失败，请重试')
        el<HTMLButtonElement>('trial-repeat').disabled=false
      }
      try{
        if(!this.worker){
          const script=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}))
          try{this.worker=new Worker(script)}finally{URL.revokeObjectURL(script)}
        }
        this.worker.onerror=fail
        this.worker.onmessage=({data})=>{
          if(data.id!==this.version)return
          if(data.error){fail();return}
          const a:Trial=data.reference,b:Trial=data.trial
          const diff=difference(a,b)
          const repeat=again&&this.takes&&this.takes[1].loss===b.loss&&this.takes[1].body===b.body?difference(this.takes[1],b):null
          this.takes=[a,b]
          for(const [i,t] of this.takes.entries()){
            text('trial-name-'+i,(i?'B':'A')+' · '+name(t.body))
            text('trial-mode-'+i,t.frequency+' Hz · '+t.decay+' ms')
          }
          this.draw()
          text('trial-same',diff.ticks?'受力轨迹不同，结果不可比':num(b.force.length)+' 个受力与碰撞采样点全部相同')
          text('trial-check',repeat?'重算 B 组 · '+num(b.left.length)+' 帧中 '+num(repeat.frames)+' 帧不同':
            'A / B · '+num(b.left.length)+' 帧中 '+num(diff.frames)+' 帧不同')
          this.busy(false)
        }
        this.worker.postMessage({id,body:this.body,loss:this.loss,tables:first?buffers:undefined})
      }catch{fail()}
    },again?0:95)
  }
  private draw(){
    if(!this.opened||!this.takes)return
    for(const [k,t] of this.takes.entries()){
      const canvas=el<HTMLCanvasElement>('trial-curve-'+k)
      const dpr=Math.min(devicePixelRatio,2),w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)continue
      canvas.width=w*dpr;canvas.height=h*dpr
      const g=canvas.getContext('2d')!
      g.scale(dpr,dpr)
      const color=k?'#edc0ff':'#99deff'
      g.strokeStyle=color;g.fillStyle=color+'38'
      g.beginPath();g.moveTo(0,h)
      for(let x=0;x<w;x++){
        let sum=0,n=0
        for(let i=Math.floor(x*t.left.length/w);i<(x+1)*t.left.length/w;i++){
          sum+=t.left[i]**2+t.right[i]**2;n++
        }
        const level=Math.max(0,Math.min(1,(10*Math.log10(sum/(2*n)+1e-14)+96)/83))
        g.lineTo(x+.5,h-.5-level*(h-2))
      }
      g.lineTo(w,h);g.stroke();g.fill()
    }
  }
  private save(){
    if(!this.takes||this.pending)return
    const [a,b]=this.takes
    const details=(t:Trial)=>({body:t.body,loss:t.loss,dominantHz:t.frequency,t60ms:t.decay})
    const data={version:1,seed:probeSeed,sampleRate:RATE,step:STEP,score:probeScore,
      a:details(a),b:details(b),frames:b.left.length,points:b.force.length,difference:difference(a,b),
      verify:'node tools/replay-experiment.mjs <参数文件>'}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    link.download='鲸眠-同轨轻叩-'+name(b.body)+'-'+b.loss.toFixed(2)+'.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
}
