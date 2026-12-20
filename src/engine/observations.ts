import {areas,catalog,motionName} from './catalog.ts'
import {clamp,materials,type Pose} from './models.ts'
import type {SourceTrace} from './trace.ts'

// Describe the actual excitation path, including techniques that bypass
// ear contact. Numerical amplitudes without SI units are relative drives.
const mechanism:Record<string,string>={
  brush:'刷毛弯曲、滑动和回弹形成连续的沙沙声。',
  feather:'羽枝掠过耳廓，稀疏的接触让轻响断续出现。',
  swab:'棉纤维摩擦表面，探入时腔体的遮挡与反射随深度变化。',
  sponge:'泡孔受压排气，回弹时释放储存的能量。',
  wood:'碰撞使木质结构的多个共振频率同时振动，离开后逐渐衰减。',
  glass:'短碰撞激起高频共振，各个频率以不同速度衰减。',
  tail:'尾鳍跟随尾柄弯曲，接触时的滑动和回弹激起低频振动。',
  goose:'蓬松毛束擦过凹凸表面，弯曲与回弹改变沙沙声。',
  lash:'短刷毛依次越过耳廓起伏，形成密集细响。',
  snow:'绒毛压在耳廓上，滑动带动纤维回弹。',
  red:'绒团压缩并回弹，形变快慢改变纤维摩擦声。',
  wipe:'泡棉表面与耳廓摩擦，孔隙受压产生颗粒声。',
  pin:'细针和泡孔相对运动，刺入与退出激起一串微小脉冲。',
  heart:'海绵的孔壁受压和复位，空气被挤出再回流。',
  spikes:'凸点依次接触并离开，柔软表面伴随细小碰撞。',
  palms:'双掌相对滑动，掌纹掠过的速率和握力决定摩擦声。',
  cover:'掌心合拢或松开，密封程度改变低频气压和回弹。',
  cone:'拨过每一片松鳞会触发一次短促的弹响。',
  tape:'张力累积到剥离阈值后释放，胶面逐段脱开。',
  sand:'细沙因手的加速度和挤压在袋内移动，产生颗粒摩擦。',
  sachet:'袋内小颗粒滞后于手部运动，翻动时与织物摩擦。',
  cards:'牌边滑过指尖，位移跨过每张牌的间距时触发弹响。',
  tube:'波纹管依次撑开或折回，产生一串随行程变化的脆响。',
  ridge:'刮片越过刻槽，移动速度决定短脉冲的间隔。',
  crinkle:'薄纸受力屈曲，局部折痕突然释放产生脆响。',
  spoon:'木勺滑动与轻碰激发木质共振，腔体随位置改变音色。',
  straw:'细杆在指间相对滑动，接触点发生短促的黏滑变化。',
  stick:'指尖逐根拨过木片，弯曲和回弹激发短振动。',
  soup:'勺头推动木珠，珠子彼此碰撞并撞击碗壁。',
  tofu:'液体滞后于软袋运动，撞壁激发膜振动和大小不一的气泡。',
  stream:'液体通过狭口，流量改变气泡产生的间隔和共振。',
  sakura:'倾斜使液面晃动，流量与回流带动气泡振动。',
  goo:'黏性界面拉伸与分离，液膜断裂产生短促的小响声。',
  candy:'糖粒落下后逐渐湿润，延迟破裂形成分散的爆点。',
  mouth:'舌尖释放压差，口腔大小随开口变化，余下的液膜分次断开。',
  hollow:'贴近时气腔逐渐密封，压力波动带动低频振动。',
  lick:'湿润界面相对滑动，液膜拉伸、破裂并释放小气泡。',
  kiss:'闭唇蓄压后唇缘分段打开，短促的唇响和气流分别衰减。'
}
export type Lane={label:string,value:string,amount:number}
const value=(label:string,x:number,max:number,unit:string,digits=0):Lane=>
  ({label,value:x.toFixed(digits)+unit,amount:clamp(x/max)})
