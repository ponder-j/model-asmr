import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {setTimeout as wait} from 'node:timers/promises'
import {root} from './bounce.mjs'
import {command} from './schema.mjs'

const port=Number(process.env.WHALE_PORT||43127)
if (!Number.isInteger(port) || port<1024 || port>65535) throw new Error('WHALE_PORT must be 1024–65535')
export const url='http://127.0.0.1:'+port
const session=path.join(root,'.local','studio-'+port+'.json')
async function local(route,body) {
  const {key}=JSON.parse(fs.readFileSync(session,'utf8'))
  const result=await fetch(url+'/api/'+route,{method:body?'POST':'GET',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(8300)})
  const data=await result.json()
  if(!result.ok) throw new Error(data.error||result.statusText)
  return data
}

export async function status() {
  try {return await local('state')} catch(err) {
    return {url,connected:false,offline:true,reason:fs.existsSync(session)?'直播间服务未运行':'请先执行 node whale.mjs open'}
  }
}
export async function send(op) {
  const checked=command.parse(op)
  if(!fs.existsSync(session)) throw new Error('请先执行 node whale.mjs open')
  try {return await local('cmd',checked)}
  catch(err) { if(err.cause?.code==='ECONNREFUSED') throw new Error('直播间服务未运行，请执行 node whale.mjs open'); throw err }
}

function detached(exe,args) {
  const child=spawn(exe,args,{cwd:root,windowsHide:true,detached:true,stdio:'ignore',shell:false})
  child.unref()
  return new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject)})
}
export async function openStudio(openBrowser=true) {
  const s=await status()
  if(s.offline) {
    if(!fs.existsSync(path.join(root,'dist','index.html'))) throw new Error('请先执行 npm run build')
    await detached(process.execPath,[path.join(root,'control','hub.mjs')])
    for(let i=0;i<50;i++) {
      await wait(100)
      if(!(await status()).offline) break
    }
    if((await status()).offline) throw new Error('本地服务无法启动，请检查端口 '+port)
  }
  if(openBrowser && !s.connected) {
    if(process.platform==='win32') await detached('rundll32.exe',['url.dll,FileProtocolHandler',url])
    else await detached(process.platform==='darwin'?'open':'xdg-open',[url])
    for(let i=0;i<50;i++) {
      await wait(160)
      const now=await status()
      if(now.connected && now.state) return now
    }
  }
  return status()
}
export async function closeStudio() {return local('close',{})}

export async function sharePlayer(mode,names=[]) {
  if(!['on','off','status'].includes(mode))throw Error('用法为 node whale.mjs lan on | off | status')
  if(mode!=='status'){
    const {configureNetwork}=await import('./network.mjs')
    configureNetwork(port,mode==='on',names)
  }
  const hub=mode==='on'?await openStudio(false):await status()
  if(hub.offline)return {offline:true,enabled:fs.existsSync(path.join(root,'.local','network-'+port+'.json')),urls:[]}
  if(hub.network===undefined)throw Error('请先重启旧版本机服务加载内网功能')
  return mode==='status'?hub.network:local('network',{})
}

export async function waitFor({seconds=6,timeout=30,revision}={}) {
  const until=Date.now()+timeout*1000
  for(;;) {
    const s=await status()
    const state=s.state
    if(!s.connected || !state || !state.running || (state.score && state.score.remaining<=seconds) || (revision!==undefined && s.revision!==revision)) return s
    if(Date.now()>=until) return {...s,timeout:true}
    await wait(180)
  }
}
