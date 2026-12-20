export async function signalCamera({library,series,tests,shots,proof}) {
  const screen=document.createElement('canvas')
  screen.width=1920;screen.height=1080
  const g=screen.getContext('2d',{alpha:false})
  const serif='"Noto Serif SC","Songti SC",SimSun,serif'
  const sans='"Microsoft YaHei UI","Microsoft YaHei",sans-serif'
  const mono='"Segoe UI","Microsoft YaHei UI",sans-serif'
  const ice='#a7dfff',green='#91e0d1',violet='#e5b9ff',honey='#f2cd94'
  const muted='#abbcda',milk='#f3f6ff',sky='#8094b9'
  const set=['#9be3d4','#f7d19b','#acdcff']
  const dark='#223452'
  const pad=i=>String(i).padStart(2,'0')
  const mmss=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60))
  const clamp=x=>Math.max(0,Math.min(1,x))
  function text(str,x,y,size,color=milk,weight=500,font=sans,space=0,align='left'){
    g.fillStyle=color;g.font=weight+' '+size+'px '+font;g.letterSpacing=space+'px';g.textAlign=align
    g.fillText(str,x,y)
  }
  function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
  function star(x,y,r,color=honey){
    g.fillStyle=color;g.beginPath()
    for(let i=0;i<8;i++){const a=i*Math.PI*.25,d=i%2?.24*r:r;g.lineTo(x+.79*d*Math.cos(a),y+d*Math.sin(a))}
    g.closePath();g.fill()
  }
  function grid(x,y,w,h){
    for(let i=0;i<=4;i++)rect(x+w*i/4,y,1,h,'#94bdfd28')
    for(let i=1;i<=2;i++)rect(x,y+i*h/2,w,1,'#94bdfd28')
  }
  function trace(x,y,w,h,color,series,head=1){
    grid(x,y,w,h)
    const grad=g.createLinearGradient(0,y,0,y+h)
    grad.addColorStop(0,color+'72');grad.addColorStop(1,color+'09')
    g.beginPath();g.moveTo(x,y+h)
    for(let i=0;i<series.length;i++){
      const dx=w*i/(series.length-1)
      if(dx>w*head)break
      g.lineTo(x+dx,y+h-2-clamp(series[i])*(h-5))
    }
    g.strokeStyle=color;g.lineWidth=2.7;g.stroke()
    g.lineTo(x+w*head,y+h);g.fillStyle=grad;g.fill()
  }
  const backdrop=g.createRadialGradient(272,-240,17,48,-78,1922)
  backdrop.addColorStop(0,'#1c3255');backdrop.addColorStop(.61,'#101b36');backdrop.addColorStop(1,'#0a1026')
  function base(index,t){
    rect(0,0,1920,1080,backdrop)
    star(77,75,17)
    text('声源观察',111,92,43,milk,650,serif,5)
    rect(357,53,1.3,45,'#bde0ff63')
    text('今夜有鲸',390,87,28,ice,580,serif,6)
    text(index===6?'同轨实验':'演奏回放',1847,87,25,muted,530,sans,3,'right')
    text(pad(index+1)+'  /  07',1660,87,22,honey,640,mono,2,'right')
    rect(64,140,1792,1,dark)
    rect(64,1024,1792,2,'#bed9ff26')
    const elapsed=index*8+t
    rect(64,1024,1792*elapsed/60,2,'#aedcff9c')
    star(64+1792*elapsed/60,1025,6,ice)
  }
  function tick(sec){
    base(sec,0)
    const shot=shots[sec]
    if(shot)text(shot.name,1412,272,38)
  }
  tick(0)
  window.signalFrame=(n,t)=>{
    base(n,t)
    if(n<6){
      const shot=shots[n],index=80+Math.floor(t*20+.00001)
      const points=series[n],h=shot.voice
      const sample=points[index]
      const row=sample[6+h]
      const desc=library[row[0]]
      const x=1398,w=453
      rect(63,171,1282,722,'#829ec462')
      rect(64,172,1280,720,'#0b0f21')
      text(shot.name,x,222,40,milk,600,serif,3)
      text(shot.pick,x,275,25,ice,520,sans,1)
      const ago=k=>points[index+k-80]
      const values=Array.from({length:81},(_,k)=>ago(k))
      for(let i=0;i<3;i++){
        const y=346+i*138
        text(desc.labels[i],x,y,23,muted)
        text(row[i+4],x+w,y,26,set[i],620,mono,0,'right')
        const seq=values.map(s=>s&&s[6+h]?.[0]===row[0]?s[6+h][i+1]/255:0)
        trace(x,y+20,w,76,set[i],seq)
      }
      text('−4 秒',x,751,19,sky)
      text('现在',x+w,751,19,sky,500,sans,0,'right')
      for(let j=0;j<2;j++){
        const hue=j? violet:ice,y=801+j*59
        text(j?'R':'L',x,y+22,22,hue,700,mono)
        trace(x+42,y-5,w-155,41,hue,values.map(p=>p?(p[j+1]+78)/68:0))
        text(sample[j+1]<=-110?'−∞':sample[j+1].toFixed(1),x+w,y+22,22,hue,550,mono,0,'right')
      }
      text(shot.note,69,977,31,milk,450,sans,.72)
      text('双耳母带   /   RMS · dBFS',x+w,977,20,muted,500,mono,1,'right')
      text('摘自 '+mmss(shot.mark),1334,977,23,ice,530,mono,1,'right')
    }else{
      const step=Math.min(2,t/4|0),phase=t-step*4
      const time=clamp((phase-.65)/2)
      const colors=[ice,violet,green]
      const x=74,w=1127
      text('只换共振，敲击动作保持不变',x,221,42,milk,610,serif,2.8)
      text('探头受力',x,307,25,muted)
      text('两次轻叩   /   2 秒',x+w,307,21,muted,520,sans,1,'right')
      trace(x,330,w,83,honey,tests[0].force)
      for(let i=0;i<3;i++){
        const y=467+i*155,q=tests[i],color=colors[i]
        const name=String.fromCharCode(65+i)
        text(name+'   '+q.label,x,y,26,i<=step?color:sky,610)
        text(q.freq+' Hz    /    '+q.decay+' ms',x+w,y,23,i<=step?color:sky,550,mono,0,'right')
        trace(x,y+22,w,87,color,q.level,i<step?1:i===step?time:0)
      }
      if(time>0&&time<1)rect(x+w*time,325,2,467+step*155+109-325,'#e3f6ffac')
      rect(1261,186,1,711,dark)
      const q=tests[step],side=1319
      text('正在试听  /  '+String.fromCharCode(65+step),side,263,25,colors[step],540,sans,2)
      text(q.label,side,347,43,milk,650,serif,3)
      text('主模态',side,432,22,muted)
      text(q.freq+' Hz',side,507,55,colors[step],630,mono)
      text('标称衰减 60 dB 所需时间',side,598,22,muted)
      text(q.decay+' ms',side,668,55,colors[step],630,mono)
      text('3,000 个力学采样点逐个相同',side,783,24,ice,490)
      text(proof.frames?'重算 B 组结果有差异':'B 组重算，96,000 帧全部一致',side,843,23,muted,460)
      text(['木质响应。注意两次轻叩之后短促的余音。','换成玻璃响应。同样的碰撞，较高频率会留得久一些。','保持玻璃响应，增大阻尼。余音更快消失。'][step],75,982,28,milk,500,sans,.4)
    }
    return screen.toDataURL('image/jpeg',.962).slice(23)
  }
}
