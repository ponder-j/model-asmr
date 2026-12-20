// 今夜有鲸 · 30:00. The 36 s opening is edited from nine of these shots.
// Cue times below are chapter-relative END times. Left and right always
// refer to the listener. The score can be performed without the video UI.
import fs from 'node:fs'
import {parseScore,totalSeconds} from '../../control/schema.mjs'
import {catalog,ids} from '../../src/engine/catalog.ts'
export const title='今夜有鲸'
export const previewLength=36
const sets=[]
let scene
const tempo=[
  [.72,1.15,.94,1.32,.72,1.06,.64],
  [1.19,.83,1.14,.89,.56,1.01,1.16,.65],
  [.61,.84,1.36,.96,1.23,1.08,.57],
  [.92,1.3,.56,1.14,1.28,.75,.88,1.12],
  [.91,1.14,.97,1.08,.87],
  [.63,1.11,1.28,.47,.76,1.36,.72],
  [.84,.98,1.08,1.11,.9,1.16,.97,.79]
]
function chapter(start,end,name,action,focus,trim=0){
  if(start!==(sets.at(-1)?.end??previewLength))throw Error(name+' start')
  scene={start,end,name,action,focus,trim,steps:[],at:0}
  sets.push(scene)
}
const round=n=>Math.round(n*1000)/1000
function part(until,label,left,right,wet,spread,gain=0,tail){
  const seconds=round(until-scene.at)
  if(!(seconds>0))throw Error(label)
  for(const [i,t] of [left,right,tail].entries()){
    if(!t)continue
    const paired=t.tool==='palms'
    const style=paired?0:i
    const k=(sets.length+scene.steps.length*3+style*2)%tempo.length
    if(!t.timing)t.timing=tempo[k]
    if(t.cycles/seconds>2.95)t.timing=tempo[4]
  }
  const ease=sets.length===11?.44:sets.length===5?.87:sets.length===15?1.06:.72
  scene.steps.push({seconds,label,ease,
    ...(left?{left}:{}),...(right?{right}:{}),...(tail?{tail}:{}),
    mix:{wet,spread,gainDb:round(gain+scene.trim),ramp:round(Math.min(3.6,seconds*.29))}})
  scene.at=until
}
function hand(tool,cycles,pressure,opts={}){return {tool,cycles,pressure,...opts}}
const brush=(cycles,pressure,phase,dy=.77,x=.1,y=0,angle=31)=>hand('brush',cycles,pressure,{phase,dy,x,y,angle})
const feather=(tool,n,p,phase,zone='rim',dy=.69,angle=31)=>hand(tool,n,p,{phase,zone,dy,angle})
const air=(tool,motion,n,p,distance,y,phase,x=0)=>hand(tool,n,p,{motion,distance,y,phase,x})
const tap=(tool,n,p,phase,x,y,angle=33)=>hand(tool,n,p,{motion:'tap',phase,x,y,angle})
const swab=(n,p,phase,zone,depth,dx=.62,dy=.58,angle=33,tool='swab')=>hand(tool,n,p,{phase,zone,dx,dy,angle,...(zone==='canal'?{depth}:{})})
const cover=(n,p,phase,y=0)=>hand('cover',n,p,{phase,dx:.41,dy:.5,y})
const rest=(tool,x=.57,y=-.34)=>hand(tool,1,.2,{path:[[0,x,y,-.62],[.48,round(x-.12),round(y+.22),-.47],[1,x,y,-.61]]})
const pathway=(tool,n,p,path,phase=0)=>hand(tool,n,p,{path,phase})
const fin=(side,n,p,options={})=>({side,tool:'tail',cycles:n,pressure:p,...options})
const rolling=[[0,.54,.75,-.32],[.12,.33,.81,.44],[.32,.17,.05,.82],[.49,.24,-.72,.49],[.65,.41,-.53,.84],[.84,.14,.35,.64],[1,.54,.75,-.32]]
const ripple=[[0,.51,.65,-.16],[.14,.42,.44,.61],[.31,.07,.03,.84],[.42,.47,.23,.31],[.56,.54,-.22,.85],[.72,.22,-.73,.48],[.82,.41,-.52,-.27],[1,.51,.65,-.16]]
const slowArc=[[0,.5,-.64,.32],[.19,.03,-.41,.74],[.47,-.41,.46,.53],[.58,.21,.72,.81],[.82,.59,.09,.47],[1,.5,-.64,.32]]
const skim=[[0,.29,.74,-.25],[.12,.16,.57,.54],[.31,.08,-.27,.77],[.48,.33,-.72,.22],[.66,.62,-.33,-.19],[1,.29,.74,-.25]]
const spiral=[[0,.1,.78,.55],[.14,.52,.42,.73],[.26,.04,-.38,.48],[.45,-.54,-.64,.72],[.61,-.2,.23,.42],[.75,.41,.07,.72],[.86,.19,-.26,.63],[1,.1,.78,.55]]

