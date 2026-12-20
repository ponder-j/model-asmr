import featured from '../examples/whale-night.json'
import close from '../examples/close.json'
import study from '../examples/study.json'
import night from '../examples/night.json'
import ears from '../examples/ears.json'
import water from '../examples/water.json'
import fluke from '../examples/fluke.json'
import whale from '../examples/whale.json'
import tide from '../examples/tide.json'
import type {Score} from './engine/score.ts'
import {byId as el, buttons, pressed, title, text, timecode, range, toast, warn, download} from './dom.ts'
import {icon,propIcon,quickSlots} from './template.ts'
import {catalog,TAIL,earTools,motionName,areas,isAir, type Zone} from './engine/catalog.ts'
import {clamp,defaults} from './engine/models.ts'
import type {Focus,Mode,Frame} from './engine/models.ts'
import type {Stage} from './stage/stage.ts'
import type {Audio} from './audio.ts'

export class Controls {
  player: Audio
  stage: Stage
  active:string|null=null
  clean=false
  onChange:()=>void=()=>{}
  private playerShown=false
  private tag=''
  private timerSeconds=0
  private category='全部'
  private slots=[...quickSlots]
  private held=new Map<number,number>()
  private restoreVolume=.5
  private cleanTimer=0
  private guideTimer=0
  private moving=false
  private xy=[0,0]
  private entry:HTMLElement|null=null
  private selected=0
  private methodKey=''
  private distance=14

  constructor(player:Audio,stage:Stage) {
    this.player=player
    this.stage=stage
    this.bindPanels()
    this.bindPlayer()
    this.bindPrograms()
    this.bindControls()
    this.bindGestures()
    this.bindKeyboard()
    player.onError=msg=>toast(msg,5)
    player.onFrame=f=>this.update(f)
    player.onRecording=blob=>{download(blob);toast('已导出双耳 WAV')}
    let saved
    try {saved=JSON.parse(localStorage.getItem('whale.preferences.1')??'{}')}catch{}
    const c=player.config
    if(saved) {
      for(const k of ['volume','force','spread','wet','tempo'] as const) {
        if(Number.isFinite(saved[k])) c[k]=k==='tempo'?clamp(saved[k],.45,1.6):clamp(saved[k])
      }
      if([0,30,60,180,300,600].includes(saved.cycle)) c.cycle=saved.cycle
      if(['left','right','both','alternate'].includes(saved.focus))c.focus=saved.focus
      if(typeof saved.still==='boolean')stage.pausedMotion=saved.still
    }
    this.apply(false)
    this.update(player.frame)
  }

  apply(save=true) {
    const c=this.player.config
    this.player.sync()
    if(save) try {
      const {volume,force,spread,wet,tempo,cycle,focus}=c
      localStorage.setItem('whale.preferences.1',JSON.stringify({volume,force,spread,wet,tempo,cycle,focus,still:this.stage.pausedMotion}))
    } catch{}
    pressed(el('auto'),c.mode==='auto')
    pressed(el('touch'),c.mode==='touch')
    el('studio').dataset.mode=c.mode
    for(const button of buttons('[data-focus]'))pressed(button,button.dataset.focus===c.focus)
    for(const k of ['force','tempo','spread','wet'] as const) {
      range(k,Math.round(c[k]*100),k==='tempo'?c[k].toFixed(2)+'×':undefined)
    }
    const select=el<HTMLSelectElement>('cycle')
    if(!Array.from(select.options).some(o=>+o.value===c.cycle))select.add(new Option(c.cycle+' 秒',String(c.cycle)))
    select.value=String(c.cycle)
    const quiet=c.muted || c.volume===0
    el('mute').innerHTML=icon(quiet?'VolumeX':c.volume<.4?'Volume1':'Volume2')
    title('mute',quiet?'取消静音':'静音',' (M)')
    range('volume',Math.round((quiet?0:c.volume)*100))
    this.setActive(c.tool)
    this.methods()
    pressed(el('still'),this.stage.pausedMotion)
    pressed(el('explore'),this.stage.inspect)
    this.onChange()
  }

