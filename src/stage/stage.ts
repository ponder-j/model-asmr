import {contactPlane} from './rub.ts'
import {composition,TABLE} from './scale.ts'
import {Whale} from './whale.ts'
import {Tandem} from './tandem.ts'
import {catalog} from '../engine/catalog.ts'
import * as T from 'three'
import { Microphone,earMesh } from './microphone.ts'
import { Performer } from './tools.ts'
import { Portrait,loadPaint } from './portrait.ts'
import { add,group,canvasMap,random,PI } from './helpers.ts'
import { clamp,smooth,EAR_X,EAR_Z,SIDE_ANGLE } from '../engine/models.ts'
import type { Frame,Gesture } from '../engine/models.ts'

function lighting(scene:T.Scene) {
  const hemi=new T.HemisphereLight(0xffeeff,0xb1bbf6,1.32)
  scene.add(hemi)
  const spot=(x:number,y:number,z:number,color:number,intensity:number)=>{
    const lamp=new T.DirectionalLight(color,intensity)
    lamp.position.set(x,y,z)
    scene.add(lamp)
  }
  spot(-.6,1.13,.84,0xfff1e3,1.68)
  spot(.64,.36,.72,0xc3cbff,.66)
  spot(-.95,.63,-.85,0x8adfff,2.83)
  spot(.98,.15,-.35,0xf9afff,1.18)
  const env=canvasMap(512,256,ctx=>{
    ctx.fillStyle='#282038'
    ctx.fillRect(0,0,512,256)
    for(let i=0;i<8;i++) {
      ctx.fillStyle=['#86caff','#ffffff','#ffbd81','#fff2f8'][i%4]
      ctx.fillRect(i*74+4,46,20+i%3*12,79+i%2*36)
    }
    ctx.fillStyle='#f5f2ff'
    ctx.fillRect(0,26,512,24)
    ctx.fillRect(0,163,512,4)
  })
  env.mapping=T.EquirectangularReflectionMapping
  scene.environment=env
  scene.environmentIntensity=.96
}

export class Stage {
  canvas:HTMLCanvasElement
  renderer:T.WebGLRenderer
  scene=new T.Scene()
  root:T.Group
  camera=new T.PerspectiveCamera(36,1,.009,14)
  fluke:Whale
  tandem:Tandem
  microphone:Microphone
  actress:Portrait
  hands:[Performer,Performer]
  frame:Frame
  width=1
  height=1
  small=false
  depth=588
  eye=21
  portrait=false
  playing=false
  pausedMotion=false
  clock=0
  move=0
  aimX=0; aimY=0
  orbitX=0; orbitY=0
  pan=0
  fovHeight=389
  offsetX=0
  offsetY=0
  get centerX(){return this.width*.5-this.offsetX}
  private reserveRight=0
  private reserveTop=0
  private reserveBottom=0
  inspect=false
  private restFrame?:T.WebGLRenderTarget
  private blend?:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
  private screen=new T.OrthographicCamera(-1,1,1,-1,0,2)
  private canvasSize=new T.Vector2()
  private backdropOffset=new T.Vector3()
  private previous=0
  private reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  private resizeObserver:ResizeObserver

  static async create(canvas:HTMLCanvasElement,frame:Frame) {
    const [art,ear]=await Promise.all([loadPaint(),earMesh()])
    return new Stage(canvas,frame,art,ear)
  }
  constructor(canvas:HTMLCanvasElement,frame:Frame,art:Awaited<ReturnType<typeof loadPaint>>,ear:T.BufferGeometry) {
    this.canvas=canvas
    this.frame=frame
    const r=this.renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'})
    r.setClearColor(0x0d1229)
    this.root=group(this.scene)
    this.root.scale.setScalar(.001)
    lighting(this.scene)
    this.actress=new Portrait(this.root,art)
    this.fluke=new Whale(this.root,art.tail)
    this.tandem=new Tandem(this.root)
    this.microphone=new Microphone(this.root,ear)
    this.hands=[new Performer(this.root,-1,art),new Performer(this.root,1,art)]
    const grain=random(7281)
    const tableMap=canvasMap(2048,1024,ctx=>{
      const wash=ctx.createLinearGradient(4,0,2048,720)
      wash.addColorStop(0,'#27345d')
      wash.addColorStop(.27,'#343459')
      wash.addColorStop(.48,'#15182f')
      wash.addColorStop(.83,'#28203d')
      wash.addColorStop(1,'#1e1b30')
      ctx.fillStyle=wash
      ctx.fillRect(0,0,2048,1024)
      for(let i=0;i<9300;i++) {
        const x=grain()*2500-430,y=grain()*1024
        ctx.fillStyle=grain()>.5?'#09061028':'#c2bfeb0b'
        ctx.fillRect(x,y,10+grain()*609,.25+grain()*2)
      }
      ctx.save()
      ctx.translate(1024,152)
      const shadow=ctx.createRadialGradient(0,0,40,0,0,138)
      shadow.addColorStop(0,'#070622')
      shadow.addColorStop(.37,'#06061cce')
      shadow.addColorStop(1,'#07081900')
      ctx.fillStyle=shadow
      ctx.fillRect(-145,-145,290,290)
      ctx.restore()
    })
    const table=add(this.root,new T.PlaneGeometry(2048,1024),new T.MeshBasicMaterial({map:tableMap}),0,TABLE,360)
    table.rotation.x=-PI/2
    this.resizeObserver=new ResizeObserver(()=>this.resize())
    this.resizeObserver.observe(canvas)
    this.resize()
    this.draw(0)
    r.setAnimationLoop(t=>this.draw(t))
  }