chapter(36,150,'月光落在刷尖','化妆刷 · 左右轻扫','brush')
part(11,'先从左边开始',brush(3,.48,.03,.72,.37,.04,27),rest('brush'),.14,.83,-1.3)
part(23,'右边慢一拍',brush(3,.49,.03,.62,.32,-.13),brush(3,.65,.56,.76,.28,.08,33),.17,.9,-1)
part(36,'沿耳廓绕一个大圈',pathway('brush',3,.66,slowArc),pathway('brush',3,.47,skim,.52),.19,.94)
part(48,'从耳垂往上带',rest('brush'),brush(4,.71,.52,.83,.06,-.07,23),.12,.96)
part(61,'左右错开半圈',brush(5,.62,.1,.85,.18,-.02,38),brush(4,.61,.6,.7,-.09,.08,25),.18,.88,-.7)
part(71,'小幅绕耳',pathway('brush',3,.73,spiral,.12),pathway('brush',2,.68,spiral,.8),.25,.8)
part(83,'向外掠过',pathway('brush',4,.68,skim,.32),pathway('brush',4,.74,skim,.79),.22,.98)
part(94,'左右接力',pathway('brush',3,.7,rolling),pathway('brush',3,.58,rolling,.46),.17,.93)
part(105,'把刷尖放轻',brush(2,.56,.21,.81,-.11,.05),brush(3,.39,.51,.68,.32,-.12),.25,.76)
part(114,'留下右边一束',rest('brush'),pathway('brush',2,.51,ripple,.03),.3,.78,-1)

chapter(150,252,'风过羽梢','羽毛 · 鹅毛棒','feather')
const tip=(n,p,f,zone='rim',dy=.69,angle=31)=>feather('feather',n,p,f,zone,dy,angle)
const down=(n,p,f,zone='rim',dy=.74,angle=29)=>feather('goose',n,p,f,zone,dy,angle)
part(12,'上缘与耳垂',tip(4,.62,0,'rim',.83),tip(3,.48,.47,'rim',.68),.23,.94,-.7)
part(21,'一侧向内',tip(3,.7,.18,'bowl'),tip(2,.41,.71),.13,.84)
part(32,'不同时的掠过',pathway('feather',4,.77,ripple),pathway('feather',3,.66,skim,.45),.18,.91)
part(43,'右耳深入一点',tip(3,.52,.7),swab(4,.71,.22,'canal',.58,.41,.54,27,'feather'),.09,.98)
part(55,'左耳白羽',down(4,.62,.17,'rim',.72,38),tip(3,.46,.67,'bowl'),.18,.84)
part(68,'白羽从下往上',down(5,.67,.52,'roam',.82),down(4,.72,.04,'roam',.78,39),.21,.87,-.5)
part(80,'贴住耳窝慢转',down(5,.61,.14,'bowl'),down(5,.54,.53,'bowl'),.13,.97)
part(92,'从中间回到边缘',down(4,.71,.33,'rim',.58),down(3,.55,.8,'rim',.82),.24,.86)
part(102,'羽毛渐远',pathway('goose',2,.44,skim),pathway('goose',2,.43,skim,.36),.33,.8,-1)

