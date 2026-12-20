import fs from 'node:fs'
import path from 'node:path'
import {root} from './bounce.mjs'

const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml','.bin':'application/octet-stream','.png':'image/png','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8'}
const directory=path.resolve(root,'dist')

export function responseHeaders(res) {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
}

// Only public build artefacts are exposed. Player-only pages never connect
// to the control socket, so a visitor cannot displace the local performer.
export function servePlayer(req,res,mode='guest'){
  function fail(status){res.writeHead(status);res.end()}
  if(req.method!=='GET'&&req.method!=='HEAD')return fail(405)
  const route=req.url.split('?',1)[0]
  const file=route==='/'?'index.html':route.slice(1)
  if(!route.startsWith('/')||!/^(?:assets\/)?[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(file))return fail(404)
  const type=types[path.extname(file)]
  const target=path.join(directory,file)
  if(!type||!fs.statSync(target,{throwIfNoEntry:false})?.isFile())return fail(404)
  res.setHeader('Content-Type',type)
  if(req.method==='HEAD')return res.end()
  if(file==='index.html'){
    const marker=mode==='local'?'<meta name="whale-live" content="/stage">':'<meta name="whale-network" content="player">'
    try {res.end(fs.readFileSync(target,'utf8').replace('<head>','<head>'+marker))}
    catch {fail(503)}
  }else fs.createReadStream(target).on('error',()=>res.destroy()).pipe(res)
}