  update(f:Frame) {
    this.stage.frame=f
    if(this.playerShown!==f.running) {
      this.playerShown=f.running
      title('play',f.running?'暂停':'播放',' (空格)')
      el('play').classList.toggle('playing',f.running)
      el('play').innerHTML=icon(f.running?'Pause':'Play')
      el('studio').classList.toggle('playing',f.running)
    }
    const left=Math.ceil(f.left)
    if(left!==this.timerSeconds) {
      if(left===0 && this.timerSeconds && !f.running)toast('定时结束，晚安')
      this.timerSeconds=left
      el('timer').dataset.set=String(left>0)
      text('time-label',left?timecode(left):'定时')
      el('timer-cancel').hidden=!left
    }
    const recording=this.player.recording
    el('record').classList.toggle('busy',recording)
    const label=recording?timecode(f.time-this.player.recordStart):'录制'
    const rec=el('record')
    if(rec.querySelector('span')!.textContent!==label) {
      rec.innerHTML=icon(recording?'Square':'Circle')+'<span>'+label+'</span>'
      title('record',recording?'停止并下载录音':'开始录制')
    }
    text('clock',f.time>0?timecode(f.time):'建议佩戴耳机')
    const score=f.score
    if(score)el('method').hidden=true
    else if(this.tag||this.selected!==this.player.config.tool)this.methods()
    el('cue').hidden=!score
    if(score) {
      text('cue-title',score.title)
      text('cue-label',score.waiting?'本段结束':(score.label||'即兴演奏')+' · '+timecode(Math.ceil(score.remaining)))
      const keys=[...f.hands.filter((_p,i)=>f.visible[i]).map(p=>p.tool),...(f.tail?[TAIL]:[])]
      const tag=keys.join()
      if(tag!==this.tag) {
        this.tag=tag
        this.setActive(keys[0]??-1,keys)
      }
    } else {
      if(this.tag || this.selected!==this.player.config.tool)this.setActive(this.player.config.tool)
      this.tag=''
    }
  }

  private setActive(index:number,active=[index]) {
    this.selected=index
    // A score can assign a different off-deck instrument to each hand.
    // Fill free slots from the right without removing either partner.
    const next=[...quickSlots]
    for(const tool of new Set(active)) {
      if(tool<0||next.includes(tool))continue
      const k=[4,3,2,1,0].find(i=>!active.includes(next[i]))
      if(k===undefined)break
      next[k]=tool
    }
    const selected=[...new Set(active)].filter(n=>n>=0&&n!==TAIL)
    const indices=selected.map(n=>next.indexOf(n)).sort((a,b)=>a-b)
    indices.forEach((k,i)=>{if(k>=0)next[k]=selected[i]})
    for(const [k,tool] of next.entries()){
      if(this.slots[k]===tool)continue
      this.slots[k]=tool
      const b=document.querySelector<HTMLButtonElement>('[data-slot="'+k+'"]')!
      const entry=catalog[tool]
      b.dataset.tool=String(tool)
      b.querySelector('img')!.src=propIcon(tool)
      b.querySelector('span')!.textContent=entry.name
      b.title=entry.name+' · '+entry.hint
    }
    for(const b of buttons('[data-tool]')) pressed(b,active.includes(Number(b.dataset.tool)))
    for(const b of buttons('[data-item]')) pressed(b,active.includes(Number(b.dataset.item)))
  }

  async toggle() {
    if(this.player.frame.running) {
      this.release()
      await this.player.request({type:'run',value:false})
    } else {
      if(this.player.config.mode==='touch' && !this.player.frame.score)this.guide()
      await this.player.start()
    }
  }
  guide() {
    clearTimeout(this.guideTimer)
    el('hand-guide').hidden=false
    this.guideTimer=window.setTimeout(()=>el('hand-guide').hidden=true,4900)
  }

  interrupt() {
    this.release()
    if(this.player.frame.score)this.player.post({type:'clear'})
    this.tag=''
  }

  mode(mode:Mode,announce=true) {
    this.interrupt()
    this.player.config.mode=mode
    this.stage.inspect=false
    if(mode==='touch'&&announce)this.guide()
    else el('hand-guide').hidden=true
    this.apply()
  }