const rel=(label:string,x:number)=>value(label,100*clamp(x),100,'%')
const speed=(x:number,label='移动速度')=>value(label,x,260,' mm/s')
const mm=(label:string,x:number,limit:number)=>value(label,x,limit,' mm',1)
export function observation(p:Pose,t:SourceTrace){
  const item=catalog[p.tool],id=item.id,m=materials[p.tool]
  let note=mechanism[id]??item.hint
  let a=value('法向力峰值',t.force,.32,' N',2),b=value('滑动功率估计',t.work,11,' mW',2)
  let units='摩擦力 '+t.friction.toFixed(3)+' N · 速度 '+Math.round(p.speed)+' mm/s'
  const motion=motionName(id,p.technique)
  const drive=rel('内部激励',p.energy)
  if(item.player==='mouth'){
    a=mm('嘴到耳廓',p.w,90)
    b=id==='lick'||id==='hollow'?rel('闭合程度',p.grip):rel('释压脉冲',p.hit)
    units='闭合 '+Math.round(100*p.grip)+'% · 靠近程度 '+Math.round(100*clamp(p.energy))+'%'
  }else if(p.air){
    a=p.paired?speed(Math.abs(p.slide),'相对速度'):speed(p.speed)
    b=drive
    units='握合 '+Math.round(100*p.grip)+'% · '+motion
    if(id==='tofu'){
      a=mm('液体相对位移',Math.hypot(p.lagX,p.lagY),7)
      b=rel('水袋激励',t.membrane)
      units=speed(p.speed).value+' · 握合 '+Math.round(p.grip*100)+'%'
    }else if(id==='sakura'||id==='stream'){
      a=value('倾角',Math.abs(p.turn)*180/Math.PI,180,'°')
      b=rel('相对流量',p.flow)
      units='累计流动单元 '+Math.floor(p.beads)+' · '+motion
    }else if(id==='candy'&&p.paired){
      a=rel('相对流量',p.flow)
      b=rel('湿润比例',p.candy?.wet??0)
    }else if(id==='palms'){
      b=rel('掌面压合',p.grip)
      units='掌纹滑动 · '+motion
    }else if(p.technique==='squeeze'||p.technique==='crush'){
      a=rel('握合程度',p.grip)
      b=value('握合变化率',Math.abs(t.strain),5,' /s',2)
      units='移动速度 '+Math.round(p.speed)+' mm/s'
      if(id==='tape')note='胶带局部受压，折痕形成和回弹引起细小脆响。'
      if(id==='spikes')note='掌心挤压凸点，表面受压和回弹激发短促振动。'
    }else if(p.technique==='shake'){
      b=rel('撞壁强度',t.impact)
      if(['tube','soup','candy'].includes(id))note='内部质量随容器移动，换向时的碰撞激起颗粒声。'
    }else if(p.paired){
      b=rel('相对行程',p.stroke)
    }
  }else if(p.technique==='tap'){
    a=value('法向力峰值',t.force,1.5,' N',2)
    b=value('碰撞激励',t.impact,1.65,'',3)
    if(id!=='wood'&&id!=='glass')note='短碰撞激发结构振动。触点、撞击速度和材质共同改变余音。'
    units=t.modeCount?t.modeCount+' 个振动模态 · '+(m.mass*1000).toFixed(1)+' g':'压缩量 '+p.flex.toFixed(1)+' mm'
  }else if(id==='cover'){
    a=mm('掌面压入量',p.flex,9)
    b=value('法向速度',Math.abs(t.normalSpeed),180,' mm/s')
    units='接触力 '+t.force.toFixed(2)+' N · '+motion
  }else{
    if(id==='tofu')note='软水袋贴住耳廓，法向挤压和表面摩擦一起激发振动。'
    if(['stick','straw','cone','glass'].includes(id))note='道具滑过耳廓，接触压力和速度改变摩擦与共振。'
    if(p.zone!=='roam')units=areas[p.zone]+(p.zone==='canal'?' '+(10*p.insertion).toFixed(1)+' mm':'')+' · '+speed(p.speed).value
  }
  const db=20*Math.log10(t.rms)
  const out={label:'单声源 · 空间处理前',value:db< -110?'−∞ dBFS':db.toFixed(1)+' dBFS',amount:clamp((db+75)/68)}
  return {note,units,motion,lanes:[a,b,out]}
}
