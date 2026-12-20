import {AudioPump} from './pump.ts'

declare class AudioWorkletProcessor {port:MessagePort}
declare function registerProcessor(name:string,cls:unknown):void

class StudioProcessor extends AudioWorkletProcessor {
  private pump:AudioPump
  constructor(options:{processorOptions:{map:Int16Array,atlas:Int16Array}}) {
    super()
    const {map,atlas}=options.processorOptions
    this.pump=new AudioPump(this.port,map,atlas)
  }
  process(_inputs:Float32Array[][],outputs:Float32Array[][]) {
    this.pump.render(outputs[0][0],outputs[0][1])
    return true
  }
}
registerProcessor('whale-studio',StudioProcessor)
