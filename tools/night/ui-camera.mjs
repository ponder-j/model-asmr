// Used inside an isolated browser. The foreground is the actual studio DOM.
// No playback, microphone, media stream or host connection is needed.
export async function installStudioCamera({width,height,fps}){
  const {stage,controls,player,scope}=window
  const el=id=>document.getElementById(id)
  const pad=n=>String(n).padStart(2,'0')
  const clamp=x=>Math.max(0,Math.min(1,x))
  const smooth=x=>clamp(x)**2*(3-2*clamp(x))
  const ramp=(t,d,a,b=a)=>smooth(t/a)*smooth((d-t)/b)
  const style=document.createElement('style')
  // Use the side margin as an exhibition rail for the native dialogs.
  // Keep both the controls and the physical measurement visible throughout.
  style.textContent=[
    '*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important;outline:none!important}',
    '#studio.sheet-open #scope:not(.tracking){display:block}',
    '#studio #cue{top:10.3vh;width:336px;max-width:336px;height:76px;padding:14px 15px;letter-spacing:.35px}',
    '#studio #cue-title{font-size:16px;letter-spacing:.55px}',
    '#studio #cue-label{font-size:13px;letter-spacing:.3px}',
    '#studio #cue div{flex-grow:1;gap:4px}',
    '#studio #cue button{padding:1px}',
    '#studio #scope:not(.tracking){width:306px}',
    '#studio #scope{background:linear-gradient(135deg,#182449da,#0c112de6)}',
    '#studio .sheet,#studio #library-panel{left:var(--side);right:auto;top:calc(10.3vh + 91px);max-height:calc(100vh - 270px);width:336px;transform-origin:top left;transform:none}',
    '#studio #library-panel{width:450px;max-height:760px;zoom:.75;left:calc(var(--side) / .75);top:calc((10.3vh + 91px) / .75)}',
    '#studio #programs-panel,#studio #settings-panel{zoom:.94;left:calc(var(--side) / .94);top:calc((10.3vh + 91px) / .94);max-height:648px;width:357px}',
    '#studio #scope.tracking{width:311px;right:25px}',
    '#studio #wish-panel{bottom:auto}',
    '#studio #grid{grid-template-columns:repeat(6,1fr);gap:4px;max-height:none}',
    '#studio #grid button{height:64px;font-size:13px;gap:2px;letter-spacing:0}',
    '#studio #grid img{width:38px;height:38px}',
    '#studio #program-list .option{padding:5px 7px}',
    '#studio #settings-panel .option{padding:8px 7px}',
    '#studio #settings-panel .adjust{margin-top:10px}',
    '#studio #programs-panel .sheet-top,#studio #settings-panel .sheet-top{margin-bottom:14px}',
    '#studio .deck{gap:13px}',
    '#studio .tool{height:82px}',
    '#studio footer{bottom:22px}',
    '#studio .bar{height:71px}',
    '#studio #record{font-variant-numeric:tabular-nums}',
    '#studio .aux{font-size:14px;bottom:15px}',
    '#studio #clock{font-variant-numeric:tabular-nums}'
  ].join('\n')
  document.head.append(style)
  const veil=document.createElement('div')
  veil.style.cssText='position:fixed;inset:0;pointer-events:none;background:#05091f;z-index:1000;opacity:0'
  document.body.append(veil)
  stage.renderer.setAnimationLoop(null)
  stage.resizeObserver.disconnect()
  scope.beginCapture()
  stage.clock=stage.move=stage.previous=stage.aimX=stage.aimY=stage.pan=stage.orbitX=stage.orbitY=0
  stage.reduced=stage.pausedMotion=false
  stage.renderer.setPixelRatio(width/innerWidth)
  stage.renderer.setSize(innerWidth,innerHeight,false)
  // The lens changes uniformly, without stretching the portrait or hands.
  stage.camera.zoom=.958
  stage.camera.setViewOffset(width,height,0,height*.026,width,height)
  stage.actress.room.scale.multiplyScalar(1.105)
  player.recordStart=0
  player.recording=true
  el('wish').hidden=false
  for(const image of document.images)image.loading='eager'
  await document.fonts.ready
  await Promise.all(Array.from(document.images).filter(x=>x.src).map(x=>x.decode()))
  const size=4096,step=48000/fps
  const waves=[new Float32Array(size),new Float32Array(size)]
  const bins=waves.map(()=>new Float32Array(size/2))
  const previous=waves.map(()=>new Float64Array(size/2))
  const re=new Float64Array(size),im=re.slice()
  const w=Float64Array.from(re,(_,i)=>.42-.5*Math.cos(i*2*Math.PI/size)+.08*Math.cos(i*4*Math.PI/size))
  const cos=Float64Array.from(re,(_,i)=>Math.cos(-2*i*Math.PI/size))
  const sin=Float64Array.from(re,(_,i)=>Math.sin(-2*i*Math.PI/size))
  // Match the studio AnalyserNode: a Blackman window, normalized DFT
  // magnitude, then 0.49 smoothing. RMS always uses the unwindowed samples.
  function analyse(ch){
    const x=waves[ch],last=previous[ch],db=bins[ch]
    im.fill(0)
    for(let i=0,j=0;i<size;i++){
      re[j]=x[i]*w[i]
      let b=size>>1
      while(b&&(j&b)){j^=b;b>>=1}
      j|=b
    }
    for(let n=2;n<=size;n*=2)for(let k=0;k<n/2;k++){
      const c=cos[k*size/n],s=sin[k*size/n]
      for(let a=k;a<size;a+=n){
        const b=a+n/2,u=re[b]*c-im[b]*s,v=im[b]*c+re[b]*s
        re[b]=re[a]-u;im[b]=im[a]-v
        re[a]+=u;im[a]+=v
      }
    }
    for(let i=0;i<size/2;i++){
      last[i]=last[i]*.49+Math.sqrt(re[i]*re[i]+im[i]*im[i])*.51/size
      db[i]=20*Math.log10(last[i])
    }
  }
  const feed=(pcm,initial)=>{
    const source=atob(pcm)
    if(source.length!==(initial?size:step)*6)throw Error('Wrong PCM block size')
    const count=source.length/6
    for(let c=0;c<2;c++){
      const x=waves[c]
      x.copyWithin(0,count)
      if(initial)previous[c].fill(0)
      for(let i=0,j=3*c;i<count;i++,j+=6){
        const word=source.charCodeAt(j)|(source.charCodeAt(j+1)<<8)|(source.charCodeAt(j+2)<<16)
        x[size-count+i]=(word<<8)/2147483648
      }
      analyse(c)
    }
  }
  // Every highlight gets a clean lead in and out. First and last show
  // the signature tail unobstructed. No sheets are opened in the body.
  const exhibition=['','library','source','settings','timer','data','programs','wish','']
  let lastClip='',tools=''
  window.studioShot=async({pose,meta,cut,index,global,pcm,first,proof})=>{
    const t=index/fps,duration=cut?4:meta.end-meta.start
    const cursor=pose.trace.frames/48000
    const name=(cut?'cut'+cut.number:'chapter'+meta.number)
    const begin=first||lastClip!==name
    lastClip=name
    if(begin){
      stage.clock=stage.move=cursor-1/fps
      stage.previous=(cursor-1/fps)*1000
      stage.actress.nextBlink=cursor+3.5+meta.number%4*.43
      stage.actress.turning=0
      stage.actress.turned=pose.tail?1:0
      scope.history.clear()
      scope.prevText=-1e5
    }
    const time=(global+1)/fps
    const f={...pose,time,score:{
      ...pose.score,title:cut?'今夜有鲸  ·  PREVIEW  '+pad(cut.number)+' / 09':pad(meta.number)+' / 15　'+meta.name,
      label:cut?cut.name:(pose.score?.label||meta.action).split(' · ').at(-1),
      remaining:Math.max(0,1800-global/fps),waiting:false
    }}
    player.frame=f
    controls.update(f)
    // Animating in the original score's time keeps inertial motion in
    // phase with the very same sample that was used for each excerpt.
    stage.frame=pose
    await stage.actress.motion.prepare(pose.lips,pose.turn)
    if(stage.canvas.width!==width||stage.canvas.height!==height||stage.renderer.getContext().isContextLost())throw Error('Stage buffer changed')
    stage.draw(cursor*1000)
    const item=cut&&t>=.38&&t<3.67?exhibition[cut.number-1]:''
    const source=item==='source'||item==='data'
    const sheet=source?null:item||null
    if(controls.active!==sheet)controls.panel(sheet)
    if(scope.sources.open!==source)el(source?'source-open':'scope-back').click()
    if(source&&item==='data'&&el('scope').dataset.source!=='data')el('source-data').click()
    if(sheet==='library'&&el('grid').scrollTop)el('grid').scrollTop=0
    if(document.activeElement!==document.body)document.activeElement?.blur()
    if(sheet){
      const alpha=ramp(t-.38,3.29,.26)
      const panel=el(sheet+'-panel')
      panel.style.opacity=String(alpha)
      panel.style.transform='translateY('+(1-alpha)*9+'px)'
      if(sheet==='settings')for(const k of ['wet','spread']){
        const n=Math.round(100*pose.trace[k])
        el(k).value=n
        el(k).style.setProperty('--fill',n+'%')
        el(k+'-value').textContent=n+'%'
      }
    }
    const next=controls.slots.join(',')
    if(next!==tools){
      tools=next
      await Promise.all(Array.from(document.querySelectorAll('[data-slot] img')).map(img=>img.decode()))
    }
    feed(pcm,begin)
    scope.renderPCM(time*1000,waves,bins)
    const border=cut?(.32*(1-ramp(t,duration,.16,.18))):(.18*(1-ramp(t,duration,.28,.31)))
    veil.style.opacity=String(!cut&&meta.number===15?Math.max(1-smooth((duration-t)/5.8),border):border)
    if(proof){
      const ids=['cue-title','cue-label','scope',...(sheet?[sheet+'-panel']:[]),...(sheet==='library'?['grid']:[])]
      const overflow=ids.filter(id=>{const n=el(id);return n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1})
      return {name,active:item,overflow:overflow.map(id=>id+' '+el(id).scrollWidth+'/'+el(id).clientWidth+'×'+el(id).scrollHeight+'/'+el(id).clientHeight),level:el('meter-0').textContent,tools:controls.tag,clock:el('clock').textContent}
    }
  }
  const gl=stage.renderer.getContext()
  return {pixels:[stage.canvas.width,stage.canvas.height],device:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)}
}
