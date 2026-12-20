// Run a single isolated browser per reel. A lost graphics context cannot
// leave a partial file in the assembly list. Retry from the chapter start.
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const script=fileURLToPath(new URL('./ui-encode.mjs',import.meta.url))
const [dir,mode,...jobs]=process.argv.slice(2)
if(!jobs.length||!['show','cuts'].includes(mode))throw Error('Supply show or cuts and their numbers')
for(const key of jobs){
  for(let pass=1;pass<=3;pass++){
    console.log(new Date().toISOString(),'Start',mode,key,'attempt',pass)
    const result=spawnSync(process.execPath,[script,dir,mode,key],{windowsHide:true,stdio:'inherit'})
    if(result.error)throw result.error
    if(!result.status&&!result.signal)break
    console.error(new Date().toISOString(),'Unfinished',mode,key,'attempt',pass)
    if(pass===3)throw Error('Repeated failure on '+key)
  }
}
