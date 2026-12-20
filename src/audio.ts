import {AudioPump} from './engine/pump.ts'
import processor from './engine/worklet.ts?processor'
import pinna from './assets/contact.bin?url'
import ku from './assets/ku100.bin?url'
import { defaults } from './engine/models.ts'
import type { Command, Frame } from './engine/models.ts'
import { Studio, RATE } from './engine/studio.ts'

export const read16=async (url:string) => new Int16Array(await (await fetch(url)).arrayBuffer())
export const tables=Promise.all([read16(pinna),read16(ku)])

export function wav(chunks:Int16Array[]) {
  const n=chunks.reduce((len,c)=>len+c.byteLength,0)
  const h=new DataView(new ArrayBuffer(44))
  const str=(o:number,x:string)=>{for(let i=0;i<x.length;i++)h.setUint8(o+i,x.charCodeAt(i))}
  str(0,'RIFF')
  h.setUint32(4,n+36,true)
  str(8,'WAVEfmt ')
  h.setUint32(16,16,true)
  h.setUint16(20,1,true)
  h.setUint16(22,2,true)
  h.setUint32(24,RATE,true)
  h.setUint32(28,RATE*4,true)
  h.setUint16(32,4,true)
  h.setUint16(34,16,true)
  str(36,'data')
  h.setUint32(40,n,true)
  return new Blob([h.buffer,...chunks.map(c=>c.buffer as ArrayBuffer)],{type:'audio/wav'})
}

type LocalProcessor=ScriptProcessorNode&{port:MessagePort,onprocessorerror:()=>void}

// Some clients reach the player by a private IP over HTTP. AudioWorklet
// is secure-context-only. Use the same engine and recording protocol with
// a larger callback buffer when only the older Web Audio node is present.
function httpProcessor(ctx:AudioContext,map:Int16Array,atlas:Int16Array){
  if(typeof ctx.createScriptProcessor!=='function')throw new Error('此浏览器需要安全连接才能播放，请改用离线版')
  const channel=new MessageChannel()
  const pump=new AudioPump(channel.port1,map,atlas)
  const node=ctx.createScriptProcessor(2048,0,2) as LocalProcessor
  node.port=channel.port2
  node.onaudioprocess=({outputBuffer})=>{
    try {pump.render(outputBuffer.getChannelData(0),outputBuffer.getChannelData(1))}
    catch {node.onaudioprocess=null;node.onprocessorerror()}
  }
  ctx.addEventListener('statechange',()=>{
    if(ctx.state==='closed'){
      node.onaudioprocess=null
      channel.port1.close()
      channel.port2.close()
    }
  })
  return node
}

export class Audio {
  config={...defaults}
  ctx?: AudioContext
  node?:AudioWorkletNode|LocalProcessor
  ready?:Promise<void>
  frame:Frame
  preview:Studio
  onFrame:(frame:Frame)=>void=()=>{}
  onError:(message:string)=>void=()=>{}
  onRecording:(data:Blob)=>void=()=>{}
  recording=false
  recordStart=0
  private recorded:Int16Array[]=[]
  private waiting=new Map<number,{resolve:(data:any)=>void,reject:(e:Error)=>void}>()
  private output?:GainNode
  private trial?:{source:AudioBufferSourceNode,gain:GainNode,done:()=>void}
  private pass=0
  private id=0
  private backlog:Command[]=[]
  private buffers:[Int16Array,Int16Array]

  constructor(buffers:[Int16Array,Int16Array]) {
    this.buffers=buffers
    this.preview=new Studio(...buffers)
    this.frame=this.preview.frame()
  }

  async unlock() {
    if (!this.ctx || this.ctx.state==='closed') {
      this.ctx=new AudioContext({sampleRate:RATE,latencyHint:'interactive'})
      const ctx=this.ctx
      this.ready=this.attach(ctx).catch(err=>{
        ctx.close().catch(()=>{})
        this.ctx=undefined
        this.node=undefined
        throw err
      })
    }
    await Promise.all([this.ctx.resume(),this.ready])
  }

