const $=id=>document.getElementById(id)
const input=JSON.parse($('data').textContent)
const ref=input.reference
const blob=URL.createObjectURL(new Blob([$('solver').textContent],{type:'text/javascript'}))
const number=x=>x.toLocaleString('zh-CN')
const mmss=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
let current='intro',worker,checker,verifying=false,activeLoss=1,brush,pair,timer,head,source,context,move,stopTime
const lines=[]
$('reference').textContent=ref.first11Seconds
for(const c of ref.chapters){
  const node=document.createElement('li')
  node.innerHTML='<details><summary><span></span><time></time><output>待校验</output></summary><dl><dt>浮点实算</dt><dd>尚未计算</dd><dt>浮点清单</dt><dd></dd><dt>16 位实算</dt><dd>尚未计算</dd><dt>16 位清单</dt><dd></dd></dl></details>'
  node.querySelector('span').textContent=c.name
  node.querySelector('time').textContent=mmss(36+c.first/ref.rate)
  node.querySelectorAll('dd')[1].textContent=c.sha256
  node.querySelector('dd:last-child').textContent=input.portable.chunks[lines.length].sha256
  $('list').append(node)
  lines.push(node)
}
function report(message){
  $('error').textContent=message
  $('error').hidden=false
  if(verifying)end('本次校验已停止')
}
function draw(id,values,limit,unipolar=false){
  const canvas=$(id),box=canvas.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio)
  if(box.width<1)return
  const w=canvas.width=Math.round(box.width*dpr),h=canvas.height=Math.round(box.height*dpr)
  const g=canvas.getContext('2d')
  g.fillStyle=getComputedStyle(canvas.parentNode).color
  const color=g.fillStyle
  const y=v=>unipolar?h*.93-Math.min(1,v/limit)*h*.83:h*.5-Math.max(-1,Math.min(1,v/limit))*h*.45
  const ranges=Array.from({length:w},(_,x)=>{
    const i=Math.floor(x*values.length/w),j=Math.max(i+1,Math.floor((x+1)*values.length/w))
    let min=0,max=0
    for(let t=i;t<j;t++){min=Math.min(min,values[t]);max=Math.max(max,values[t])}
    return [y(max),y(min)]
  })
  const gradient=g.createLinearGradient(0,0,0,h)
  gradient.addColorStop(0,color+'a5')
  gradient.addColorStop(1,color+'16')
  g.strokeStyle=color
  g.lineJoin='round'
  g.lineWidth=unipolar?1.6*dpr:1
  g.beginPath()
  for(const [i,[hi,lo]] of ranges.entries()){
    if(!unipolar)g.moveTo(i+.5,lo+.55)
    g.lineTo(i+.5,hi-.55)
  }
  g.stroke()
  if(unipolar){
    g.lineTo(w,h);g.lineTo(0,h);g.closePath()
    g.fillStyle=gradient;g.fill()
  }
}
function peak(...arrays){
  let v=.000001
  for(const a of arrays)for(const x of a)v=Math.max(v,Math.abs(x))
  return v
}
function plot(){
  if(current==='intro'&&brush){
    draw('force',brush.force,brush.max,true)
    draw('left',brush.left,brush.limit)
    draw('right',brush.right,brush.limit)
  }
  if(current==='tap'&&pair){
    draw('impact',pair.a.force,pair.max,true)
    draw('wood',pair.a.left,pair.limit)
    draw('glass',pair.b.left,pair.limit)
  }
}
new ResizeObserver(plot).observe(document.querySelector('main'))
function stop(){
  if(source){
    const s=source
    s.onended=null
    const t=context.currentTime
    move.gain.cancelScheduledValues(t)
    move.gain.setTargetAtTime(0,t,.006)
    s.stop(t+.035)
    source=null
    head.style.display='none'
    const active=document.querySelector('.playing')
    if(active){active.classList.remove('playing');active.textContent=active.dataset.name}
  }
}
async function listen(id){
  const b=$(id),playing=b.classList.contains('playing')
  stop()
  if(playing)return
  context??=new AudioContext()
  await context.resume()
  const pairMode=id==='play-pair'
  const samples=id==='play-intro'?[brush]:pairMode?[pair.a,pair.b]:[id==='play-a'?pair.a:pair.b]
  const gap=pairMode?Math.round(.38*ref.rate):0
  const block=samples[0].left.length
  const buffer=context.createBuffer(2,samples.length*block+gap,ref.rate)
  for(const [i,t] of samples.entries()){
    buffer.copyToChannel(t.left,0,i*(block+gap))
    buffer.copyToChannel(t.right,1,i*(block+gap))
  }
  if(source)stop()
  source=context.createBufferSource()
  source.buffer=buffer
  move=context.createGain()
  source.connect(move).connect(context.destination)
  const t=context.currentTime
  stopTime=t+buffer.duration
  move.gain.setValueAtTime(0,t)
  move.gain.linearRampToValueAtTime(.9,t+.015)
  move.gain.setValueAtTime(.9,stopTime-.028)
  move.gain.linearRampToValueAtTime(0,stopTime)
  b.dataset.name=b.textContent
  b.textContent='停止'
  b.classList.add('playing')
  head=$(id==='play-intro'?'brush-head':'tap-head')
  const s=source
  s.onended=()=>{if(s===source)stop()}
  s.start()
  function tick(){
    if(s!==source)return
    const x=(context.currentTime-t)*ref.rate%(block+gap)
    head.style.display=x>block?'none':'block'
    head.style.left=(100*x/block)+'%'
    requestAnimationFrame(tick)
  }
  tick()
}
for(const b of document.querySelectorAll('.listen'))b.onclick=()=>listen(b.id).catch(e=>{stop();report(e.message)})
function enableTap(yes){
  for(const k of ['play-a','play-b','play-pair'])$(k).disabled=!yes
}
function newPair(){
  stop()
  clearTimeout(timer)
  activeLoss=Number($('loss').value)
  $('loss-val').value=activeLoss.toFixed(2)+' 倍'
  enableTap(false)
  $('pair-result').textContent='正在按照新的阻尼计算两次敲击…'
  timer=setTimeout(()=>worker.postMessage({action:'tap',loss:activeLoss}),120)
}
$('loss').oninput=newPair
$('restore').onclick=()=>{$('loss').value=1;newPair()}
function gotClip(d){
  const left=new Float32Array(d.result.length/2),right=left.slice()
  for(let i=0;i<left.length;i++){left[i]=d.result[i*2];right[i]=d.result[i*2+1]}
  brush={...d,left,right,max:peak(d.force),limit:peak(left,right)}
  $('brush-sha').textContent=d.sha
  $('result').textContent=d.ok?'528,000 帧已复算，摘要一致':'实算值与清单不同'
  $('result').dataset.ok=d.ok?'yes':'no'
  $('force-label').textContent='最高 '+brush.max.toFixed(2)+' N'
  $('play-intro').disabled=$('save-brush').disabled=false
  $('play-intro').textContent='试听 11 秒'
  plot()
}
function gotPair(d){
  const {a,b,comparison,repeat}=d
  if(b.loss!==activeLoss)return
  pair={a,b,max:peak(a.force),limit:peak(a.left,b.left)}
  $('pair-result').textContent=number(a.force.length)+' 个受力点中有 '+number(comparison.ticks)+' 个不同。换成玻璃后，'+number(a.left.length)+' 帧里有 '+number(comparison.frames)+' 帧声音改变。'
  $('decay').textContent='主模态的衰减时间约为木质 '+a.decay+' 毫秒、玻璃 '+b.decay+' 毫秒。图中比较左耳输出，试听保留双耳。玻璃组再算一次，有 '+number(repeat.frames)+' 帧不同。'
  enableTap(true)
  $('loss').disabled=$('restore').disabled=false
  plot()
}
$('save-brush').onclick=()=>{
  const h=new ArrayBuffer(44),v=new DataView(h)
  const tag=(i,s)=>Array.from(s).forEach((c,k)=>v.setUint8(i+k,c.charCodeAt(0)))
  const word=(i,x)=>v.setUint16(i,x,true),dword=(i,x)=>v.setUint32(i,x,true)
  const n=brush.result.byteLength
  tag(0,'RIFF');dword(4,n+36);tag(8,'WAVEfmt ');dword(16,16);word(20,3);word(22,2)
  dword(24,ref.rate);dword(28,ref.rate*8);word(32,8);word(34,32);tag(36,'data');dword(40,n)
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([h,brush.result],{type:'audio/wav'}))
  link.download='鲸眠-化妆刷-原始11秒.wav'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