chapter(252,372,'鲸尾初见','转身 · 尾鳍拂耳','tail')
const alone=(end,label,tail,wet,spread,gain=0)=>part(end,label,null,null,wet,spread,gain,tail)
function turn(until,dir){
  scene.steps.push({seconds:round(until-scene.at),label:dir==='away'?'转身':'回眸',turn:dir})
  scene.at=until
}
turn(1.5,'away')
alone(14,'侧身，右鳍落下',fin('right',3,.64,{path:rolling}),.23,.91)
alone(26,'顺着右耳外缘',fin('right',4,.74,{dy:.83,x:.39,angle:29}),.15,.98)
alone(37,'鳍尖缓缓压下',fin('right',4,.71,{motion:'press',dy:.53,dx:.48,x:.24}),.18,.84)
alone(48,'两道短涟漪',fin('right',3,.68,{path:ripple}),.27,.96)
alone(61,'绕到左边',fin('left',3,.7,{path:rolling}),.23,.89)
alone(72,'左耳画圈',fin('left',4,.66,{motion:'circle',dx:.56,dy:.72,x:.17,angle:39}),.19,.98)
alone(85,'放慢后稍加力',fin('left',3,.79,{path:slowArc}),.09,.94)
alone(96,'左侧低一些',fin('left',4,.65,{dy:.53,x:.23,y:-.27}),.23,.82)
alone(109,'回右耳浅拂',fin('right',4,.57,{path:skim}),.31,.92)
alone(118.5,'放低尾鳍',fin('right',2,.54,{path:rolling}),.36,.78,-1.4)
turn(120,'home')

chapter(372,504,'木纹与星光','小木槌 · 水晶棒错拍','wood',-.7)
const wood=(n,p,f,x=.33,y=.64)=>tap('wood',n,p,f,x,y)
const glass=(n,p,f,x=.36,y=.41)=>tap('glass',n,p,f,x,y,27)
part(12,'两边轻敲',wood(7,.58,.11),wood(7,.51,.61,.41,.31),.12,.86)
part(23,'耳缘上方三连音',wood(14,.66,.26,.48,.79),wood(5,.52,.38,.35,-.3),.15,.92)
part(34,'右耳回应',wood(5,.4,.44,.22,-.39),wood(13,.63,.07,.61,.64),.21,.96)
part(46,'两支木槌靠拢',wood(12,.6,.11,.18,.1),wood(11,.57,.56,.22,.26),.19,.81)
part(58,'木槌停，余音散',wood(6,.48,.83,.35,.44),rest('wood'),.27,.8,-1.2)
part(70,'先听一颗水晶',rest('wood'),glass(6,.54,.11),.29,.96,-1)
part(82,'木声垫底',wood(10,.58,.7,.14,.47),glass(8,.48,.18,.41,.01),.24,.84)
part(96,'高低相答',glass(7,.54,.08,.23,.48),wood(11,.52,.53,.38,-.42),.17,.98)
part(107,'水晶绕耳',hand('glass',3,.43,{motion:'circle',dx:.32,dy:.41}),glass(5,.42,.36),.18,.79,-1.2)
part(120,'一小串星光',glass(9,.53,.32,.31,.43),glass(7,.5,.81,.44,.64),.31,.91,-1)
part(132,'减慢到一侧',glass(4,.43,.27),rest('glass'),.34,.85,-1.5)

chapter(504,636,'掌中的潮水','水豆腐 · 高低与远近','tofu',-1)
const bag=(n,p,d,y,f,x=0)=>air('tofu','shake',n,p,d,y,f,x)
const hold=(tool,n,p,d,y,f,x=0)=>air(tool,'squeeze',n,p,d,y,f,x)
const waterPath=[[0,162,-12,22,.26],[.09,149,13,39,.31],[.17,166,-7,57,.23],[.28,149,33,69,.35],
 [.4,163,12,51,.31],[.49,158,48,35,.26],[.6,148,24,9,.29],[.71,167,56,-7,.21],[.79,157,15,-38,.34],
 [.9,162,33,-11,.28],[1,162,-12,22,.26]]
