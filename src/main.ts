import {connect} from './live.ts'
import { Stage } from './stage/stage.ts'
import { Audio,tables } from './audio.ts'
import {template} from './template.ts'
import {Controls} from './controls.ts'
import {text, toast} from './dom.ts'
import './style.css'
import './panels.css'
import './menu.css'
import {Scope} from './scope.ts'
import './scope.css'
import './sources.css'

async function start() {
  document.querySelector('main')!.insertAdjacentHTML('beforeend',template)
  const player=new Audio(await tables)
  const stage=await Stage.create(document.querySelector('canvas')!,player.frame)
  const controls=new Controls(player,stage)
  const guest=document.querySelector('meta[name=whale-network]')
  text('live-help',guest?'内网独立播放。音频在这台设备合成，不会接管主机的播放或录音。':'通过本机启动器打开，Codex 可以点播、控制和回听。')
  const scope=new Scope(player,stage)
  connect(controls)
  document.documentElement.dataset.ready='true'
  if(import.meta.env.DEV)Object.assign(window,{stage,player,controls,scope})
}
start().catch(error=>{console.error(error);document.getElementById('preparing')?.remove();toast('加载失败，请使用支持 WebGL 2 的浏览器打开直播间',20)})
