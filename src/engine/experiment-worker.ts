import {experiment,type Resonator,type Trial} from './experiment.ts'

let tables:[Int16Array,Int16Array]
let reference:Trial|undefined
type Options={tables?:[Int16Array,Int16Array],body:Resonator,loss:number,id:number}
self.onmessage=({data}:{data:Options})=>{
  try{
    if(data.tables)tables=data.tables
    if(!reference)reference=experiment(tables,'wood',1)
    const trial=experiment(tables,data.body,data.loss)
    self.postMessage({id:data.id,trial,reference})
  }catch(e){self.postMessage({id:data.id,error:String(e)})}
}
