import { Studio, RATE } from './studio.ts'
import type { Command } from './models.ts'

type Message=Command|{type:'listen',seconds:number}

// Shared callback for the AudioWorklet and private HTTP compatibility path.
export class AudioPump {
  port:MessagePort
  engine: Studio
  history=new Int16Array(RATE*2*6)
  index=0
  available=0
  frames=0
  batch: Int16Array|null=null
  write=0
  constructor(port:MessagePort,map:Int16Array,atlas:Int16Array) {
    this.port=port
    this.engine=new Studio(map,atlas)
    this.port.onmessage=({data}:{data:{op:Message,id?:number}})=>{
      const {op,id}=data
      try {
        if(op.type==='listen') {
          const len=Math.min(this.available,Math.round(RATE*op.seconds)*2)
          const take=new Int16Array(len)
          const start=(this.index+this.history.length-len)%this.history.length
          const split=Math.min(this.history.length-start,len)
          take.set(this.history.subarray(start,start+split))
          if(split<len) take.set(this.history.subarray(0,len-split),split)
          this.port.postMessage({id,take},[take.buffer])
          return
        }
        if (op.type==='record') {
          if(op.value) {
            if(!this.batch) this.batch=new Int16Array(32768)
          } else {
            this.flush()
            this.batch=null
          }
        } else this.engine.send(op)
        this.port.postMessage({id,frame:this.engine.frame()})
      } catch(error) {
        this.port.postMessage({id,error:String(error)})
      }
    }
  }
  flush() {
    if(this.batch && this.write) {
      const chunk=this.batch.slice(0,this.write)
      this.port.postMessage({chunk},[chunk.buffer])
      this.write=0
    }
  }
  render(l:Float32Array,r:Float32Array) {
    const playing=this.engine.running
    this.engine.render(l,r)
    if (playing) {
      for(let i=0;i<l.length;i++) {
        const x=Math.round(l[i]*32767), y=Math.round(r[i]*32767)
        this.history[this.index++]=x
        this.history[this.index++]=y
        if(this.index===this.history.length) this.index=0
        if(this.batch) {
          this.batch[this.write++]=x
          this.batch[this.write++]=y
          if(this.write===this.batch.length) this.flush()
        }
      }
      this.available=Math.min(this.history.length,this.available+l.length*2)
    }
    this.frames+=l.length
    if((this.frames>=1024 && playing) || this.frames>=RATE/3 || playing!==this.engine.running) {
      this.frames=0
      this.port.postMessage({frame:this.engine.frame()})
    }
  }
}
