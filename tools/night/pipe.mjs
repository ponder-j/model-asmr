import {randomUUID} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {once} from 'node:events'

// One-use local binary pipe. Return acknowledgement after the encoder has
// consumed the data. Never expose images to the LAN or traverse base64.
export async function pipe(cam){
  const token=randomUUID()
  const ws=new WebSocketServer({host:'127.0.0.1',port:0,path:'/'+token,maxPayload:10*1024*1024,
    perMessageDeflate:false,verifyClient:({origin})=>origin===cam.origin})
  await once(ws,'listening')
  const joined=once(ws,'connection')
  let socket
  try{
    await cam.page.evaluate(async url=>{
      const peer=new WebSocket(url)
      const pending=[]
      await new Promise((ok,bad)=>{peer.onopen=ok;peer.onerror=()=>bad(Error('Cannot start local encoder'))})
      peer.onmessage=()=>pending.shift()?.ok()
      peer.onclose=()=>{for(const entry of pending)entry.bad(Error('Encoder closed early'))}
      async function send(image,lane,fade=false){
        const jpg=await image
        // The fully faded solid navy frame is much smaller than the set.
        // Require a valid JPEG throughout. Apply the scene detail floor
        // only outside the authored fade, then audit decoded brightness.
        if(!jpg||jpg.type!=='image/jpeg'||jpg.size<(fade?4096:45000))throw Error('Frame was blank')
        await new Promise((ok,bad)=>{
          if(peer.readyState!==1)return bad(Error('No encoder'))
          pending.push({ok,bad})
          peer.send(new Blob([new Uint8Array([lane]),jpg]))
        })
      }
      window.streaming=true
      window.emitBatch=async({frames,meta,begin,start,output,teaser,onlyPreview,reset})=>{
        window.onlyPreview=onlyPreview
        const active=[]
        let order=Promise.resolve()
        for(let j=0;j<frames.length;j++){
          const i=begin+j,k=i-start
          const cut=teaser&&k>=0&&k<240?{...teaser,time:k/60}:null
          const {main,preview}=await window.captureShow(frames[j],meta,i,cut,!j&&reset)
          // Snapshot the next few frames while the previous JPEGs encode.
          // Keep the exact display order, including the two edit streams.
          const fade=meta.number===15&&i/60>=meta.end-meta.start-5.8
          if(output)order=order.then(()=>send(main,0,fade))
          if(cut)order=order.then(()=>send(preview,1))
          active.push(order)
          if(active.length>=5)await active.shift()
        }
        await order
      }
    },'ws://127.0.0.1:'+ws.address().port+'/'+token)
    ;[socket]=await joined
    let emit,bytes=0,fail
    socket.on('error',e=>{fail=e})
    socket.on('message',async(data,binary)=>{
      try{
        if(!binary||data[1]!==255||data[2]!==216||data[0]>1||!emit?.[data[0]])throw Error('Bad video packet')
        bytes+=data.length-1
        await emit[data[0]].put(data.subarray(1))
        socket.send('ok')
      }catch(e){fail=e;socket.terminate()}
    })
    return {
      async batch(frames,meta,begin,start,main,extra,teaser,reset){
        bytes=0;emit=[main,extra]
        try{
          await cam.page.evaluate(job=>window.emitBatch(job),{frames:frames.map(v=>JSON.parse(v)),meta,begin,start,
            output:!!main,teaser:extra?teaser:null,onlyPreview:!main,reset})
        }catch(e){throw fail??e}
        if(fail)throw fail
        return bytes
      },
      close(){socket.terminate();ws.close()}
    }
  }catch(e){socket?.terminate();ws.close();throw e}
}