  choose(i:number,start=true) {
    if(!catalog[i])return
    this.interrupt()
    const p=this.player
    if(p.config.tool!==i) {
      p.config.technique='auto'
      p.config.zone='roam'
    }
    p.config.tool=i
    this.apply()
    if(start && !p.frame.running && p.config.mode==='auto')void p.start().catch(warn)
    if(p.config.mode==='touch'&&start)this.guide()
  }
  private methods() {
    const c=this.player.config
    const instrument=catalog[c.tool]
    const options=instrument.options
    const key=[c.tool,c.technique,c.zone].join('-')
    const current=c.technique==='auto'?instrument.action:c.technique
    const ears=earTools.includes(instrument.id)&&!isAir(current)
    el('method').hidden=!!this.player.frame.score||(!ears&&options.length<2)
    if(key!==this.methodKey) {
      this.methodKey=key
      const moves=el('moves'),zones=el('zones')
      moves.replaceChildren()
      zones.replaceChildren()
      const addButton=(to:HTMLElement,label:string,selected:boolean,fn:()=>void)=>{
        const button=document.createElement('button')
        button.textContent=label
        pressed(button,selected)
        button.onclick=fn
        to.append(button)
      }
      if(options.length>1)for(const option of options) {
        addButton(moves,motionName(instrument.id,option),current===option,()=>{
          c.technique=option
          this.apply(false)
          if(c.mode==='touch')this.guide()
        })
      }
      if(ears) {
        for(const zone of Object.keys(areas) as Zone[]) {
          addButton(zones,areas[zone],c.zone===zone,()=>{
            c.zone=zone
            this.apply(false)
          })
        }
      }
      el('advance').hidden=!ears||c.zone!=='canal'
      el('insertion').oninput=e=>{
        c.insertion=Number((e.target as HTMLInputElement).value)/100
        this.apply(false)
      }
    }
    range('insertion',Math.round(100*c.insertion))
    const free=isAir(current)
    text('hand-guide',free?'按住移动道具，滚轮调远近，松手停下':'按住耳廓轻扫或点触，松开抬手')
  }
  skip(step:number) {
    this.choose((this.player.config.tool+step+catalog.length)%catalog.length)
  }
  timer(seconds:number) {
    this.player.post({type:'timer',seconds})
    this.panel(null)
    toast(seconds?'播放 '+timecode(seconds)+' 后自动淡出':'定时已取消')
  }

