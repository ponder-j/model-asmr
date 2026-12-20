// Same-origin browser stream and authenticated local commands. The server
// has no general file API, shell endpoint, microphone or remote model call.
import http from 'node:http'
import {servePlayer,responseHeaders} from './player-files.mjs'
import {PlayerNetwork} from './network.mjs'
import fs from 'node:fs'
import path from 'node:path'
import { randomBytes,randomUUID } from 'node:crypto'
import { WebSocketServer,WebSocket } from 'ws'
import {root} from './bounce.mjs'
import {command,explanation} from './schema.mjs'
import {fileURLToPath} from 'node:url'

const directory=path.resolve(root,'dist')
const host='127.0.0.1'

export function createHub(port=43127,{share=false}={}) {
  const network=share?new PlayerNetwork(port):null
  if(!fs.existsSync(path.join(directory,'index.html'))) throw new Error('先运行 npm run build 生成直播间')
  const origin='http://'+host+':'+port
  const key=randomBytes(32).toString('hex')
  const session=path.join(root,'.local','studio-'+port+'.json')
  const server=http.createServer()
  const socket=new WebSocketServer({noServer:true,maxPayload:2_000_000,perMessageDeflate:false})
  let active=null
  let state=null
  let last=0
  let version=0
  let lastRequest=null
  const pending=new Map()
  const snapshots=()=>({url:origin,connected:!!active,updatedMs:last?Date.now()-last:null,revision:version,request:lastRequest,state,network:network?.status()})
  function send(client,payload) {
    if(client?.readyState===WebSocket.OPEN) client.send(JSON.stringify(payload))
  }
  function cancelPending() {
    for(const op of pending.values()) {clearTimeout(op.timer);op.reply({error:'直播间连接已断开'},409)}
    pending.clear()
  }
  function adopt(ws) {
    if(ws===active) return
    cancelPending()
    send(active,{kind:'standby'})
    active=ws
    state=null
    last=0
    version++
    send(ws,{kind:'active'})
  }
  server.on('upgrade',(req,stream,head)=>{
    if (req.url!=='/stage' || req.headers.origin!==origin || req.headers.host!==host+':'+port) return stream.destroy()
    socket.handleUpgrade(req,stream,head,ws=>socket.emit('connection',ws))
  })
  socket.on('connection',ws=>{
    ws.alive=true
    ws.on('pong',()=>{ ws.alive=true })
    ws.on('error',()=>ws.terminate())
    ws.on('message',(raw)=>{
      let msg
      try {msg=JSON.parse(raw.toString())} catch {return}
      if (!msg || typeof msg!=='object') return
      if(msg.kind==='claim') adopt(ws)
      if(ws!==active) return
      if(msg.kind==='state') {
        state=msg.body
        last=Date.now()
      }
      if(msg.kind==='wish' && typeof msg.text==='string') {
        lastRequest={id:++version,text:msg.text.slice(0,300),at:new Date().toISOString()}
      }
      if(msg.kind==='ack') {
        const op=pending.get(msg.id)
        if(!op) return
        clearTimeout(op.timer)
        pending.delete(msg.id)
        if(msg.error) return op.reply({error:String(msg.error).slice(0,500)},400)
        if(msg.body?.state) {
          state=msg.body.state
          last=Date.now()
        }
        version++
        op.reply({...snapshots(),...msg.body})
      }
    })
    ws.on('close',()=>{
      if(ws!==active) return
      active=null
      last=0
      state=null
      cancelPending()
      version++
      for(const client of socket.clients) if(client.readyState===WebSocket.OPEN) {adopt(client);break}
    })
    if(!active) adopt(ws)
    else send(ws,{kind:'standby'})
  })
  const health=setInterval(()=>{
    for(const client of socket.clients) {
      if(!client.alive) {client.terminate();continue}
      client.alive=false
      client.ping()
    }
  },15000).unref()
  function close() {
    clearInterval(health)
    network?.close()
    for(const ws of socket.clients) ws.terminate()
    server.close()
    server.closeAllConnections()
    try { if(JSON.parse(fs.readFileSync(session,'utf8')).key===key) fs.unlinkSync(session) } catch {}
  }
  server.on('request',async(req,res)=>{
    responseHeaders(res)
    const reply=(data,code=200)=>{
      if(res.writableEnded) return
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(data))
    }
    if(req.headers.host!==host+':'+port || (req.headers.origin && req.headers.origin!==origin)) return reply({error:'Origin rejected'},403)
    let url
    try{url=new URL(req.url,origin)}catch{return reply({},400)}
    if(url.pathname.startsWith('/api/')) {
      if(req.headers.authorization!=='Bearer '+key) return reply({error:'Local studio key required'},401)
      if(req.method==='GET' && url.pathname==='/api/state') return reply(snapshots())
      if(network&&req.method==='POST'&&url.pathname==='/api/network'){
        try {await network.refresh();return reply(network.status())}
        catch(e){return reply({error:String(e.message)},400)}
      }
      if(req.method==='POST' && url.pathname==='/api/close') {reply({stopped:true});setImmediate(close);return}
      if(req.method!=='POST'||url.pathname!=='/api/cmd') return reply({error:'Unknown route'},404)
      if(!active) return reply({error:'没有打开的直播间，请先执行 node whale.mjs open'},409)
      if(pending.size>48) return reply({error:'操作过多，请稍后重试'},429)
      try {
        const packets=[]
        let len=0
        for await (const part of req) {
          len+=part.length
          if(len>524288) return reply({error:'动作谱大于 512 KB，请拆成多段'},413)
          packets.push(part)
        }
        const op=command.parse(JSON.parse(Buffer.concat(packets).toString()))
        const id=randomUUID()
        const timer=setTimeout(()=>{pending.delete(id);reply({error:'直播间未在 6 秒内确认'},504)},6000)
        pending.set(id,{reply,timer})
        send(active,{kind:'cmd',id,op})
      } catch(err) {reply({error:explanation(err)},400)}
      return
    }
    servePlayer(req,res,'local')
  })
  return {
    close,
    listen:()=>new Promise((resolve,reject)=>{
      server.once('error',reject)
      server.listen(port,host,()=>{
        fs.mkdirSync(path.dirname(session),{recursive:true})
        fs.writeFileSync(session,JSON.stringify({pid:process.pid,key}),{mode:0o600})
        if(network)network.start().then(()=>resolve(origin),reject)
        else resolve(origin)
      })
    })
  }
}

if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const hub=createHub(Number(process.env.WHALE_PORT||43127),{share:true})
  console.log(await hub.listen())
  process.once('SIGINT',hub.close)
  process.once('SIGTERM',hub.close)
}