const sweepBag=(n,p,f)=>hand('tofu',n,p,{motion:'shake',path3d:waterPath,phase:f})
part(13,'远处轻晃',bag(21,.63,-31,.09,.27),bag(17,.47,-17,-.19,.62),.29,.72)
part(24,'慢慢到耳侧',bag(23,.66,18,.05,.12),bag(24,.72,23,.14,.53),.15,.91)
part(35,'左侧一高一低',sweepBag(5,.72,.03),hold('tofu',6,.45,-18,.03,.54),.09,.95)
part(45,'右侧靠近',hold('tofu',5,.43,-25,-.18,.24),bag(24,.71,42,.16,.63),.11,1)
part(58,'捏住水袋等它回弹',hold('tofu',9,.72,31,.09,.2),hold('tofu',11,.65,41,-.04,.68),.12,.84)
part(70,'两组立体波浪',sweepBag(5,.7,.29),sweepBag(6,.61,.79),.21,.87)
part(82,'在上方碎摇',bag(32,.61,9,.36,.29),bag(29,.5,26,.27,.72),.26,.93)
part(94,'贴麦左右轻压',hand('tofu',5,.44,{motion:'press',phase:.22}),hand('tofu',4,.49,{motion:'press',phase:.67}),.08,.9,-2)
part(107,'气泡从右到左',bag(27,.69,36,-.08,.16),hold('tofu',8,.55,-10,.1,.44),.14,.96)
part(120,'左右慢慢错开',bag(19,.55,-12,.18,.06),bag(23,.58,31,-.17,.54),.19,.84)
part(132,'最后几圈水纹',hold('tofu',7,.5,-22,-.11,.11),hold('tofu',6,.43,-16,.05,.72),.3,.72,-1)

chapter(636,750,'掌心的温度','搓手 · 捂耳与放开','palms',-.5)
function rub(end,label,n,p,d,y,wet,spread,gain=0){
 const h=air('palms','rub',n,p,d,y,.03)
 part(end,label,{...h},{...h},wet,spread,gain)
}
rub(13,'掌纹慢慢擦过',20,.5,-6,-.29,.12,.74)
rub(24,'在麦前加快',28,.63,7,-.12,.14,.86)
rub(35,'抬高一点，再放下',22,.71,11,.12,.08,.88)
rub(45,'贴近轻搓',24,.66,13,-.15,.11,.77)
rub(56,'缓缓停手',15,.48,-8,-.33,.19,.72)
part(68,'左右依次合拢',cover(4,.61,.19,.1),cover(4,.51,.63,-.11),.065,.98,-1)
part(80,'深浅轮换',cover(5,.65,.09),cover(3,.43,.63,.11),.1,.86)
part(92,'从右掌松开',cover(3,.43,.51,-.13),cover(5,.61,.18,.09),.087,.97)
part(103,'双手一起合拢',cover(4,.57,.25),cover(4,.54,.28),.07,.82)
part(114,'耳边留一道缝',cover(3,.47,.03),cover(3,.4,.47,-.21),.15,.9,-1)