  private bindPrograms() {
    const perform=async(score:Score)=>{
      this.panel(null)
      this.release()
      try {
        const ready=this.player.unlock()
        await this.player.request({type:'score',score,append:false})
        await ready
        await this.player.request({type:'run',value:true})
      }catch(e){warn(e)}
    }
    const full=featured as unknown as Score
    const choice=el<HTMLSelectElement>('concert-section')
    const total=full.steps.reduce((t,c)=>t+c.seconds,0)
    choice.add(new Option('完整正片','0'))
    const start=new Map<number,number>()
    let previous='',elapsed=0
    for(const [i,c] of full.steps.entries()){
      const title=c.label!.split(' · ')[0]
      if(title!==previous){
        start.set(i,elapsed)
        choice.add(new Option(timecode(Math.round(elapsed))+'　'+title,String(i)))
        previous=title
      }
      elapsed+=c.seconds
    }
    const refresh=()=>{
      const t=total-(start.get(Number(choice.value))??0)
      text('concert-duration',(choice.selectedIndex?'从本章开始':'共 '+start.size+' 章')+'  ·  '+timecode(Math.round(t)))
    }
    choice.onchange=refresh
    refresh()
    el('play-concert').onclick=()=>void perform({...full,steps:full.steps.slice(Number(choice.value))})
    const programs=[night,fluke,whale,water,ears,tide,close,study] as unknown as Score[]
    const desc=['刷毛、木音和鲸尾，渐弱收尾','尾鳍拂过两耳，轻轻按揉','手放膝上，尾鳍从右耳绕向左耳','摇动、换向、挤压与贴麦','耳廓、耳窝、耳道浅处和深处','六件道具，从左到右','侧身贴麦，听口腔音在两耳间交替','双手演奏、水声、贴麦和鲸尾']
    const images=[0,TAIL,TAIL,29,2,5,37,31]
    for(const [i,score] of programs.entries()) {
      const button=document.createElement('button')
      button.className='option'
      const length=score.steps.reduce((sum,c)=>sum+c.seconds,0)
      button.innerHTML='<img width="42" src="'+propIcon(images[i])+'" alt=""><span>'+score.title+'　'+timecode(length)+'<small>'+desc[i]+'</small></span>'+icon('Play')
      button.onclick=()=>void perform(score)
      el('program-list').append(button)
    }
  }
  private bindPlayer() {
    el('play').onclick=()=>void this.toggle().catch(warn)
    el('prev').onclick=()=>this.skip(-1)
    el('next').onclick=()=>this.skip(1)
    el('auto').onclick=()=>{
      this.mode('auto')
      if(!this.player.frame.running)void this.player.start().catch(warn)
    }
    el('touch').onclick=()=>this.mode('touch')
    el('cancel').onclick=()=>{this.interrupt();this.apply()}
    for(const b of buttons('[data-tool]')) b.onclick=()=>this.choose(Number(b.dataset.tool))
    el('volume').oninput=e=>{
      const v=+(e.target as HTMLInputElement).value/100
      const c=this.player.config
      if(c.volume>0)this.restoreVolume=c.volume
      c.volume=v;c.muted=false
      this.apply()
    }
    el('mute').onclick=()=>{
      const c=this.player.config
      c.muted=c.volume>0?!c.muted:false
      if(c.volume===0)c.volume=this.restoreVolume
      this.apply()
    }
    el('record').onclick=async()=>{
      try {
        await this.player.record()
        this.update(this.player.frame)
        if(this.player.recording)toast('开始录制双耳声音，再点一次保存')
      } catch(e) {warn(e)}
    }
    for(const b of buttons('[data-min]'))b.onclick=()=>this.timer(Number(b.dataset.min)*60)
    el('custom-timer').onsubmit=e=>{e.preventDefault();this.timer(el<HTMLInputElement>('minutes').valueAsNumber*60)}
    el('timer-cancel').onclick=()=>this.timer(0)
  }

  private bindControls() {
    for(const k of ['force','tempo','spread','wet'] as const) {
      el(k).oninput=e=>{
        this.player.config[k]=Number((e.target as HTMLInputElement).value)/100
        this.apply()
      }
    }
    for(const b of buttons('[data-focus]')) {
      b.onclick=()=>{this.player.config.focus=b.dataset.focus as Focus;this.apply()}
    }
    el('cycle').onchange=e=>{
      this.player.config.cycle=Number((e.target as HTMLSelectElement).value)
      this.apply()
    }
    el('reset').onclick=()=>{
      const c=this.player.config
      Object.assign(c,{...defaults,tool:c.tool,mode:c.mode,muted:c.muted,volume:c.volume})
      this.apply()
      toast('声音设置已恢复')
    }
    el('explore').onclick=()=>{
      this.stage.inspect=!this.stage.inspect
      this.stage.aimX=this.stage.aimY=0
      this.panel(null)
      this.apply(false)
      toast(this.stage.inspect?'拖动查看不同角度，双击复位':'已回到正面视角')
    }
    el('still').onclick=()=>{
      this.stage.pausedMotion=!this.stage.pausedMotion
      this.apply()
    }
    el('hide').onclick=()=>this.hide(true)
    el('reveal').onclick=()=>this.hide(false)
    el('fullscreen').onclick=async()=>{
      try {
        if(document.fullscreenElement) await document.exitFullscreen()
        else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen()
        else this.hide(true)
      } catch {this.hide(true)}
    }
    document.addEventListener('fullscreenchange',()=>{
      const active=!!document.fullscreenElement
      el('fullscreen').innerHTML=icon(active?'Minimize':'Maximize')
      title('fullscreen',active?'退出全屏':'全屏')
    })
    window.addEventListener('pointermove',()=>{if(this.clean)this.showReveal()})
  }

  hide(clean:boolean) {
    this.panel(null)
    this.clean=clean
    el('studio').classList.toggle('clean',clean)
    el('reveal').hidden=!clean
    if(clean)this.showReveal()
  }
  private showReveal() {
    el('reveal').classList.remove('fade')
    clearTimeout(this.cleanTimer)
    this.cleanTimer=window.setTimeout(()=>el('reveal').classList.add('fade'),1900)
  }