  private async processor(ctx:AudioContext) {
    if(!ctx.audioWorklet)return httpProcessor(ctx,...this.buffers)
    // file: pages have opaque origins. Chromium rejects blob:null worklets
    // there, while a self-contained data module works without a web server.
    const standalone=location.protocol==='file:'
    const url=standalone ? 'data:text/javascript;charset=utf-8,'+encodeURIComponent(processor)
      : URL.createObjectURL(new Blob([processor],{type:'text/javascript'}))
    try { await ctx.audioWorklet.addModule(url,{credentials:'omit'}) }
    finally { if(!standalone) URL.revokeObjectURL(url) }
    const [map,atlas]=this.buffers
    return new AudioWorkletNode(ctx,'whale-studio',{
      numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],
      processorOptions:{map,atlas}
    })
  }

  private async attach(ctx:AudioContext) {
    const node=this.node=await this.processor(ctx)
    node.port.onmessage=({data})=>{
      if(data.frame) this.observe(data.frame)
      if(data.chunk && this.recording) this.recorded.push(data.chunk)
      if(data.id) {
        const cb=this.waiting.get(data.id)
        if(data.error) cb?.reject(new Error(data.error))
        else cb?.resolve(data)
        this.waiting.delete(data.id)
      } else if(data.error) this.onError(data.error)
    }
    node.onprocessorerror=()=>{
      this.onError('音频处理已中断，点击播放可重新连接')
      this.observe({...this.frame,running:false})
      this.waiting.forEach(p=>p.reject(new Error('音频处理已中断')))
      this.waiting.clear()
      ctx.close().catch(()=>{})
      this.node=undefined
      this.ctx=undefined
    }
    // Auditions have a separate route to the speakers. The recorder and
    // the analyser remain connected only to the performance.
    this.output=ctx.createGain()
    node.connect(this.output)
    this.output.connect(ctx.destination)
    for(const op of this.backlog) node.port.postMessage({op})
    this.backlog=[]
  }

  private observe(frame:Frame) {
    this.frame=frame
    if(frame.running && !frame.change && frame.tool!==this.config.tool && this.config.cycle>0 && !frame.score) this.config.tool=frame.tool
    this.onFrame(frame)
    if(this.recording && frame.time-this.recordStart>=1800) void this.finish()
  }

  post(op:Command) {
    if(op.type==='settings'&&(op.value.muted||!op.value.volume)||op.type==='run'&&!op.value)this.stopTrial()
    if(this.trial&&op.type==='settings')this.trial.gain.gain.setTargetAtTime(this.trialVolume(op.value.volume),this.trial.gain.context.currentTime,.009)
    if(this.node) this.node.port.postMessage({op})
    else {
      if(op.type==='settings' || op.type==='timer' || op.type==='listener') {
        this.backlog=this.backlog.filter(last=>last.type!==op.type)
      }
      if(op.type==='clear' || (op.type==='score' && !op.append)) this.backlog=this.backlog.filter(last=>last.type!=='score')
      this.preview.send(op)
      this.backlog.push(op)
      this.observe(this.preview.frame())
    }
  }

  async request(op:Command|{type:'listen',seconds:number}) {
    if(!this.node) {
      if(op.type==='listen') throw new Error('还没有可以回听的声音')
      this.post(op)
      return
    }
    const id=++this.id
    return new Promise<any>((resolve,reject)=>{
      this.waiting.set(id,{resolve,reject})
      this.node!.port.postMessage({op,id})
    })
  }

  private trialVolume(level:number){
    return Math.min(1.12,(level/.5)**1.18)
  }
  async audition(take:{left:Float32Array,right:Float32Array},done:()=>void) {
    this.stopTrial()
    const token=this.pass
    await this.unlock()
    if(token!==this.pass||this.config.muted||!this.config.volume){done();return}
    const ctx=this.ctx!,out=this.output!
    const source=ctx.createBufferSource(),gain=ctx.createGain()
    const buffer=ctx.createBuffer(2,take.left.length,RATE)
    buffer.getChannelData(0).set(take.left)
    buffer.getChannelData(1).set(take.right)
    source.buffer=buffer
    source.connect(gain)
    gain.gain.value=this.trialVolume(this.config.volume)
    gain.connect(ctx.destination)
    this.trial={source,gain,done}
    source.onended=()=>{
      source.disconnect();gain.disconnect()
      if(this.trial?.source===source)this.endTrial()
    }
    out.gain.setTargetAtTime(0,ctx.currentTime,.024)
    source.start(ctx.currentTime+.02)
  }
  private endTrial(){
    const prev=this.trial
    this.trial=undefined
    if(!prev)return
    this.output?.gain.setTargetAtTime(1,this.output.context.currentTime,.035)
    prev.done()
  }
  stopTrial(){
    this.pass++
    if(!this.trial)return
    const {source,gain}=this.trial
    const now=gain.context.currentTime
    gain.gain.setTargetAtTime(0,now,.006)
    source.stop(now+.035)
    this.endTrial()
  }

  async start() {
    await this.unlock()
    await this.request({type:'run',value:true})
  }

  pause() { this.post({type:'run',value:false}) }
  sync() { this.post({type:'settings',value:{...this.config}}) }

  async record() {
    if(this.recording) return this.finish()
    if(!this.frame.running) await this.start()
    this.recorded=[]
    this.recording=true
    this.recordStart=this.frame.time
    this.post({type:'record',value:true})
  }

  private closing=false
  async finish() {
    if(this.closing || !this.recording) return
    this.closing=true
    try {
      await this.request({type:'record',value:false})
      if(this.recorded.length) this.onRecording(wav(this.recorded))
    } finally {
      this.recording=false
      this.closing=false
      this.recorded=[]
    }
  }
}