chapter(750,882,'一圈，又一圈','棉签 · 耳廓到耳窝再到耳道','swab',.2)
part(12,'先走外轮廓',swab(5,.61,.09,'rim'),swab(4,.54,.55,'rim'),.16,.92)
part(23,'耳尖细细扫过',swab(6,.66,.31,'rim',0,.35,.88,43),swab(4,.49,.72,'rim',0,.4,.68,27),.13,.88)
part(33,'左边往里',swab(7,.61,.24,'bowl'),swab(4,.47,.69,'rim'),.09,.98)
part(45,'耳窝转小圈',swab(8,.64,.1,'bowl',0,.39,.41,25),swab(6,.56,.47,'bowl'),.1,.9)
part(56,'左耳入口',swab(8,.51,.08,'canal',.22),swab(5,.48,.63,'bowl'),.064,.99)
part(67,'左耳逐渐深入',swab(9,.56,.41,'canal',.54,.72,.61,25),rest('swab'),.04,.96)
part(77,'左耳深处放轻',swab(6,.45,.35,'canal',.79,.46,.7,22),swab(4,.36,.11,'rim'),.033,.88)
part(89,'回到入口，换右边',swab(5,.4,.41,'canal',.25),swab(8,.53,.16,'canal',.28,.69,.41,25),.076,.94)
part(100,'右耳内小幅移动',rest('swab'),swab(8,.55,.22,'canal',.69,.38,.53,28),.037,.98)
part(111,'左右不同深度',swab(7,.51,.26,'canal',.37),swab(6,.48,.62,'canal',.85,.52,.69,25),.053,.92)
part(121,'慢慢退到耳窝',swab(6,.47,.46,'bowl'),swab(5,.45,.8,'canal',.22),.09,.9)
part(132,'从耳廓滑开',swab(4,.51,.16,'rim'),swab(4,.48,.56,'rim'),.19,.83,-.6)

chapter(882,984,'细沙落下','沙包 · 香包','sand',-.9)
const shake=(tool,n,p,d,y,f)=>air(tool,'shake',n,p,d,y,f)
part(12,'沙包两侧交替',hold('sand',6,.59,3,.06,.2),hold('sand',7,.52,16,-.1,.68),.14,.86)
part(23,'一只翻面，另一只压紧',shake('sand',14,.57,-13,.1,.5),hold('sand',8,.61,31,-.12,.15),.11,.94)
part(34,'左边捏紧，右边摇',hold('sand',9,.59,14,.04,.26),shake('sand',17,.62,12,.18,.53),.17,.91)
part(46,'贴着麦克风两侧',hold('sand',10,.67,32,-.23,.11),hold('sand',11,.62,48,.05,.45),.07,.87)
part(58,'细布和干花',hold('sachet',8,.69,6,-.1,.24),hold('sand',7,.48,-8,.16,.63),.19,.83)
part(69,'香包里轻响',hold('sachet',9,.61,17,-.16,.3),hold('sachet',8,.69,11,.2,.75),.11,.95)
part(81,'一远一近',shake('sachet',15,.45,-39,.21,.37),hold('sachet',8,.66,27,.02,.15),.23,.85)
part(92,'小幅摇晃',shake('sachet',14,.54,12,.05,.14),shake('sachet',12,.44,-21,-.06,.66),.21,.79)
part(102,'慢慢静下来',hold('sachet',5,.48,-7,-.09,.3),hold('sachet',4,.52,4,.13,.69),.24,.84,-1)

chapter(984,1098,'绒雪入梦','红绵绵 · 雪绒球 · 海绵心','red',-.9)
const velvet=(n,p,f,d=11,y=.04)=>hold('red',n,p,d,y,f)
const snow=(n,p,f,y=0)=>hand('snow',n,p,{phase:f,x:.38,dy:.69,y})
part(11,'慢揉绒团',velvet(6,.62,.02,-11),velvet(5,.49,.61,17),.14,.9)
part(21,'错开掌心的力度',velvet(8,.55,.47,15,.24),velvet(8,.68,.13,11,-.26),.09,.97)
part(33,'贴近左耳',velvet(11,.71,.15,29),velvet(6,.4,.6,-29),.12,.93)
part(45,'从上方轻扫',hand('red',4,.57,{motion:'sweep',x:.4,dy:.78}),hand('red',3,.52,{motion:'sweep',phase:.5,dy:.66}),.16,.82,-.5)
part(57,'红绒与雪绒交替',hand('red',4,.48,{motion:'sweep',x:.27}),snow(4,.57,.44),.18,.9)
part(68,'白绒团绕耳',snow(4,.61,.22),snow(3,.57,.53,-.05),.22,.82)
part(78,'左右扫过耳垂',snow(5,.56,.32,-.21),snow(4,.59,.75,-.12),.12,.95)
part(90,'捏一颗海绵心',hold('heart',8,.64,24,-.17,.02),snow(3,.48,.67),.16,.91)
part(102,'两颗海绵心',hold('heart',9,.52,14,.07,.25),hold('heart',8,.69,26,.14,.66),.12,.8,-1)
part(114,'慢慢松手',hold('heart',6,.51,8,-.08,.03),hold('heart',5,.54,-17,.1,.57),.23,.8,-.8)

