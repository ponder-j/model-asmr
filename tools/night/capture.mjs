import fs from 'node:fs'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {title} from './show.mjs'
import {installCamera} from './camera.mjs'

export const width=Number(process.env.WORLD_WIDTH||2560),height=width*9/16
export const fps=60
const port=Number(process.env.WHALE_CAMERA_PORT||43183)
export async function openCamera(){
  const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null,open:false},logLevel:'error'})
  await server.listen()
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio','--disable-background-timer-throttling']})
  const errors=[]
  const close=async()=>{await browser.close();await server.close()}
  try{
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'no-preference'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,650))})
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForFunction(()=>!!window.stage)
    const info=await page.evaluate(installCamera,{width,height,fps,title,quality:.988})
    if(info.actual.join('x')!==width+'x'+height)throw Error('Rendering resolution '+info.actual)
    return {
      shot:async(frame,meta,at,cut,reset=false)=>{
        const source=typeof frame==='string'?JSON.parse(frame):frame
        const r=await page.evaluate(q=>window.captureShow(...q),[source,meta,at,cut,reset])
        if(errors.length)throw Error(errors.join(' | '))
        if(!r.main||r.main.length<(meta.number===15&&at/fps>=meta.end-meta.start-5.8?5400:50000))throw Error('Empty frame at '+at)
        return r
      },
      page,close,origin:'http://127.0.0.1:'+port
    }
  }catch(e){await close();throw e}
}

export function loadChapter(dest,chapter){
  const list=fs.readFileSync(dest+'/'+chapter.number+'.jsonl','utf8').trim().split('\n')
  if(list.length!==Math.round((chapter.end-chapter.start)*fps))throw Error('Incomplete capture '+chapter.name)
  return list
}
export function writeJpeg(file,img){fs.writeFileSync(file,Buffer.from(img,'base64'))}
