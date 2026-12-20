// Offline video analysis. Take the last 4096 samples from the exact stereo
// buffer passed through Studio.render. The video UI never plays a sound.
import {catalog,motions} from '../src/engine/catalog.ts'
const N=4096
const clamp=x=>Math.min(1,Math.max(0,x))
const window=Float64Array.from({length:N},(_,i)=>.42-.5*Math.cos(i*2*Math.PI/N)+.08*Math.cos(i*4*Math.PI/N))
function analyse(x){
  const re=new Float64Array(N),im=new Float64Array(N)
  let e=0
  for(let i=0,j=0;i<N;i++){
    re[j]=x[i]*window[i]
    e+=x[i]**2
    let b=N>>1
    while(b&&(j&b)){j^=b;b>>=1}
    j|=b
  }
  for(let n=2;n<=N;n*=2){
    for(let k=0;k<n/2;k++){
      const c=Math.cos(-k*2*Math.PI/n),s=Math.sin(-k*2*Math.PI/n)
      for(let a=k;a<N;a+=n){
        const b=a+n/2
        const u=re[b]*c-im[b]*s,v=im[b]*c+re[b]*s
        re[b]=re[a]-u;im[b]=im[a]-v
        re[a]+=u;im[a]+=v
      }
    }
  }
  const wave=[]
  for(let i=0;i<N;i+=32){
    let lo=0,hi=0
    for(let j=i;j<i+32;j++){lo=Math.min(lo,x[j]);hi=Math.max(hi,x[j])}
    wave.push([Math.max(-1,lo*8.5),Math.min(1,hi*8.5)])
  }
  const bins=[]
  const bin=k=>Math.floor(50*256**(k/68)*N/48000)
  for(let k=0;k<68;k++){
    const a=bin(k),b=Math.max(a+1,bin(k+1))
    let p=0
    for(let i=a;i<b;i++)p=Math.max(p,re[i]**2+im[i]**2)
    bins.push(clamp((10*Math.log10(p/N/N)+96)/56))
  }
  const rms=10*Math.log10(e/N)
  return {rms:rms< -108?'−∞':rms.toFixed(1).replace('-','−'),wave,bins}
}

export function monitor(seconds,title){
  const data=[new Float32Array(N),new Float32Array(N)]
  return function sample(l,r,f){
    for(const [i,y] of [l,r].entries()){
      data[i].copyWithin(0,y.length)
      data[i].set(y,N-y.length)
    }
    let values=[]
    const active=f.tail?[f.tail]:f.hands.filter((_,i)=>f.visible[i])
    for(const p of active){
      const m=catalog[p.tool],name=m.name
      if(m.player==='mouth'&&f.lips){
        values.push('间距 '+f.lips.gap.toFixed(1)+' mm')
      }else if(p.paired&&m.id==='candy'){
        values.push('撒入 '+Math.round(p.flow*100)+'%')
        values.push('溶解 '+Math.round((p.candy?.wet??0)*100)+'%')
        break
      }else if(p.paired&&m.id!=='soup'){
        values.push(motions[p.technique]+'  '+Math.round(Math.abs(p.slide))+' mm/s')
        break
      }else if(p.air){
        if(m.id==='sakura'||m.id==='stream')values.push(Math.round(p.turn*180/Math.PI)+'°')
        else values.push(Math.round(p.speed)+' mm/s')
      }else if(p.zone==='canal')values.push((p.insertion*10).toFixed(1)+' mm')
      else if(name)values.push(p.force.toFixed(2)+' N')
    }
    return {seconds,title,time:f.time,label:f.score?.label??'',values,ears:data.map(analyse)}
  }
}

// Instantiated in the render page and returned as a draw callback.
export function installMeter(fps=30){
  const roll=document.createElement('canvas')
  roll.width=fps*6;roll.height=68
  const p=roll.getContext('2d')
  const stream=p.createImageData(1,68)
  const sign=document.querySelector('.brand img')
  const stamp=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0')
  globalThis.paintMeter=(ctx,stats)=>{
    const {title,time,seconds,label,values,ears}=stats
    const g=ctx
    g.save()
    const scale=g.canvas.width/1440
    g.scale(scale,scale)
    const cyan='#99deff',violet='#ebbcff',white='#f5f7ff'
    const print=(s,x,y,n=15,col=white,w=500,align='left')=>{
      g.textAlign=align;g.fillStyle=col;g.font=w+' '+n+'px "Nunito Variable","Microsoft YaHei UI",sans-serif'
      g.fillText(s,x,y)
    }
    const bottom=g.createLinearGradient(0,655,0,810)
    bottom.addColorStop(0,'#080f2900');bottom.addColorStop(1,'#080e2bf5')
    g.fillStyle=bottom;g.fillRect(0,655,1440,155)
    g.drawImage(sign,37,28,52,38)
    print('鲸眠',98,57,26,white,800)
    print('A S M R',161,56,15,cyan,800)
    print(title,45,728,15,cyan,650)
    print(label,44,762,26,white,680)
    print(stamp(time)+'   /   '+stamp(seconds),1395,762,15,'#dae4ff',670,'right')
    g.fillStyle='#eaf6ff33';g.fillRect(45,783,1350,2)
    g.fillStyle=cyan;g.fillRect(45,783,1350*time/seconds,2)
    g.translate(1133,35)
    g.beginPath();g.roundRect(0,0,265,217,21)
    g.fillStyle='#101731e0';g.fill()
    g.strokeStyle='#dce5ff42';g.lineWidth=1;g.stroke()
    print('声学观察',18,29,15,white,700)
    print('RMS · dBFS',246,28,11,'#aebcde',560,'right')
    ears.forEach((ear,index)=>{
      const x=18+122*index,c=index?violet:cyan
      print(index?'R  右耳':'L  左耳',x,56,12,c,600)
      print(ear.rms,x+105,56,14,c,720,'right')
      g.strokeStyle=c;g.lineWidth=.92
      g.beginPath()
      for(let k=0;k<128;k++){
        const col=x+105*k/128
        g.moveTo(col,75-14*ear.wave[k][1]-.45)
        g.lineTo(col,75-14*ear.wave[k][0]+.45)
      }
      g.stroke()
    })
    p.drawImage(roll,-1,0)
    for(let i=0;i<68;i++){
      const l=ears[0].bins[i],r=ears[1].bins[i],j=(67-i)*4
      stream.data[j]=15+90*l+220*r
      stream.data[j+1]=24+213*l+108*r
      stream.data[j+2]=52+241*(l+r)
      stream.data[j+3]=255
    }
    p.putImageData(stream,roll.width-1,0)
    g.drawImage(roll,18,96,229,65)
    print('12.8k',21,106,10,'#ced8ed',650)
    print('50 Hz',21,158,10,'#ced8ed',650)
    print('−6 秒',18,174,11,'#abbddf')
    print('现在',247,174,11,'#abbddf',500,'right')
    values.forEach((v,i)=>print(v,i?246:18,201,13,i?violet:cyan,630,i?'right':'left'))
    g.restore()
  }
}
