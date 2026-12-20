const $=id=>document.getElementById(id)
const audio=$('media')
const pad=x=>String(x).padStart(2,'0')
const time=t=>(t>=3600?Math.floor(t/3600)+':':'')+pad(Math.floor(t/60)%60)+':'+pad(Math.floor(t%60))
const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on))
let item,method,prior=false,file,lengthSec=16,frame=0,index=0
function canvas(id){
  const e=$(id),w=e.clientWidth,h=e.clientHeight,r=Math.min(devicePixelRatio,2)
  if(e.width!==Math.round(w*r)||e.height!==Math.round(h*r)){
    e.width=Math.round(w*r);e.height=Math.round(h*r)
  }
  const g=e.getContext('2d')
  g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h)
  return {g,w,h}
}
function plot(){
  const {g,w,h}=canvas('bands')
  const ref=item.references[item.referenceIndex]
  const values=[ref.profile,item.old,method.main?item.current:method.profile]
  const colors=['#f1c58f','#778dae','#8edcfa']
  const dy=h-37
  g.font='11px "Segoe UI",sans-serif';g.textAlign='right'
  for(let i=0;i<=3;i++){
    const y=15+i*dy/3
    g.fillStyle='#a6b8da';g.fillText(i?'−'+12*i:'0',23,y+3)
    g.fillStyle='#879cc337';g.fillRect(33,y,w-34,1)
  }
  const hz=['90 Hz','360 Hz','1.44 kHz','5.76 kHz'],col=(w-34)/4,bw=Math.min(15,col*.2)
  g.textAlign='center'
  for(let k=0;k<4;k++){
    const x=33+col*(k+.5)
    g.fillStyle='#ccd9ef';g.fillText(hz[k],x,h-3)
    for(let j=0;j<3;j++){
      const y=15+Math.min(1,-values[j][k]/36)*dy
      g.fillStyle=colors[j];g.beginPath();g.roundRect(x+(j-1)*(bw+3)-bw/2,y,bw,15+dy-y,[3,3,0,0]);g.fill()
    }
  }
  const desc=values.map((v,i)=>['参考','改版前','当前版'][i]+' '+v.slice(0,4).join(' / ')+' dB').join('。')
  $('bands').setAttribute('aria-label',desc)
  $('bands').title=desc
  $('chart-note').textContent='参考取自 '+time(ref.seconds)+' 附近。'+(method.main?'新旧合成声各取前 12 秒，柱越高代表该频带的能量占比越大。':'当前柱显示所选手法，参考和旧版列对应默认手法。')
  $('caution').textContent=method.main&&item.afterDb>=item.beforeDb?'这个项目的四频带差距没有缩小，建议结合原声试听。':''
}
function waveform(){
  const {g,w,h}=canvas('timeline'),data=traces[file]
  const position=audio.currentTime||0
  const fraction=Math.min(1,position/lengthSec)
  $('seek').value=position
  $('elapsed').textContent=time(position)
  const count=Math.max(8,Math.floor(w/4))
  for(let i=0;i<count;i++){
    const x=i*w/count
    const a=Math.floor(i*data.length/count),b=Math.ceil((i+1)*data.length/count)
    let m=0
    for(let k=a;k<b;k++)m=Math.max(m,data[k]||0)
    const size=2+Math.pow(m/100,1.65)*(h-7)
    g.fillStyle=i/count<fraction?'#b8eaff':prior?'#75839f':'#6f9dc5'
    g.beginPath();g.roundRect(x,(h-size)*.5,Math.min(2.55,w/count*.75),size,1.2);g.fill()
  }
  g.fillStyle='#e0f8ff';g.fillRect(Math.round(fraction*(w-1)),4,1.6,h-8)
}
function draw(){
  cancelAnimationFrame(frame)
  waveform()
  const on=!audio.paused
  $('play').setAttribute('aria-label',on?'暂停':'播放')
  $('symbol').setAttribute('d',on?'M6 5h4v14H6zM14 5h4v14h-4z':'M6.5 4.45a1.35 1.35 0 0 1 2-1.15l12 7.55a1.35 1.35 0 0 1 0 2.3l-12 7.55a1.35 1.35 0 0 1-2-1.15Z')
  if(on)frame=requestAnimationFrame(draw)
}
function play(){
  audio.play().catch(err=>{if(err.name!=='AbortError')$('issue').textContent='请检查同目录下的试听文件。'})
}
function source(keep=false){
  const playing=!audio.paused,offset=keep?audio.currentTime:0
  file=prior?item.priorFile:method.file
  lengthSec=prior?item.compareSeconds:method.duration
  $('issue').textContent=''
  audio.src=file
  audio.currentTime=offset<lengthSec-.15?offset:0
  $('seek').max=lengthSec;$('length').textContent=time(lengthSec)
  pressed($('current'),!prior);pressed($('prior'),prior)
  $('values').textContent=prior?'旧版 · 默认手法':method.label+'  ·  '+method.lufs.toFixed(1).replace('-','−')+' LUFS'
  for(const b of $('tech').children)pressed(b,prior?b.dataset.id===item.takes[0].technique:b.dataset.id===method.technique)
  plot();draw()
  if(playing)play()
}
function choose(i){
  index=(i+items.length)%items.length
  item=items[index];method=item.takes.find(t=>t.main);prior=false
  $('rail').classList.remove('open')
  $('art').src=item.icon
  $('name').textContent=item.name
  $('design').textContent=item.design
  $('order').textContent=pad(index+1)+'  /  '+items.length+'　 '+item.group
  $('tech').replaceChildren()
  for(const t of item.takes){
    const b=document.createElement('button')
    b.textContent=t.label;b.dataset.id=t.technique
    b.onclick=()=>{method=t;prior=false;source()}
    $('tech').append(b)
  }
  $('sources').replaceChildren()
  for(const r of item.references){
    const article=document.createElement('article')
    const a=document.createElement('a')
    a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';a.onclick=()=>audio.pause()
    const marker=document.createElement('time')
    marker.textContent=time(r.seconds)
    a.append(marker,r.name+' ↗')
    const p=document.createElement('p'),badge=document.createElement('small')
    badge.textContent=r.type
    p.append(badge,r.observation)
    article.append(a,p)
    $('sources').append(article)
  }
  for(const b of $('choices').children){
    const selected=Number(b.dataset.index)===index
    b.setAttribute('aria-current',String(selected))
    if(selected&&b.offsetParent)b.scrollIntoView({block:'nearest'})
  }
  try{history.replaceState(null,'','#'+item.id)}catch{}
  if(matchMedia('(max-width:750px)').matches)window.scrollTo({top:0})
  document.querySelector('main').scrollTop=0
  source()
}
function filter(){
  const needle=$('find').value.toLowerCase().trim()
  $('choices').replaceChildren()
  let filtered=0
  items.forEach((a,i)=>{
    if(needle&&!a.search.includes(needle))return
    const b=document.createElement('button'),num=document.createElement('small'),img=document.createElement('img'),label=document.createElement('span'),qty=document.createElement('em')
    num.textContent=pad(i+1);img.src=a.icon;img.alt='';label.textContent=a.name
    qty.textContent=a.takes.length>1?a.takes.length+' 种':''
    qty.style.whiteSpace='nowrap'
    b.dataset.index=i
    b.setAttribute('aria-current',String(i===index))
    b.append(num,img,label,qty);b.onclick=()=>choose(i)
    $('choices').append(b)
    filtered++
  })
  $('total').textContent=filtered+' 项'
  if(!filtered)$('choices').textContent='没有匹配的道具'
}
$('find').oninput=filter
$('find').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('choices').querySelector('button')?.click()}
$('play').onclick=()=>audio.paused?play():audio.pause()
$('prev').onclick=()=>choose(index-1)
$('next').onclick=()=>choose(index+1)
$('seek').oninput=()=>{audio.currentTime=+$('seek').value;draw()}
$('volume').oninput=()=>{audio.volume=+$('volume').value/100;$('level').textContent=$('volume').value+'%'}
$('current').onclick=()=>{if(prior){prior=false;source(true)}}
$('prior').onclick=()=>{if(!prior){prior=true;source(true)}}
$('browse').onclick=()=>{$('rail').classList.add('open');$('choices').querySelector('[aria-current=true]')?.scrollIntoView({block:'center'})}
$('done').onclick=()=>$('rail').classList.remove('open')
$('room').onclick=()=>audio.pause()
window.addEventListener('keydown',e=>{
  if(e.key==='Escape')$('rail').classList.remove('open')
  if(e.metaKey||e.ctrlKey||e.altKey||e.target.tagName==='INPUT'||e.repeat)return
  if(e.key===' '&&e.target.tagName!=='BUTTON'){$('play').click();e.preventDefault()}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft')choose(index+(e.key==='ArrowRight'?1:-1))
})
audio.volume=.5
audio.onplay=audio.onpause=audio.onended=audio.onseeked=draw
audio.onerror=()=>$('issue').textContent='找不到音频，请将试听室和音频文件放在同一目录。'
filter()
choose(Math.max(0,items.findIndex(x=>x.id===location.hash.slice(1))))
window.addEventListener('resize',()=>{plot();draw()})