chapter(1098,1218,'玻璃里的海','流水线 · 樱花瓶回旋','sakura',-1)
const column=(n,p,d,f,y=.16)=>air('stream','pour',n,p,d,y,f)
const petals=(n,p,d,f,y=0)=>air('sakura','swirl',n,p,d,y,f)
part(13,'左高右低',column(4,.63,-17,.03,.29),column(3,.52,-9,.45,-.33),.17,.92)
part(26,'流向另外一端',column(5,.72,8,.19,-.26),column(5,.6,-5,.73,.29),.14,.98)
part(37,'停一停再倾斜',column(2,.59,-13,.55),column(3,.65,8,.02),.23,.93)
part(50,'靠近窄口的水珠',column(6,.69,7,.04),column(4,.6,12,.44,-.04),.08,.85)
part(61,'右耳樱花瓶',column(4,.55,-12,.37),petals(5,.7,5,.61),.2,.9)
part(73,'两束花瓣相反转动',petals(6,.69,7,.22,.25),petals(7,.66,18,.71,-.21),.22,.9)
part(84,'右耳小漩涡',petals(4,.53,-18,.33),petals(7,.68,31,.02,.18),.11,.98)
part(95,'左耳短短摇几下',shake('sakura',14,.52,11,.17,.58),petals(5,.46,-18,.82),.16,.97,-1)
part(107,'缓缓回流',petals(6,.64,17,.8),petals(6,.68,23,.36,.09),.22,.84)
part(120,'瓶中余波',petals(5,.53,-11,.27,.06),petals(4,.59,-27,.67,-.1),.3,.78,-1.2)

chapter(1218,1332,'靠近一点','轻弹舌 · 连弹舌 · 轻吻','mouth',.2)
function lips(end,label,side,tool,motion,n,p,d,y,x,wet,spread,gain=0){
 const m=hand(tool,n,p,{motion,distance:d,y,x,dy:.34,dx:.4})
 part(end,label,side<0?m:null,side>0?m:null,wet,spread,gain)
}
lips(8,'先在远一点的左侧',-1,'mouth','circle',17,.74,-12,.39,.17,.16,.72)
lips(16,'靠近左耳上缘',-1,'mouth','circle',20,.63,-3,.14,.13,.06,.93)
lips(25,'绕过耳麦到右耳',1,'mouth','circle',22,.66,-1,.08,.27,.09,.96)
lips(34,'快一点，连弹',1,'mouth','patter',33,.59,0,-.1,.05,.04,.94,-1)
lips(44,'左边一小串',-1,'mouth','patter',37,.62,-2,-.06,.29,.052,.93,-1)
lips(52,'放慢，留出换气',-1,'mouth','circle',15,.67,-6,.2,.22,.12,.85)
lips(61,'右耳轻吻',1,'kiss','press',13,.69,0,.05,.11,.074,.94)
lips(69,'两下轻声回答',1,'kiss','peck',9,.68,-1,-.05,.06,.05,.93)
lips(78,'来到左耳尖',-1,'kiss','press',14,.71,1,-.07,.1,.041,.99)
lips(87,'贴近再松开',-1,'kiss','peck',10,.6,0,.08,.02,.086,.91)
lips(96,'右耳，稍微退后',1,'kiss','press',12,.7,-6,.12,.13,.17,.89)
lips(105,'右边的慢弹舌',1,'mouth','circle',17,.55,-1,.2,.23,.08,.83)
lips(112.8,'退开之前的两小组',-1,'mouth','circle',14,.63,-9,.25,.31,.19,.72,-.8)
part(114,'回到正面',null,null,.2,.77)

