#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import {openStudio,closeStudio,status,send,waitFor,sharePlayer} from './control/client.mjs'
import {explanation,parseScore,totalSeconds} from './control/schema.mjs'
import {bounce,root} from './control/bounce.mjs'
import {cadence,catalog,indexFor,sharedGrip} from './src/engine/catalog.ts'
import {props} from './src/engine/score.ts'

const [verb='help',...args]=process.argv.slice(2)
const help=`
鲸眠 · 大肥鱼的助眠室     node whale.mjs <命令>

  list                       道具名称、类别与动作\n  open                       启动本地服务并打开浏览器，首次点击播放解锁音频
  serve                      启动服务，留在前台
  lan status                 查看已开放的内网播放器地址
  lan on 以太网 Tailscale     在指定内网网卡开启独立播放，省略网卡时自动选择
  lan off                    停止内网共享，本机播放不受影响
  start                      后台启动，不打开浏览器
  status                     读取左右手、响度、点播消息和剩余队列
  play | pause | stop        播放 / 暂停 / 停止并清空动作谱
  auto | touch               回到自动演奏 / 手动操作
  mix force=.48 wet=.2       调整设置，也可用 tool=brush、volume=.4、timer=900
  cue left brush 8 3 .7      左侧化妆刷 8 秒 3 次，压力 70%，支持 --append
  cue left swab 9 6 .6 --zone canal --depth .5
  cue right tofu 8 18 .65 --motion shake --distance 40
  cue both straw 8 5 .7 --motion twist
  cue left kiss 6 9 .62 --distance -8
  perform examples/tide.json 演奏文件或 JSON，- 代表标准输入
  append -                   把下一段接到当前演奏之后
  wait 8 30                  等到还剩 8 秒、听众提出新要求或 30 秒后返回
  listen 4                   保存最近 4 秒的双耳合成声
  check examples/tide.json   校验动作谱
  render examples/tide.json  离线生成 WAV，可用 --out 指定新文件
  close                      关闭本地控制服务
  mcp                        运行标准输入输出 MCP 服务

道具  ${props.join(' / ')}
声道  left / right / both
轨迹  见 docs/Performance.md，--queue-only 只装载，--append 追加
`
const number=(index,def)=>args[index] && !args[index].startsWith('--')?Number(args[index]):def
const score=()=>parseScore(JSON.parse((args[0]==='-'?fs.readFileSync(0,'utf8'):args[0]?.trim().startsWith('{')?args[0]:fs.readFileSync(args[0],'utf8')).replace(/^\uFEFF/,'')))
function output() {
  const i=args.indexOf('--out')
  const p=i!==-1?path.resolve(args[i+1]):path.join(root,'takes',verb+'-'+Date.now()+'.wav')
  if(path.extname(p).toLowerCase()!=='.wav') throw new Error('请指定一个新的 .wav 文件')
  return p
}
async function perform(plan) {
  return send({type:'perform',score:plan,append:verb==='append'||args.includes('--append'),play:!args.includes('--queue-only')})
}
async function main() {
  switch(verb) {
    case 'list':return catalog.map(({id,name,group,hint,aliases,action,options})=>({id,name,group,hint,aliases,action,options,paired:options.filter(k=>sharedGrip(id,k))}))
    case 'start':return openStudio(false)
    case 'open':return openStudio(true)
    case 'close':return closeStudio()
    case 'status':return status()
    case 'wait':return waitFor({seconds:number(0,6),timeout:number(1,30),revision:(await status()).revision})
    case 'lan':return sharePlayer(args[0]??'status',args.slice(1))
    case 'serve': {
      const {createHub}=await import('./control/hub.mjs')
      const hub=createHub(Number(process.env.WHALE_PORT||43127),{share:true})
      console.log('鲸眠  '+await hub.listen())
      process.once('SIGINT',hub.close)
      process.once('SIGTERM',hub.close)
      return
    }
    case 'play':case 'pause':case 'stop':case 'auto':case 'touch':
      return send({type:'transport',action:verb})
    case 'mix': {
      const settings={}
      for(const a of args) {
        const [k,v]=a.split('=')
        if(!k||!v) throw new Error('参数格式为 force=.5')
        settings[k]=v==='true'?true:v==='false'?false:Number.isFinite(+v)?Number(v):v
      }
      return send({type:'mix',settings})
    }
    case 'perform':case 'append':return perform(score())
    case 'check': {
      const plan=score()
      return {title:plan.title,steps:plan.steps.length,seconds:totalSeconds(plan),valid:true}
    }
    case 'cue': {
      const [side='both',tool='brush']=args
      if(!['left','right','both'].includes(side)) throw new Error('left / right / both')
      const seconds=number(2,8)
      const params={}
      const start=args.findIndex(a=>a.startsWith('--'))
      for(let i=start<0?args.length:start;i<args.length;i++) {
        const option=args[i]
        if(option==='--append'||option==='--queue-only')continue
        if(!['--motion','--zone','--depth','--distance','--phase','--angle'].includes(option))throw new Error('未知动作参数 '+option)
        const val=args[++i]
        if(!val) throw new Error('参数缺少值 '+option)
        params[option.slice(2)]=['--motion','--zone'].includes(option)?val:Number(val)
      }
      const instrument=catalog[indexFor(tool)]
      const action=params.motion??(params.zone&&instrument?.id==='straw'?'circle':instrument?.action)
      const rate=cadence(instrument?.id,action)
      const cycles=start<0||start>3?number(3,Math.min(120,Math.max(1,Math.round(seconds*rate)))):Math.min(120,Math.max(1,Math.round(seconds*rate)))
      const hand={tool,cycles,pressure:start<0||start>4?number(4,.74):.74,...params}
      if(props[indexFor(tool)]==='tail') {
        const sides=side==='both'?['right','left']:[side]
        return perform({steps:sides.map(side=>({seconds:seconds/sides.length,tail:{...hand,tool:'tail',side,cycles:Math.ceil(cycles/sides.length)}}))})
      }
      return perform({steps:[{seconds,left:side!=='right'?hand:undefined,right:side!=='left'?{...hand,phase:hand.phase??(side==='both'&&!sharedGrip(instrument?.id,action)?.41:0)}:undefined}]})
    }
    case 'listen': {
      const {audio}=await send({type:'listen',seconds:number(0,4)})
      const file=output()
      fs.mkdirSync(path.dirname(file),{recursive:true})
      fs.writeFileSync(file,Buffer.from(audio,'base64'),{flag:'wx'})
      return {file}
    }
    case 'render':return bounce(score(),output())
    case 'mcp':await import('./control/mcp.mjs');return
    case 'help':case '--help':case '-h':console.log(help);return
    default:throw new Error('未知命令 '+verb+'，使用 node whale.mjs help')
  }
}
try {
  const result=await main()
  if(result) console.log(JSON.stringify(result,null,2))
} catch(e) {
  console.error(JSON.stringify({error:explanation(e)}))
  process.exitCode=1
}
