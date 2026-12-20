import {Bench} from './bench.ts'
import type {Audio} from './audio.ts'
import {tables} from './audio.ts'
import {byId as el,text,pressed} from './dom.ts'
import {catalog} from './engine/catalog.ts'
import {observation,type Lane} from './engine/observations.ts'
import {RATE} from './engine/studio.ts'

const tabs=['live','compare','data'] as const
type Tab=typeof tabs[number]
const inks=['#97dfff','#edbfff','#86e8d6']
const duration=4
const columns=125
const numbers=new Intl.NumberFormat('en-US')

class Strip {
  private c:HTMLCanvasElement
  private points=new Float32Array(columns)
  private last=-1
  private row:number
  constructor(row:number){
    this.row=row
    this.c=el('signal-'+row)
  }
  clear(){this.points.fill(0);this.last=-1}
  draw(value:Lane,slot:number,color:string,active:boolean){
    const c=this.c,w=c.clientWidth,h=c.clientHeight
    if(!w||!h)return
    const dpr=Math.min(devicePixelRatio,2)
    if(c.width!==Math.floor(w*dpr)||c.height!==Math.floor(h*dpr)){c.width=w*dpr;c.height=h*dpr}
    const g=c.getContext('2d')!
    g.setTransform(dpr,0,0,dpr,0,0)
    g.clearRect(0,0,w,h)
    if(active){
      if(slot<this.last||slot-this.last>=columns)this.clear()
      if(this.last>=0)for(let i=this.last+1;i<slot;i++){
        // Bridge small display skips rather than inserting fictitious
        // silence between two measured control blocks.
        const f=(i-this.last)/(slot-this.last)
        this.points[i%columns]=slot-this.last<6?this.points[this.last%columns]*(1-f)+f*value.amount:0
      }
      const k=slot%columns
      this.points[k]=this.last===slot?Math.max(value.amount,this.points[k]):value.amount
      this.last=slot
    }
    text('signal-key-'+this.row,value.label)
    text('signal-value-'+this.row,active?value.value:'—')
    g.strokeStyle='#b3caf925'
    g.beginPath()
    for(let i=0;i<=4;i++){const x=.5+Math.floor((w-1)*i/4);g.moveTo(x,.5);g.lineTo(x,h)}
    g.moveTo(0,h*.5+.5);g.lineTo(w,h*.5+.5);g.stroke()
    const gradient=g.createLinearGradient(0,0,0,h)
    gradient.addColorStop(0,color+'63');gradient.addColorStop(1,color+'0b')
    g.fillStyle=gradient;g.strokeStyle=color;g.lineWidth=1.3
    g.beginPath()
    for(let i=0;i<columns;i++){
      const q=this.points[(this.last+1+i)%columns]
      g.lineTo(i*w/(columns-1),h-1-q*(h-2))
    }
    g.stroke();g.lineTo(w,h);g.lineTo(0,h);g.fill()
  }
}

export class Sources {
  private bench:Bench
  private player:Audio
  private panel=el('scope')
  private selected=0
  private latch=-1
  private tag=''
  private tab:Tab='live'
  private strips=[new Strip(0),new Strip(1),new Strip(2)]
  private visible=false
  get open(){return !el('source-panel').hidden}
  get comparing(){return this.open&&this.tab==='compare'}
  constructor(player:Audio){
    this.player=player
    this.bench=new Bench(player)
    el('source-open').onclick=()=>this.toggle(true)
    el('scope-back').onclick=()=>this.toggle(false)
    for(const tab of tabs)el('source-'+tab).onclick=()=>this.switch(tab)
    for(let i=0;i<3;i++)el('pick-'+i).onclick=()=>{this.latch=this.selected=i;this.paint()}
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&this.visible&&this.open){e.stopPropagation();this.toggle(false)}
    },true)
    tables.then(([ears,hrir])=>{
      text('size-ear','contact.bin · '+numbers.format(ears.byteLength)+' 字节')
      text('size-hrir','ku100.bin · '+numbers.format(hrir.byteLength)+' 字节')
    })
  }
  resume(visible:boolean){
    this.visible=visible
    if(!visible){this.clear();this.bench.open(false)}
    else if(this.comparing)this.bench.open(true)
  }
  private toggle(open:boolean){
    this.panel.classList.toggle('tracking',open)
    el('scope-back').hidden=!open
    el('source-open').hidden=open
    el('source-open').setAttribute('aria-expanded',String(open))
    el('source-panel').hidden=!open
    text('scope-title',open?'建模音源':'声学观察')
    this.switch('live')
    el(open?'source-live':'source-open').focus({preventScroll:true})
  }
  private switch(tab:Tab){
    this.tab=tab
    this.panel.dataset.source=this.open?tab:''
    this.panel.scrollTop=0
    for(const key of tabs){
      el('trace-'+key).hidden=key!==tab
      pressed(el('source-'+key),key===tab)
    }
    this.bench.open(this.visible&&this.comparing)
    this.paint()
  }
  private clear(){for(const strip of this.strips)strip.clear()}
  paint(){
    if(!this.visible||!this.open||this.comparing)return
    const f=this.player.frame,trace=f.trace
    if(this.tab==='data'){
      text('count-motion',numbers.format(trace.ticks))
      text('count-pcm',numbers.format(trace.frames))
      return
    }
    const poses=[...f.hands,f.tail]
    for(const [i,p] of poses.entries()){
      if(i<2&&(!f.visible[i]||p&&catalog[p.tool].player==='mouth'&&f.lips&&f.lips.side!==(i?1:-1)))poses[i]=null
    }
    const first=poses.findIndex(Boolean)
    if(!poses[this.selected]||this.latch<0)this.selected=first
    const index=this.selected
    for(const [i,p] of poses.entries()){
      const b=el('pick-'+i)
      b.hidden=!p
      if(!p)continue
      pressed(b,i===index)
      text(b.id,(i===2?'':i?'右 · ':'左 · ')+catalog[p.tool].name)
    }
    const p=poses[index]
    if(!p){
      this.clear()
      text('source-note','没有正在演奏的声源。播放后会跟随动作显示。')
      text('source-units','—')
      for(const strip of this.strips)strip.draw({amount:0,label:'—',value:'—'},0,inks[0],false)
    }else{
      const id=[index,p.tool,p.technique,p.zone].join('/')
      if(id!==this.tag){this.clear();this.tag=id}
      const value=observation(p,trace.sources[index])
      text('source-note',value.motion+' · '+value.note)
      text('source-units',f.running?value.units:'播放后显示实时数据')
      this.panel.style.setProperty('--source-color',inks[index])
      const step=Math.floor(trace.frames*columns/(RATE*duration))
      this.strips.forEach((s,i)=>s.draw(value.lanes[i],step,i===2?inks[index]:i===1?'#e6cb9c':'#a1e5db',f.running))
    }
    text('source-space','KU100 · 混响 '+Math.round(trace.wet*100)+'%')
  }
}
