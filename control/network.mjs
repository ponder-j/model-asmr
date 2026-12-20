// One HTTP listener per opted-in adapter address. The authenticated API
// and its websocket are owned by a different, loopback-only server.
import os from 'node:os'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import {BlockList,isIP} from 'node:net'
import {execFileSync} from 'node:child_process'
import {root} from './bounce.mjs'
import {servePlayer,responseHeaders} from './player-files.mjs'

const configFile=port=>path.join(root,'.local','network-'+port+'.json')
const privateV4=new BlockList()
privateV4.addSubnet('10.0.0.0',8)
privateV4.addSubnet('172.16.0.0',12)
privateV4.addSubnet('192.168.0.0',16)
const tails=new BlockList()
tails.addSubnet('100.64.0.0',10)
tails.addSubnet('fd7a:115c:a1e0::',48,'ipv6')
const permittedName=s=>typeof s==='string'&&/^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/i.test(s)
const hostForIp=ip=>isIP(ip)===6?'['+ip+']':ip
const family=ip=>isIP(ip)===6?'ipv6':'ipv4'
const tunnel=name=>/^(Tailscale|tailscale\d+)$/i.test(name)
function tailName(){
  try{
    const out=execFileSync('tailscale',['status','--json'],{encoding:'utf8',windowsHide:true,timeout:3500,maxBuffer:10_000_000})
    const dns=JSON.parse(out).Self?.DNSName?.replace(/\.$/,'').toLowerCase()
    if(permittedName(dns)&&dns.endsWith('.ts.net'))return dns
  }catch{}
  return ''
}
function profile(name,item){
  if(item.internal||!isIP(item.address))return
  if(tunnel(name)){
    if(tails.check(item.address,family(item.address)))return 'tail'
    return
  }
  if(item.family!=='IPv4'||!privateV4.check(item.address))return
  const prefix=Number(item.cidr?.split('/')[1])
  if(!Number.isInteger(prefix)||prefix<8||prefix>32)return
  const subnet=item.address.split('.').map((v,i)=>Number(v)&Number(item.netmask.split('.')[i])).join('.')
  return subnet+'/'+prefix
}
export function configureNetwork(port,enable,names=[],all=os.networkInterfaces()){
  const file=configFile(port)
  if(!enable){
    fs.rmSync(file,{force:true})
    return
  }
  if(!names.length){
    names=Object.keys(all).filter(n=>!/^vEthernet|^(lo|docker|br-|vbox|vmnet|virbr|wsl|utun|tun\d)/i.test(n))
  }
  const adapters=[]
  for(const name of new Set(names)){
    const nets=[...new Set((all[name]||[]).map(item=>profile(name,item)).filter(Boolean))]
    for(const net of nets)adapters.push({name,net})
  }
  if(!adapters.length)throw Error('找不到可用的局域网或 Tailscale 地址')
  const dns=adapters.some(x=>x.net==='tail')?tailName():''
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,JSON.stringify({adapters,dns},null,2),{mode:0o600})
}

export function bindings(config,all=os.networkInterfaces()){
  const result=[]
  for(const {name,net} of config.adapters){
    for(const item of all[name]??[]){
      if(!net||profile(name,item)!==net)continue
      const ip=item.address
      const hosts=[hostForIp(ip)]
      const tail=net==='tail'
      if(tail&&permittedName(config.dns)&&config.dns.endsWith('.ts.net')){
        hosts.push(config.dns,config.dns.split('.')[0])
      }
      const sources=tail?tails:new BlockList()
      if(!tail){
        const [subnet,prefix]=net.split('/')
        sources.addSubnet(subnet,Number(prefix))
      }
      result.push({name,net,ip,hosts,accept:remote=>{
        if(!isIP(remote))return false
        if(!tail&&!privateV4.check(remote))return false
        return sources.check(remote,family(remote))
      }})
    }
  }
  return result
}

function startListener(port,binding){
  const allowed=new Set(binding.hosts.map(s=>s.toLowerCase()+':'+port))
  const server=http.createServer({headersTimeout:10000,requestTimeout:15000},(req,res)=>{
    responseHeaders(res)
    const host=req.headers.host?.toLowerCase()
    if(!allowed.has(host)||(req.headers.origin&&req.headers.origin!=='http://'+host)){
      res.writeHead(403);res.end();return
    }
    servePlayer(req,res)
  })
  server.on('connection',stream=>{
    if(!binding.accept(stream.remoteAddress))stream.destroy()
  })
  server.on('upgrade',(_req,stream)=>stream.destroy())
  server.maxConnections=96
  server.keepAliveTimeout=4500
  return new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen({port,host:binding.ip,exclusive:true,ipv6Only:isIP(binding.ip)===6},()=>resolve(server))
  })
}
function stopListener(s){
  s.close()
  s.closeAllConnections()
}

export class PlayerNetwork {
  port
  open=new Map()
  configured=[]
  issues=[]
  closed=false
  running=null
  timer=null
  constructor(port){this.port=port}
  status(){
    const urls=new Set()
    for(const {binding} of this.open.values())for(const host of binding.hosts)urls.add('http://'+host+':'+this.port+'/')
    return {enabled:this.configured.length>0,urls:[...urls],issues:this.issues}
  }
  async start(){
    // Handle renewals and Tailscale going away or coming back. A different
    // private subnet never inherits permission from the previous location.
    this.timer=setInterval(()=>this.refresh().catch(()=>{}),15000)
    this.timer.unref()
    await this.refresh()
  }
  close(){
    this.closed=true
    clearInterval(this.timer)
    for(const {server} of this.open.values())stopListener(server)
    this.open.clear()
  }
  refresh(){
    if(this.running)return this.running.then(()=>this.refresh())
    this.running=this.sync().finally(()=>{this.running=null})
    return this.running
  }
  async sync(){
    if(this.closed)return
    this.issues=[]
    let config={adapters:[]}
    const filename=configFile(this.port)
    let entries=[]
    try{
      if(fs.existsSync(filename))config=JSON.parse(fs.readFileSync(filename,'utf8'))
      entries=bindings(config)
    }catch{
      config={adapters:[]}
      this.issues.push('内网设置无效，已停止共享')
    }
    this.configured=config.adapters
    for(const [ip,current] of this.open){
      if(entries.some(b=>ip===b.ip&&b.name===current.binding.name&&b.net===current.binding.net&&b.hosts.join()===current.binding.hosts.join()))continue
      stopListener(current.server)
      this.open.delete(ip)
    }
    for(const item of this.configured)if(!entries.some(b=>b.name===item.name&&b.net===item.net)){
      this.issues.push(item.name+' 暂无已授权网段的地址')
    }
    for(const binding of entries){
      if(this.closed||this.open.has(binding.ip))continue
      try{
        const server=await startListener(this.port,binding)
        if(this.closed)stopListener(server)
        else this.open.set(binding.ip,{server,binding})
      }catch(e){this.issues.push(binding.ip+' '+(e.code||'无法监听'))}
    }
  }
}
