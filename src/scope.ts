import {Sources} from './sources.ts'
import type {Stage} from './stage/stage.ts'
import type {Audio} from './audio.ts'
import {byId as el,text,pressed} from './dom.ts'
import {areas,catalog,motions,motionName} from './engine/catalog.ts'
import {clamp,type Pose} from './engine/models.ts'

// Read the two final PCM channels in parallel. The taps are sinks. They
// never connect to the speakers or the recording and require no microphone.
const N=4096
const palette=['#86dcff','#e8b1ff']
const storage='whale.scope.1'
class Trace {
  canvas:HTMLCanvasElement
  g:CanvasRenderingContext2D
  w=0
  h=0
  private scale=0
  constructor(id:string) {
    this.canvas=el(id)
    this.g=this.canvas.getContext('2d')!
  }
  start() {
    const {canvas:c,g}=this
    const scale=Math.min(devicePixelRatio,2)
    const w=c.clientWidth,h=c.clientHeight
    if(this.w!==w||this.h!==h||this.scale!==scale){
      this.scale=scale
      c.width=(this.w=w)*scale
      c.height=(this.h=h)*scale
      g.scale(scale,scale)
    }
    g.clearRect(0,0,w,h)
    return g
  }
  wave(input:Float32Array,color:string) {
    const g=this.start(),{w,h}=this
    const mid=h*.5
    const y=(v:number)=>mid*(1-clamp(v*7,-1,1))
    g.strokeStyle=color
    g.lineWidth=1
    g.beginPath()
    // Preserve tiny impulses between pixels instead of sampling across them.
    for(let x=0;x<w;x++){
      let lo=1,hi=-1
      for(let i=x*N/w|0;i<(x+1)*N/w;i++){
        lo=Math.min(input[i],lo)
        hi=Math.max(input[i],hi)
      }
      g.moveTo(x+.5,y(lo)+.46)
      g.lineTo(x+.5,y(hi)-.46)
    }
    g.stroke()
  }
  spectrum(inputs:Float32Array[],rate:number) {
    const g=this.start(),{w,h}=this
    g.strokeStyle='#d5e2ff1f'
    g.beginPath()
    for(let j=0;j<=4;j++){
      const x=Math.round(j*w/4)+.5
      g.moveTo(x,0);g.lineTo(x,h)
    }
    for(const y of [h/3,2*h/3,h-.5]){
      g.moveTo(0,y);g.lineTo(w,y)
    }
    g.stroke()
    for(const [k,data] of inputs.entries()){
      g.beginPath()
      const idx=(x:number)=>50*N/rate*256**(x/w)
      for(let x=0;x<=w;x+=2){
        const a=idx(x),b=idx(x+2),i=a|0
        const first=data[i],second=data[i+1]
        let v=Number.isFinite(first)&&Number.isFinite(second)?first+(a-i)*(second-first):first
        for(let j=i+1;j<b;j++)v=Math.max(v,data[j])
        g.lineTo(x,h*(1-clamp((v+102)/76)))
      }
      const color=palette[k],grad=g.createLinearGradient(0,0,0,h)
      grad.addColorStop(0,color+'88')
      grad.addColorStop(1,color+'0d')
      g.strokeStyle=color
      g.lineWidth=1.3
      g.stroke()
      g.lineTo(w,h);g.lineTo(0,h)
      g.fillStyle=grad
      g.fill()
    }
  }
}