chapter(1332,1452,'羽丝绕耳','睫毛刷 · 鹅毛棒与棉签','lash',-.7)
const lash=(n,p,f,z='rim',d=0)=>swab(n,p,f,z,d,.44,.67,29,'lash')
part(12,'细刷梳理外侧',lash(6,.47,.06),lash(5,.43,.61),.19,.89)
part(22,'拉近左侧的刷毛',lash(6,.54,.37,'bowl'),lash(5,.47,.11),.095,.98)
part(34,'耳窝里小小的圈',lash(8,.55,.31,'bowl'),lash(9,.5,.71,'bowl'),.075,.88)
part(43,'外圈和内圈',lash(6,.43,.46),lash(7,.47,.14,'canal',.45),.09,.93)
part(53,'一支棉签',swab(5,.51,.28,'bowl'),lash(5,.41,.72,'rim'),.14,.89)
part(63,'从外向里',swab(6,.57,.33,'canal',.47),swab(4,.54,.69,'bowl'),.08,.98)
part(74,'轻轻旋出',swab(5,.5,.12,'bowl'),swab(6,.49,.63,'canal',.44),.1,.95)
part(85,'白色绒羽',down(4,.57,.62,'rim'),swab(5,.45,.14,'bowl'),.18,.9)
part(97,'绒羽轻掠耳道口',swab(5,.59,.34,'canal',.3,.52,.68,30,'goose'),down(4,.59,.41,'rim'),.14,.89)
part(109,'内外交换',down(3,.52,.1,'rim'),down(5,.61,.58,'bowl'),.15,.93)
part(120,'长长地滑开',pathway('goose',2,.52,rolling),pathway('goose',3,.5,slowArc,.72),.25,.75)

chapter(1452,1572,'合拢双手','海绵球 · 捂耳','cover',-1.7)
const foam=(n,p,f)=>hold('sponge',n,p,23,-.05,f)
part(13,'轻捏两侧的海绵',foam(7,.57,.11),foam(8,.61,.63),.13,.89)
part(25,'让空气从孔隙流过',foam(10,.67,.4),foam(7,.54,.86),.09,.97)
part(37,'慢捏，放开',foam(6,.49,.14),foam(7,.53,.52),.17,.83)
part(49,'松软的耳罩',hand('sponge',4,.47,{motion:'press',phase:.13}),hand('sponge',5,.5,{motion:'press',phase:.73}),.082,.93)
part(61,'左右耳缓慢按压',hand('sponge',4,.57,{motion:'press',phase:.71,x:.16}),hand('sponge',4,.48,{motion:'press',phase:.18,x:.21}),.06,.87)
part(73,'掌心替换海绵',cover(4,.49,.27),cover(3,.54,.68),.092,.86)
part(84,'先右后左',cover(3,.59,.57),cover(3,.59,.83),.065,.89)
part(96,'在耳边轻轻合住',cover(3,.61,.43),cover(3,.64,.44),.04,.75)
part(108,'慢些松手',cover(3,.53,.17),cover(3,.46,.65),.08,.87)
part(120,'最后一次捂耳',cover(2,.47,.01),cover(2,.49,.07),.14,.73,-.6)