function end(status){
  verifying=false
  checker?.terminate()
  checker=null
  $('full-state').textContent=status
  $('verify').textContent='重新校验'
}
function start(complete=false){
  const w=new Worker(blob)
  if(complete)checker=w
  else worker=w
  w.onmessage=({data:d})=>{
    if(worker!==w&&checker!==w)return
    switch(d.event){
      case 'ready':
        if(complete){w.postMessage({action:'full'});break}
        if(!brush)w.postMessage({action:'clip'})
        if(!pair||pair.b.loss!==activeLoss)w.postMessage({action:'tap',loss:activeLoss})
        $('verify').disabled=false
        if($('full-state').textContent==='准备中')$('full-state').textContent='已核对动作谱和测量表'
        break
      case 'progress':
        if(d.complete){
          $('total').value=d.cursor
          const percent=Math.round(d.cursor/d.total*1000)/10
          $('full-state').textContent='已复算 '+number(d.cursor)+' 帧　'+percent.toFixed(1)+'%'
          lines[d.index].querySelector('output').textContent='计算中'
        }else $('play-intro').textContent='计算 '+Math.round(d.cursor/d.total*100)+'%'
        break
      case 'clip': gotClip(d);break
      case 'experiment': gotPair(d);break
      case 'segment':{
        const li=lines[d.index]
        li.querySelector('dd').textContent=d.sha
        li.querySelectorAll('dd')[2].textContent=d.sha16
        li.querySelector('output').textContent=d.ok&&d.ok16?'两项一致':d.ok16?'仅 16 位一致':d.ok?'仅浮点一致':'两项均不同'
        li.querySelector('output').className=d.ok&&d.ok16?'ok':d.ok16?'quantized':'bad'
        break
      }
      case 'finish':end('完成 '+number(d.cursor)+' 帧。浮点一致 '+d.exact+'/15 章，16 位一致 '+d.match16+'/15 章。');break
      case 'fail':report(d.message);break
    }
  }
  w.onerror=e=>report('本机计算失败。'+e.message)
  w.postMessage({action:'open',...input})
}
$('verify').onclick=()=>{
  if(verifying){
    for(const li of lines)if(li.querySelector('output').textContent==='计算中')li.querySelector('output').textContent='已停止'
    end('已停止，保留已算完的章节')
    return
  }
  for(const li of lines){
    li.querySelector('dd').textContent='尚未计算'
    li.querySelectorAll('dd')[2].textContent='尚未计算'
    li.querySelector('output').textContent='待校验'
    li.querySelector('output').className=''
  }
  $('total').value=0
  $('error').hidden=true
  verifying=true
  $('verify').textContent='停止校验'
  $('full-state').textContent='正在核对输入…'
  start(true)
}
for(const b of document.querySelectorAll('nav button'))b.onclick=()=>{
  stop()
  current=b.dataset.page
  for(const other of document.querySelectorAll('nav button'))other.setAttribute('aria-pressed',String(b===other))
  for(const panel of document.querySelectorAll('.page'))panel.hidden=panel.id!==current
  plot()
}
window.addEventListener('pagehide',()=>stop())
start()