// Six seconds of measured spectra at 30 columns per audio second. The
// horizontal axis follows the audio clock, including slow display frames.
class History {
  private canvas=document.createElement('canvas')
  private ctx=this.canvas.getContext('2d')!
  private line=this.ctx.createImageData(1,80)
  private last=-1
  constructor(){this.canvas.width=180;this.canvas.height=80}
  clear(){
    this.ctx.clearRect(0,0,180,80)
    this.last=-1
  }
  push(spectrum:Float32Array[],sampleRate:number,time:number){
    const column=Math.floor(30*time)
    if(column===this.last)return
    if(column<this.last||column>this.last+180)this.clear()
    // A dropped display frame must not discard the last six seconds.
    // Leave long gaps blank rather than painting unobserved measurements.
    if(this.last>=0&&column>this.last+3){
      for(let i=this.last+1;i<column;i++)this.ctx.clearRect(i%180,0,1,80)
      this.last=column-1
    }
    const data=this.line.data
    for(let i=0;i<80;i++){
      const a=Math.round(50*256**(i/80)*N/sampleRate)
      const b=Math.max(a+1,Math.round(50*256**((i+1)/80)*N/sampleRate))
      let l=-120,r=-120
      for(let k=a;k<b;k++){
        l=Math.max(l,spectrum[0][k])
        r=Math.max(r,spectrum[1][k])
      }
      l=clamp((l+91)/53)
      r=clamp((r+91)/53)
      const ix=(79-i)*4
      // Cyan on the left, lilac on the right, white for shared peaks.
      data[ix]=87*l+210*r
      data[ix+1]=212*l+106*r
      data[ix+2]=245*(l+r)
      data[ix+3]=255*clamp(Math.max(l,r)*1.6)
    }
    for(let i=this.last<0?column:this.last+1;i<=column;i++)this.ctx.putImageData(this.line,i%180,0)
    this.last=column
  }
  draw(graph:Trace){
    const ctx=graph.start(),w=graph.w,h=graph.h
    if(!w||!h)return
    const offset=(this.last+1)%180
    ctx.drawImage(this.canvas,0,0,180,80,-offset*w/180,0,w,h)
    if(offset)ctx.drawImage(this.canvas,0,0,180,80,w-offset*w/180,0,w,h)
    ctx.font='9px "Nunito Variable", sans-serif'
    for(const [text,y] of [['12.8k',8],['800',h*.51+3],['50 Hz',h-1]] as const){
      ctx.fillStyle='#081227ab';ctx.fillRect(0,y-8,ctx.measureText(text).width+5,10)
      ctx.fillStyle='#d5e5ff';ctx.fillText(text,2,y)
    }
  }
}

export class Scope {
  private node?:AudioNode
  private split?:ChannelSplitterNode
  private taps:AnalyserNode[]=[]
  private spectra=[new Float32Array(N/2),new Float32Array(N/2)]
  private wave=new Float32Array(N)
  private traces=[new Trace('osc-0'),new Trace('osc-1')]
  private chart=new Trace('spectrum')
  private history=new History()
  private past=false
  private request=0
  private panel=el('scope')
  private toggle=el('analyze')
  private pref:string|null=null
  private last=-1e5
  private prevText=-1e5
  private visible=false
  private player:Audio
  private stage:Stage
  private sources:Sources
  private foldedHeight=0
  private offline=false