  reserve(top:number,bottom:number,right=0){
    if(top===this.reserveTop&&bottom===this.reserveBottom&&right===this.reserveRight)return
    this.reserveRight=right
    this.reserveTop=top
    this.reserveBottom=bottom
    this.resize()
  }

  resize() {
    this.width=Math.max(1,this.canvas.clientWidth)
    this.height=Math.max(1,this.canvas.clientHeight)
    const a=this.width/this.height
    const layout=composition(this.width,this.height)
    this.portrait=layout.portrait
    this.small=this.width<600
    const room=this.height-this.reserveTop-this.reserveBottom
    this.fovHeight=this.reserveTop?Math.max(layout.gate,340*this.height/Math.max(135,room)):layout.gate
    // Reserve a column for the expanded sound inspector. Keep both
    // wrists in the usable area with a single uniform camera gate.
    const available=this.width-this.reserveRight-22
    if(this.reserveRight)this.fovHeight=Math.max(this.fovHeight,530*this.height/Math.max(540,available))
    const pixel=this.height/this.fovHeight
    this.offsetX=this.reserveRight?Math.max(0,265*pixel+this.reserveRight-this.width*.5):0
    const clearance=this.reserveTop+207*pixel-this.height*.5
    this.offsetY=this.reserveTop?Math.max(0,Math.min(clearance,this.height*.5-this.reserveBottom-127*pixel)):0
    this.depth=layout.distance
    this.eye=layout.eye
    this.camera.aspect=this.width/this.height
    this.camera.fov=2*Math.atan(this.fovHeight/(2*this.depth))*180/PI
    if(this.offsetY||this.offsetX)this.camera.setViewOffset(this.width,this.height,this.offsetX,-this.offsetY,this.width,this.height)
    else this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
    const maxPixel=Math.sqrt(3250000/(this.width*this.height))
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,maxPixel,2))
    this.renderer.setSize(this.width,this.height,false)
    this.actress.resize(this.fovHeight,this.fovHeight*a,this.eye,this.depth,this.portrait)
    this.actress.room.position.x+=this.offsetX/pixel*(this.depth+1180)/this.depth
    this.actress.room.position.y+=this.offsetY/pixel*(this.depth+1180)/this.depth
    this.backdropOffset.copy(this.actress.room.position)
    this.backdropOffset.y-=this.eye
    this.backdropOffset.z-=this.depth
    this.updateCamera()
  }

  updateCamera() {
    const x=this.inspect ? this.orbitX*158 : this.orbitX*12
    const y=this.eye+this.orbitY*(this.inspect?83:6)
    this.camera.position.set(x*.001,y*.001,this.depth*.001)
    this.camera.lookAt(0,this.eye*.001,0)
    this.camera.updateMatrixWorld()
    // The far wall is a camera backdrop. Allow only a small parallax
    // shift at its plane so a drag never reveals the edge of the set.
    const room=this.actress.room
    room.quaternion.copy(this.camera.quaternion)
    room.position.copy(this.backdropOffset)
    room.position.x+=x*.18
    room.position.y+=.18*(y-this.eye)
    room.position.applyQuaternion(room.quaternion).addScaledVector(this.camera.position,1000)
  }

  draw(ms:number) {
    const dt=clamp((ms-this.previous)*.001,0,.073)
    this.previous=ms
    const still=this.reduced||this.pausedMotion
    this.clock+=dt
    this.move+=dt*(this.frame.running?1:.34)
    const rate=1-Math.exp(-dt*6.4)
    this.orbitX+=((still&&!this.inspect?0:this.aimX)-this.orbitX)*rate
    this.orbitY+=((still&&!this.inspect?0:this.aimY)-this.orbitY)*rate
    this.updateCamera()
    const [a,b]=this.frame.levels
    this.pan+=((b-a)*6-this.pan)*dt*2.4
    this.actress.animate(this.clock,still,this.frame.running,this.pan,this.frame.lips)
    this.microphone.update(this.frame)
    // Use the complete seated back painting. Its relaxed upper arm leads
    // down behind the desk to the lap. Never mirror the torso to chase
    // the ear or draw a second, floating hand over the resting sleeve.
    const resting=!!this.frame.tail||!!this.frame.turn
    const turned=this.frame.tail&&!this.frame.lips?1:0
    this.actress.setTurned(turned,dt,still,this.frame.turn)
    this.fluke.update(this.actress.inFlight?null:this.frame.tail,this.frame.time,turned?this.actress.back:null)
    const paired=!resting&&this.tandem.update(this.frame)
    const contact=resting?undefined:contactPlane(...this.frame.hands)
    if(resting||this.actress.inFlight)this.tandem.root.visible=false
    for(let j=0;j<2;j++) {
      const h=this.hands[j], p=this.frame.hands[j]
      const act=catalog[p.tool]
      h.root.visible=h.hand.object.visible=!resting && !this.actress.inFlight && this.frame.visible[j] && (act.player==='hand'||act.player==='palm')
      if(h.root.visible)h.update(p,still?0:this.move,!!turned,turned?this.actress.back:this.actress.root,paired,contact)
    }
    this.actress.portrait.material.uniforms.hands.value.set(+this.hands[0].root.visible,+this.hands[1].root.visible)
    const changeL=this.hands[0].root.visible?this.frame.hands[0].swap:0
    const changeR=this.hands[1].root.visible?this.frame.hands[1].swap:0
    if((changeL>.1||changeR>.1)&&this.frame.running&&!this.reduced)this.changeover(changeL,changeR,paired)
    else this.renderer.render(this.scene,this.camera)
  }

  // A short dissolve through the resting pose conceals the distance between
  // the old and new grips. Draw the unchanged hand, hair, face and room at
  // their current poses on both passes, so they stay sharp throughout.
  private changeover(left:number,right:number,paired:boolean) {
    const r=this.renderer,alpha=smooth((Math.max(left,right)-.1)/.65)
    const l=this.hands[0],h=this.hands[1]
    const showL=l.root.visible,showR=h.root.visible
    const flags=this.actress.portrait.material.uniforms.hands.value
    if(paired||left>.1)l.root.visible=l.hand.object.visible=false
    if(paired||right>.1)h.root.visible=h.hand.object.visible=false
    if(paired)this.tandem.root.visible=false
    flags.set(+l.root.visible,+h.root.visible)
    if(alpha<1){
      r.getDrawingBufferSize(this.canvasSize)
      const {x,y}=this.canvasSize
      if(!this.restFrame){
        const layer=this.restFrame=new T.WebGLRenderTarget(x,y,{samples:2})
        layer.texture.colorSpace=T.SRGBColorSpace
        this.blend=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({
          map:layer.texture,transparent:true,depthWrite:false,depthTest:false,toneMapped:false
        }))
        this.blend.frustumCulled=false
        this.screen.position.z=1
      }
      this.restFrame.setSize(x,y)
      r.setRenderTarget(this.restFrame)
    }
    r.render(this.scene,this.camera)
    l.root.visible=l.hand.object.visible=showL
    h.root.visible=h.hand.object.visible=showR
    if(paired)this.tandem.root.visible=true
    flags.set(+showL,+showR)
    if(alpha>=1)return
    r.setRenderTarget(null)
    r.render(this.scene,this.camera)
    this.blend!.material.opacity=alpha
    r.autoClear=false
    r.render(this.blend!,this.screen)
    r.autoClear=true
  }

  // Intersect the pointer ray with a plane tangent to the individual ear.
  // The nonlinear contact map then supplies its actual surface depth.
  gesture(x:number,y:number,index:number,pressure:number):Gesture {
    const ray=new T.Raycaster()
    ray.setFromCamera(new T.Vector2(x/this.width*2-1,1-y/this.height*2),this.camera)
    return this.onEar(ray.ray,index,pressure)
  }
  onEar(ray:T.Ray,index:number,pressure:number):Gesture {
    const s=index===0?-1:1
    const normal=new T.Vector3(s*Math.sin(SIDE_ANGLE),0,Math.cos(SIDE_ANGLE))
    const base=new T.Vector3(s*EAR_X,0,EAR_Z).addScaledVector(normal,11).multiplyScalar(.001)
    const plane=new T.Plane().setFromNormalAndCoplanarPoint(normal,base)
    const hit=ray.intersectPlane(plane,new T.Vector3())
    if(!hit)return {u:0,v:0,strength:0,gap:18}
    const local=hit.sub(base).multiplyScalar(1000)
    const u=local.x*s*Math.cos(SIDE_ANGLE)-local.z*Math.sin(SIDE_ANGLE),v=local.y
    const dist=Math.hypot(u/31,v/41)
    return {u:clamp(u,-18,20),v:clamp(v,-29,29),strength:.46+.78*pressure,gap:clamp((dist-1)*23,0,25)}
  }
}