  panel(id:string|null) {
    if(id===this.active)id=null
    if(this.active) {
      el(this.active+'-panel').hidden=true
      el(this.active).setAttribute('aria-expanded','false')
    }
    this.active=id
    el('studio').classList.toggle('sheet-open',!!id)
    if(id) {
      this.entry=el(id)
      const panel=el(id+'-panel')
      panel.hidden=false
      this.entry.setAttribute('aria-expanded','true')
      panel.querySelector<HTMLElement>('.close')?.focus({preventScroll:true})
      if(id==='library') {
        this.category='全部'
        el<HTMLInputElement>('search').value=''
        this.filter()
        const chosen=panel.querySelector<HTMLElement>('[aria-pressed=true][data-item]')
        chosen?.scrollIntoView({block:'nearest'})
        if(matchMedia('(pointer:fine)').matches)el('search').focus()
      }
      if(id==='wish')el('message').focus()
    } else {
      this.entry?.focus({preventScroll:true})
      this.entry=null
    }
  }

  private filter() {
    const query=el<HTMLInputElement>('search').value.trim().toLowerCase()
    let count=0
    for(const b of buttons('[data-item]')) {
      const c=catalog[Number(b.dataset.item)]
      const terms=[c.id,c.name,c.group,c.hint,...(c.aliases||[])].join(' ')
      b.hidden=!terms.includes(query)||(this.category!=='全部'&&c.group!==this.category)
      if(!b.hidden)count++
    }
    for(const b of buttons('[data-group]')) pressed(b,b.dataset.group===this.category)
    text('count',String(count))
    el('empty').hidden=!!count
    el('grid').scrollTop=0
    text('describe',catalog[Math.max(0,this.selected)].hint)
  }
  private bindPanels() {
    for(const key of ['library','timer','settings','programs','help','credits','wish']) {
      el(key).setAttribute('aria-controls',key+'-panel')
      el(key).setAttribute('aria-expanded','false')
      el(key).onclick=()=>this.panel(key)
    }
    for(const b of buttons('.close'))b.onclick=()=>this.panel(null)
    for(const b of buttons('[data-group]'))b.onclick=()=>{
      this.category=b.dataset.group!
      el<HTMLInputElement>('search').value=''
      this.filter()
    }
    for(const b of buttons('[data-item]')) {
      const index=Number(b.dataset.item)
      b.onclick=()=>{this.panel(null);this.choose(index)}
      b.onpointerenter=b.onfocus=()=>text('describe',catalog[index].hint)
    }
    el('search').oninput=()=>{this.category='全部';this.filter()}
    el('search').onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing) {
        e.preventDefault()
        e.stopPropagation()
        document.querySelector<HTMLButtonElement>('[data-item]:not([hidden])')?.click()
      }
    }
    document.addEventListener('pointerdown',event=>{
      if(!this.active)return
      const node=event.target as HTMLElement
      if(node.closest('.sheet') || node.closest('[aria-controls]'))return
      this.panel(null)
      if(node===this.stage.canvas) {
        event.stopPropagation()
        event.preventDefault()
      }
    },true)
  }

  private bindGestures() {
    const c=this.stage.canvas
    const free=()=>{
      const cfg=this.player.config
      return isAir(cfg.technique==='auto'?catalog[cfg.tool].action:cfg.technique)
    }
    const xyz=(x:number,y:number,z:number):[number,number,number]=>{
      const h=this.stage.fovHeight*(1-z/this.stage.depth)
      return [(x-this.stage.centerX)*h/this.stage.height,this.stage.eye+(.5-(y-this.stage.offsetY)/this.stage.height)*h,z]
    }
    const motion=(e:PointerEvent,index:number)=>{
      const sample=this.stage.gesture(e.clientX,e.clientY,index,e.pressure||.5)
      if(free())sample.xyz=xyz(e.clientX,e.clientY,this.distance)
      this.player.post({type:'gesture',index,data:sample})
    }
    c.onwheel=e=>{
      if(!free()||this.clean||this.stage.inspect)return
      e.preventDefault()
      this.distance=clamp(this.distance-e.deltaY*.115,-90,115)
      const index=e.clientX<this.stage.centerX?0:1
      if(this.held.size) {
        this.player.post({type:'gesture',index,data:{u:0,v:0,gap:0,strength:.71,xyz:xyz(e.clientX,e.clientY,this.distance)}})
      }
    }
    c.onpointerdown=e=>{
      if(e.button!==0) return
      if(this.clean) { this.hide(false);return }
      if(this.stage.inspect) {
        this.moving=true
        this.xy=[e.clientX,e.clientY]
        c.setPointerCapture(e.pointerId)
        return
      }
      const p=this.player
      const index=e.clientX<this.stage.centerX?0:1
      const aim=this.stage.gesture(e.clientX,e.clientY,index,e.pressure||.5)
      if(aim.gap>=24&&!free()) return
      if(p.frame.score) this.mode('touch',false)
      el('hand-guide').hidden=true
      c.setPointerCapture(e.pointerId)
      this.held.set(e.pointerId,index)
      motion(e,index)
      if(!p.frame.running)void p.start().catch(warn)
    }
    c.onpointermove=e=>{
      if(this.clean)return
      const s=this.stage
      if(this.moving && s.inspect) {
        s.aimX=clamp(s.aimX-(e.clientX-this.xy[0])/s.width*2.6,-1,1)
        s.aimY=clamp(s.aimY+(e.clientY-this.xy[1])/s.height*1.9,-.35,1)
        this.xy=[e.clientX,e.clientY]
      } else if(this.held.has(e.pointerId)) {
        const old=this.held.get(e.pointerId)!
        const index=e.clientX<s.centerX?0:1
        if(old!==index && this.held.size===1){
          this.player.post({type:'gesture',index:old,data:null})
          this.held.set(e.pointerId,index)
        }
        motion(e,this.held.get(e.pointerId)!)
      } else if(!s.inspect && e.pointerType==='mouse') {
        s.aimX=e.clientX/s.width*2-1
        s.aimY=1-e.clientY/s.height*2
      }
    }
    c.onpointerup=c.onlostpointercapture=c.onpointercancel=e=>{
      this.moving=false
      const index=this.held.get(e.pointerId)
      if(index===undefined)return
      this.held.delete(e.pointerId)
      if(!Array.from(this.held.values()).includes(index))this.player.post({type:'gesture',index,data:null})
    }
    c.ondblclick=()=>{if(this.stage.inspect)this.stage.aimX=this.stage.aimY=0}
    window.addEventListener('blur',()=>this.release())
  }

  release() {
    this.moving=false
    for(const index of this.held.values())this.player.post({type:'gesture',index,data:null})
    this.held.clear()
  }

  private bindKeyboard() {
    document.addEventListener('keydown',e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.repeat)return
      const tag=(e.target as HTMLElement).tagName
      if(e.key==='Escape') {
        if(this.active)this.panel(null)
        else if(this.clean)this.hide(false)
        else if(this.stage.inspect)el('explore').click()
        return
      }
      if(this.active && e.key==='Tab') {
        const panel=el(this.active+'-panel')
        const choices=Array.from(panel.querySelectorAll<HTMLElement>('button:not([hidden]):not(:disabled),input,select,a,textarea'))
        if(e.shiftKey && document.activeElement===choices[0]) {e.preventDefault();choices.at(-1)?.focus()}
        else if(!e.shiftKey && document.activeElement===choices.at(-1)) {e.preventDefault();choices[0].focus()}
        return
      }
      if(['INPUT','TEXTAREA','SELECT'].includes(tag))return
      if((e.key===' '||e.key==='Enter') && tag==='BUTTON' && (e.target as HTMLElement).matches(':focus-visible'))return
      if(this.active)return
      const key=e.key.toLowerCase()
      if(key===' ')void this.toggle().catch(warn)
      else if(key==='arrowleft'||key==='arrowright')this.skip(key==='arrowleft'?-1:1)
      else if(/^[1-6]$/.test(key))this.choose(this.slots[Number(key)-1])
      else if(key==='m')el('mute').click()
      else if(key==='h')this.hide(!this.clean)
      else if(key==='v'&&!this.clean)el('analyze').click()
      else if(key==='g'&&!this.clean)this.panel('library')
      else return
      e.preventDefault()
    })
  }
}