  constructor(player:Audio,stage:Stage) {
    this.player=player
    this.sources=new Sources(player)
    this.stage=stage
    try {this.pref=localStorage.getItem(storage)} catch{}
    el('plot-line').onclick=()=>this.mode(false)
    el('plot-history').onclick=()=>this.mode(true)
    try{this.mode(localStorage.getItem('whale.plot')==='history')}catch{}
    this.toggle.setAttribute('aria-controls','scope')
    this.toggle.title='声学观察 (V)'
    this.toggle.onclick=()=>{
      this.pref=this.panel.hidden?'on':'off'
      try {localStorage.setItem(storage,this.pref)} catch{}
      this.layout()
    }
    el('fold-scope').onclick=()=>{this.toggle.click();this.toggle.focus({preventScroll:true})}
    window.addEventListener('resize',()=>this.layout())
    document.addEventListener('visibilitychange',()=>this.resume())
    new MutationObserver(()=>this.resume()).observe(el('studio'),{attributeFilter:['class']})
    const measure=new ResizeObserver(()=>this.arrange())
    for(const id of ['scope','method','cue'])measure.observe(el(id))
    measure.observe(document.querySelector('.deck')!)
    this.layout()
  }
  private arrange(){
    if(this.offline)return
    const narrow=innerWidth<=700&&innerHeight>=501&&innerHeight>=innerWidth
    if(!this.visible||!narrow){
      this.panel.style.removeProperty('top')
      const dock=this.visible&&this.sources.open&&innerWidth>=1000&&innerWidth/innerHeight>=1.3
      this.stage.reserve(0,0,dock?Math.ceil(innerWidth-this.panel.getBoundingClientRect().left+9):0)
      return
    }
    const top=Math.ceil(Math.max(document.querySelector('header')!.getBoundingClientRect().bottom,el('method').getBoundingClientRect().bottom,el('cue').getBoundingClientRect().bottom))+6
    this.panel.style.top=top+'px'
    const bottom=innerHeight-Math.floor(document.querySelector('.deck')!.getBoundingClientRect().top)
    if(!this.sources.open)this.foldedHeight=this.panel.offsetHeight
    this.stage.reserve(top+(this.foldedHeight||124)+1,bottom+26)
  }
  private mode(past:boolean){
    this.past=past
    pressed(el('plot-line'),!past)
    pressed(el('plot-history'),past)
    el('hz-ticks').hidden=past
    el('time-ticks').hidden=!past
    this.chart.canvas.setAttribute('aria-label',past?'双耳声谱图，横轴为最近六秒，纵轴由低频到高频':'左右耳频谱叠加图，对数频率')
    this.last=-1e5
    try{localStorage.setItem('whale.plot',past?'history':'spectrum')}catch{}
  }
  private layout(){
    const open=this.pref===null?this.sources.open||innerWidth>=1220&&innerWidth/innerHeight>=1.52&&innerHeight>=640:this.pref==='on'
    this.panel.hidden=!open
    this.toggle.setAttribute('aria-expanded',String(open))
    el('studio').classList.toggle('has-scope',open)
    this.resume()
  }
  private resume(){
    if(this.offline)return
    const s=el('studio').classList
    const show=!document.hidden&&!this.panel.hidden&&!s.contains('clean')&&!s.contains('sheet-open')
    this.sources.resume(show)
    if(!show){
      cancelAnimationFrame(this.request)
      this.attach()
      this.history.clear()
    }
    this.last=-1e5
    if(show&&!this.visible)this.request=requestAnimationFrame(this.paint)
    this.visible=show
    this.arrange()
  }
  private attach(node?:AudioNode) {
    if(this.node===node)return
    if(this.split&&this.node) {
      this.node.disconnect(this.split)
      this.split.disconnect()
    }
    this.node=node
    this.split=undefined
    this.taps=[]
    if(node){
      const split=this.split=node.context.createChannelSplitter(2)
      node.connect(split)
      for(let ch=0;ch<2;ch++){
        const tap=node.context.createAnalyser()
        tap.fftSize=N
        tap.smoothingTimeConstant=.49
        split.connect(tap,ch)
        this.taps.push(tap)
      }
    }
  }
  private actor(index:number,p:Pose|undefined,active:boolean){
    const row=el('force-'+index)
    row.hidden=!p
    if(!p)return
    const a=catalog[p.tool]
    const ear=p.zone!=='roam'?areas[p.zone]:motions[p.technique]
    const oral=a.player==='mouth'
    const speed=Math.round(p.speed)+' mm/s'
    const pressure=p.force.toFixed(2)+' N'
    const water=a.id==='tofu'
    const column=a.id==='stream'||a.id==='sakura'
    const moving=Math.round(Math.abs(p.slide))
    let measurement=pressure+'  '+speed
    if(oral)measurement='间距 '+p.w.toFixed(1)+' mm'
    else if(p.air&&column)measurement='倾角 '+Math.round(p.turn*180/Math.PI)+'°  流量 '+Math.round(100*p.flow)+'%'
    else if(a.id==='candy'&&p.paired)measurement=index===0?'溶解中 '+Math.round((p.candy?.wet??0)*100)+'%':'倾倒 '+Math.round(100*p.flow)+'%'
    else if(p.paired&&a.id!=='soup')measurement='相对 '+moving+' mm/s'
    else if(p.air)measurement=(water&&p.technique!=='squeeze'?'晃动 '+Math.round(Math.abs(p.slosh)*100)+'%':'握合 '+Math.round(p.grip*100)+'%')+'  '+speed
    else if(p.zone==='canal')measurement=(p.insertion*10).toFixed(1)+' mm  '+pressure
    const amount=oral?p.grip:p.air?column?p.flow:p.paired?Math.abs(p.slide)/240:p.energy:p.force/.44+p.hit
    row.style.setProperty('--amount',(active?clamp(amount)*100:0).toFixed(0)+'%')
    const values=[
      (index===2?'尾':index?'右':'左')+' · '+a.name,
      p.air?motions[p.technique]:oral?motionName(a.id,p.technique):ear,
      active?measurement:'待机'
    ]
    row.title=oral?'嘴到麦克风耳廓上沿的估算距离':p.air&&column?'瓶身倾角和模型相对流量':p.air?'握持或内部相对位移的归一化量和移动速度':p.zone==='canal'?'虚拟耳道探入量和法向力':'法向接触力和表面速度'
    for(let i=0;i<3;i++)if(row.children[i].textContent!==values[i])row.children[i].textContent=values[i]
  }
  // A frame-locked offline render uses the same graphs, measurements and
  // source traces. Only its clock and the supplier of PCM / FFT differ.
  beginCapture(){
    this.offline=true
    cancelAnimationFrame(this.request)
    this.attach()
    this.visible=true
    this.pref='on'
    this.layout()
    this.sources.resume(true)
    this.history.clear()
    this.prevText=-1e5
  }
  renderPCM(ms:number,waves:Float32Array[],bins:Float32Array[]){
    if(!this.offline)throw Error('Call beginCapture before supplying PCM')
    this.draw(ms,waves,bins)
  }
  private paint=(ms:number)=>{
    if(!this.visible)return
    this.request=requestAnimationFrame(this.paint)
    const {frame:f,node}=this.player
    if(ms-this.last<(f.running?(this.sources.open?16:33):144))return
    this.last=ms
    this.attach(node)
    this.draw(ms)
  }
  private draw(ms:number,waves?:Float32Array[],spectrum?:Float32Array[]){
    const {frame:f,node,config}=this.player
    this.sources.paint()
    for(let ch=0;ch<2;ch++) {
      const tap=this.taps[ch]
      const bins=this.spectra[ch]
      if(waves&&spectrum){
        this.wave.set(waves[ch])
        bins.set(spectrum[ch])
      }else if(tap){
        tap.getFloatTimeDomainData(this.wave)
        tap.getFloatFrequencyData(bins)
      } else this.wave.fill(0)
      let sq=0
      for(const v of this.wave)sq+=v*v
      const db=10*Math.log10(sq/N)
      if(db< -112)bins.fill(-Infinity)
      if(!this.sources.open||this.panel.dataset.source==='live')this.traces[ch].wave(this.wave,palette[ch])
      if(ms-this.prevText>=97)text('meter-'+ch,db< -112?'−∞':db.toFixed(1).replace('-','−'))
    }
    const rate=node?.context.sampleRate??48000
    if(f.running)this.history.push(this.spectra,rate,f.time)
    if(!this.sources.open){
      if(this.past)this.history.draw(this.chart)
      else this.chart.spectrum(this.spectra,rate)
    }
    if(ms-this.prevText>=97){
      this.prevText=ms
      text('scope-state',!f.running?(f.time?'已暂停':'待播放'):config.muted||!config.volume?'静音':(node?.context.sampleRate??48000)/1000+' kHz')
      for(const i of [0,1]){
        const h=f.hands[i]
        const here=catalog[h.tool].player!=='mouth'||(f.lips?f.lips.side===(i?1:-1):i===0)
        this.actor(i,f.visible[i]&&here?h:undefined,f.running)
      }
      this.actor(2,f.tail??undefined,f.running)
    }
  }
}
