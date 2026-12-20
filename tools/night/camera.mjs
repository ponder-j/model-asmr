// Runs in the isolated rendering tab. The 1920 x 1080 layout is a design
// coordinate system. The underlying WebGL scene renders at delivery size.
export async function installCamera({width,height,fps,title,quality}){
  const stage=window.stage
  if(width*9!==height*16)throw Error('The production camera is 16:9')
  stage.renderer.setAnimationLoop(null)
  stage.clock=stage.move=stage.previous=stage.aimX=stage.aimY=stage.pan=stage.orbitX=stage.orbitY=0
  stage.reduced=stage.pausedMotion=false
  stage.renderer.setPixelRatio(1)
  stage.renderer.setSize(width,height,false)
  const c=document.createElement('canvas')
  c.width=width;c.height=height
  const g=c.getContext('2d',{alpha:false})
  const scale=width/1920
  g.setTransform(scale,0,0,scale,0,0)
  const serif='"Noto Serif SC","STSong",SimSun,serif',sans='"Nunito Variable","Microsoft YaHei UI",sans-serif'
  const logo=document.querySelector('.brand img')
  await Promise.all([logo.decode(),document.fonts.load('600 50px '+serif,'今夜有鲸'),document.fonts.load('650 28px '+sans,'ASMR')])
  const clamp=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>clamp(x)**2*(3-2*clamp(x))
  const ramp=(time,end,up,down=up)=>smooth(time/up)*smooth((end-time)/down)
  const two=x=>String(x).padStart(2,'0')
  const ice='#c0eeff',lavender='#edc8ff',warm='#f9d9a1',milk='#f8f9ff'
  const ink=(s,x,y,size,spacing=0,color=milk,bold=520,family=sans,align='left')=>{
    g.fillStyle=color;g.font=bold+' '+size+'px '+family;g.letterSpacing=spacing+'px'
    g.textAlign=align;g.fillText(s,x,y)
  }
  const line=(x,y,w,color,h=1)=>{
    g.fillStyle=color;g.fillRect(x,y,w,h)
  }
  const star=(x,y,r)=>{
    g.beginPath()
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,radius=i%2?r*.25:r
      g.lineTo(x+radius*Math.cos(a)*.82,y+radius*Math.sin(a))
    }
    g.closePath();g.fillStyle=warm;g.fill()
  }
  const wash=g.createLinearGradient(0,0,0,1080)
  wash.addColorStop(0,'#080d2326');wash.addColorStop(.27,'#090d2300')
  wash.addColorStop(.72,'#080d2300');wash.addColorStop(.98,'#03072042');wash.addColorStop(1,'#03072069')
  const lower=g.createRadialGradient(70,975,10,70,975,620)
  lower.addColorStop(0,'#04091edf');lower.addColorStop(.49,'#060c246a');lower.addColorStop(1,'#060c2400')
  const high=g.createRadialGradient(128,0,4,128,0,400)
  high.addColorStop(0,'#060c2acf');high.addColorStop(.55,'#0b112a73');high.addColorStop(1,'#0b112a00')
  const frame=(x,y,r)=>{
    g.shadowColor='#05081f';g.shadowBlur=r*scale;g.shadowOffsetX=x*scale;g.shadowOffsetY=y*scale
  }
  function logoLine(chapter,opacity,caption){
    g.save()
    g.globalAlpha=opacity
    g.fillStyle=high;g.fillRect(0,0,570,430)
    g.drawImage(logo,76,52,61,42)
    frame(0,2,5)
    ink('鲸眠',149,85,30,3,milk,650,serif)
    ink('ASMR',227,85,18,3.1,ice,800)
    if(caption>0){
      g.globalAlpha*=caption
      line(316,64,1.6,'#eaf0ff7a',22)
      ink(two(chapter.number)+'   '+chapter.name,339,83,19,1.6,'#d6e1f6',520)
    }
    g.restore()
  }
  function chapterCaption(chapter,t,duration){
    const last=chapter.number===15
    const alpha=ramp(t,8.4,.96,1.55)
    if(alpha>0){
      g.save();g.globalAlpha=alpha
      g.fillStyle=lower;g.fillRect(0,315,720,765)
      const lift=11*(1-smooth(t/1.38))
      g.translate(0,lift)
      frame(0,2,7)
      ink(two(chapter.number)+'  /  15',86,844,21,2.3,ice,660)
      line(202,835,44,'#cfecff9c',1.6);star(258,835,7)
      ink(chapter.name,83,917,52,5,milk,620,serif)
      ink(chapter.action,88,970,24,2.2,'#d0ddf1',480)
      g.restore()
    }
    logoLine(chapter,.72,smooth((t-8.25)/1.2)*(last?smooth((duration-9-t)/1.6):1))
    if(last&&duration-t<11){
      g.save();g.globalAlpha=ramp(t-duration+11,11,2.2,2.2)
      g.fillStyle=lower;g.fillRect(0,315,720,765)
      ink('晚安',86,932,57,12,milk,550,serif);star(241,896,9)
      g.restore()
    }
  }
  const graphs=[new Float32Array(86),new Float32Array(86)]
  let point=0
  function ambient(levels){
    for(let j=0;j<2;j++)graphs[j][point]=clamp((20*Math.log10(levels[j]+1e-7)+68)/47)
    point=(point+1)%graphs[0].length
  }
  function wave(x,y,j){
    const color=j?lavender:ice
    ink(j?'R':'L',x,y+6,16,.8,color,750)
    g.strokeStyle=color;g.lineWidth=1.8;g.beginPath()
    for(let i=0;i<graphs[j].length;i++){
      const x0=x+26+i*2.94,bar=.84+10.7*graphs[j][(point+i)%graphs[j].length]**2
      g.moveTo(x0,y-bar);g.lineTo(x0,y+bar)
    }
    g.stroke()
  }
  function previewCaption(cut,t){
    logoLine({},.95,false)
    g.save();g.fillStyle=lower;g.fillRect(0,315,720,765)
    frame(0,2,7)
    ink('PREVIEW',86,828,19,4.7,ice,780)
    line(247,820,48,'#d7eaffaf',1.5);star(307,820,6)
    ink(title,82,909,63,9,milk,650,serif)
    ink(two(cut.number),87,964,22,2.4,warm,700)
    line(136,943,1.3,'#c7d4ebac',24)
    ink(cut.name,157,964,25,2.4,milk,540)
    for(let j=0;j<9;j++){
      const x=87+j*41
      line(x,995,33,'#e3e6ff4f',2.4)
      if(j<cut.number)line(x,995,j===cut.number-1?33*clamp(t/4):33,ice,2.4)
    }
    g.globalAlpha=.86
    ink('物理建模  ·  双耳声场',1832,917,20,2,ice,500,sans,'right')
    wave(1555,952,0);wave(1555,983,1)
    g.restore()
  }
  function darkness(amount){
    if(amount<=0)return
    g.save();g.globalAlpha=clamp(amount);g.fillStyle='#06091e';g.fillRect(0,0,1920,1080);g.restore()
  }
  function clean(){
    g.drawImage(stage.canvas,0,0,1920,1080)
    g.fillStyle=wash;g.fillRect(0,0,1920,1080)
  }
  const jpeg=()=>window.streaming?
    new Promise((resolve,reject)=>c.toBlob(blob=>blob?resolve(blob):reject(Error('Frame was blank')),'image/jpeg',quality)):
    c.toDataURL('image/jpeg',quality).slice(23)
  window.captureShow=async (pose,meta,local,cut,proof=false)=>{
    const t=local/fps,duration=meta.end-meta.start
    const cursor=(pose.trace.frames/48000)
    await stage.actress.motion.prepare(pose.lips,pose.turn)
    stage.frame=pose
    if(local===0||proof){
      stage.clock=stage.move=cursor-1/fps
      stage.previous=(cursor-1/fps)*1000
      stage.actress.nextBlink=cursor+3.5+meta.number%4*.43
      stage.actress.turning=0
      stage.actress.turned=pose.tail?1:0
    }
    // A slow optical move using the perspective camera. Preserve the full
    // field during broad tail arcs and keep the crown inside the top edge.
    const peak=meta.focus==='mouth'?.02:meta.focus==='tail'||meta.focus==='duet'?.041:.054
    const u=t/duration
    stage.camera.zoom=1.004+peak*(.35+.65*(.5-.5*Math.cos(2*Math.PI*u)))*(.84+.16*Math.sin(t*.183+.7))
    stage.camera.setViewOffset(width,height,0,(stage.camera.zoom-1)*height*.32,width,height)
    if(stage.canvas.width!==width||stage.canvas.height!==height||stage.renderer.getContext().isContextLost())throw Error('The stage buffer changed')
    stage.draw(cursor*1000)
    ambient(pose.levels)
    clean()
    chapterCaption(meta,t,duration)
    const border=.25*(1-ramp(t,duration,.38,.31))
    darkness(meta.number===15?Math.max(1-smooth((duration-t)/5.8),border):border)
    const main=window.onlyPreview?null:jpeg()
    let preview
    if(cut){
      clean()
      previewCaption(cut,cut.time)
      const opacity=1-ramp(cut.time,4,.135,.165)
      darkness(opacity*(cut.number===9&&cut.time>2?.72:.37))
      preview=jpeg()
    }
    return {main,preview}
  }
  return {actual:[stage.canvas.width,stage.canvas.height],fonts:document.fonts.status}
}