// Keep the free hand on the side facing the viewer.
chapter(1572,1692,'潮汐再来','左耳羽毛 · 右耳鲸尾','duet',-1.4)
turn(1.5,'away')
alone(14,'听右边的浪',fin('right',3,.59,{path:slowArc}),.18,.89)
part(26,'羽毛从左耳加入',tip(3,.55,.58),null,.18,.92,0,fin('right',3,.53,{path:rolling}))
part(38,'同向慢扫',tip(3,.61,.23,'roam',.67),null,.13,.81,-.6,fin('right',3,.59,{phase:.23,dy:.74,x:.3}))
part(50,'羽毛走外圈，尾鳍走内圈',tip(4,.57,.09,'rim'),null,.17,.96,-.3,fin('right',3,.64,{motion:'circle',dx:.44,dy:.59,phase:.57}))
part(61,'左右节奏渐渐错开',tip(3,.43,.66,'bowl'),null,.11,.94,-.3,fin('right',4,.54,{path:ripple}))
part(72,'羽毛从上往下，尾鳍停一停',tip(4,.58,.14,'rim',.82),null,.24,.87,0,fin('right',2,.47,{motion:'press',dy:.47}))
part(83,'左轻右重',pathway('feather',3,.39,skim),null,.22,.97,0,fin('right',3,.67,{path:slowArc}))
part(95,'右轻左重',tip(4,.59,.76,'roam'),null,.16,.96,-.3,fin('right',3,.47,{path:skim,phase:.31}))
part(107,'最后一次交错',tip(3,.45,.16,'rim'),null,.22,.88,-.7,fin('right',2,.54,{path:rolling,phase:.48}))
alone(118.4,'羽毛放下，尾尖轻触',fin('right',2,.54,{path:ripple}),.33,.78,-.7)
turn(120,'home')

chapter(1692,1800,'月落晚安','羽毛与化妆刷 · 渐弱','brush',-1.7)
part(12,'放松耳边的羽毛',tip(3,.53,.1,'bowl'),tip(3,.56,.68,'rim'),.17,.9)
part(25,'右边换一支软刷',tip(3,.47,.28),brush(3,.44,.69,.65,.32),.16,.85)
part(36,'轮到左侧刷毛',brush(3,.49,.12,.74,.1),tip(3,.49,.41,'roam'),.2,.87)
part(48,'慢慢靠近',brush(4,.5,.14,.62,.04),brush(3,.47,.62,.74,.19),.16,.81)
part(61,'刷过上下缘',pathway('brush',3,.48,slowArc),pathway('brush',3,.49,rolling,.55),.21,.82,-.5)
part(73,'把声音放轻',brush(3,.42,.21,.67,.04),brush(3,.4,.71,.62,.21),.25,.72,-.9)
part(85,'沿着耳垂',brush(3,.4,.18,.46,.15,-.32),brush(2,.43,.49,.38,.25,-.23),.27,.72,-1.4)
part(97,'再慢一些',pathway('brush',2,.38,slowArc,.12),pathway('brush',2,.39,slowArc,.72),.29,.67,-2.2)
part(108,'晚安',brush(2,.36,.11,.57,.04),brush(2,.31,.64,.49,.21),.31,.66,-3.8)

export const chapters=sets.map((s,i)=>{
  if(s.at!==s.end-s.start)throw Error('Wrong chapter length '+s.name)
  const score=parseScore({title:s.name,steps:s.steps,fadeOut:i===sets.length-1?15:1.18,end:'pause'})
  for(const cue of score.steps)for(const t of [cue.left,cue.right,cue.tail]){
    if(t?.motion&&!catalog[ids.indexOf(t.tool)].options.includes(t.motion)&&!['hold','press','circle'].includes(t.motion))
      throw Error('Invalid method '+t.tool+' '+t.motion)
  }
  return {number:i+1,start:s.start,end:s.end,name:s.name,action:s.action,focus:s.focus,score}
})
export const full=parseScore({title:'鲸眠 · '+title,steps:chapters.flatMap(s=>s.score.steps.map(t=>({...t,label:s.name+' · '+t.label}))),fadeOut:15,end:'pause'})
if(totalSeconds(full)+previewLength!==1800)throw Error('Running time mismatch')
if(import.meta.main){
  const props=new Set(full.steps.flatMap(s=>[s.left?.tool,s.right?.tool,s.tail?.tool].filter(Boolean)))
  fs.writeFileSync('examples/whale-night.json',JSON.stringify(full,null,2)+'\n')
  console.log(chapters.length,'chapters',full.steps.length,'cues',props.size,'instruments',totalSeconds(full),'s +',previewLength,'s preview')
  console.log([...props].join(' '))
}
