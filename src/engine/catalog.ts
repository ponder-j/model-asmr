// One data source for the menu, the worklet, CLI, MCP and the renderer.
// basis selects one of the six measured contact footprints. New entries
// can reuse a visual and mechanism while supplying their own coefficients.
export type Category='特色'|'轻扫'|'按揉'|'敲击'|'颗粒'|'水声'|'口腔音'
export type Texture='plain'|'fluke'|'felt'|'foam'|'sand'|'teeth'|'tear'|'paper'|'water'|'pops'|'stick'|'shell'|'mouth'|'seal'|'lips'|'palm'|'ribs'|'shaker'|'spines'
export const motions={
  sweep:'轻扫',circle:'打圈',press:'贴麦',tap:'轻叩',hold:'停留',
  shake:'摇晃',squeeze:'挤压',pour:'倾倒',swirl:'回旋',stir:'搅拌',peel:'剥离',
  riffle:'拨牌',rake:'拨片',pinch:'捏单根',twist:'拧一束',extend:'拉伸',crush:'揉捏',rub:'搓动',scrape:'刮擦',pierce:'戳刺',
  patter:'连弹舌',peck:'双吻'
} as const
export type Motion=keyof typeof motions
export type Zone='roam'|'rim'|'bowl'|'canal'
const uses:Record<string,Motion[]>={
  mouth:['circle','patter'],kiss:['press','peck'],
  tofu:['shake','squeeze','press'],sakura:['swirl','shake','tap'],stream:['pour','swirl'],
  sand:['squeeze','shake'],sachet:['squeeze','shake'],soup:['stir','shake'],
  straw:['pinch','twist','circle'],stick:['rake','tap'],cards:['riffle','tap'],tape:['peel','crush'],tube:['extend','shake'],
  candy:['pour','shake'],cone:['scrape','tap','sweep'],crinkle:['crush','squeeze','tap'],
  ridge:['scrape','tap'],palms:['rub'],heart:['squeeze','press'],pin:['pierce','press'],
  goo:['squeeze','extend'],spikes:['circle','squeeze'],sponge:['press','squeeze'],
  red:['squeeze','sweep'],wipe:['sweep','squeeze'],glass:['tap','circle']
}
const air=new Set<Motion>(['shake','squeeze','pour','swirl','stir','peel','riffle','rake','pinch','twist','extend','crush','rub','scrape','pierce'])
export const isAir=(action:Motion)=>air.has(action)
// A single shared prop is present only while both tracks request the
// same two-handed gesture. A lone track retains its one-hand version.
export const twoHanded:Partial<Record<Motion,boolean>>={
  peel:true,extend:true,stir:true,riffle:true,rake:true,pinch:true,twist:true,scrape:true,pierce:true,rub:true
}
export const sharedGrip=(id:string,motion:Motion)=>!!twoHanded[motion]||motion==='pour'&&id==='candy'
const pace:Partial<Record<Motion,number>>={
  shake:2.47,swirl:.74,pour:.43,squeeze:.74,press:.5,peel:.48,riffle:.69,rake:1.28,
  pinch:.94,twist:.69,extend:.51,stir:.84,crush:1.02,rub:2.46,scrape:1.13,pierce:.83,tap:1
}
export function cadence(id:string,action:Motion){
  if(id==='mouth')return action==='patter'?4.26:2.51
  if(id==='kiss')return action==='peck'?1.21:1.52
  if(id==='lick')return 1.18
  if(id==='hollow')return .69
  if(id==='sakura'&&action==='swirl')return .51
  return pace[action]??.41
}
export function motionName(id:string,action:Motion) {
  if(id==='mouth'&&action==='circle')return '轻弹舌'
  if(id==='kiss'&&action==='press')return '轻吻'
  return motions[action]
}
export const earTools=['swab','goose','feather','spoon','straw','lash','stick']
export const depthLimit:Record<string,number>={swab:1,goose:.8,feather:.48,spoon:.34,straw:.54,lash:.41,stick:.24}
export const areas={roam:'巡游',rim:'耳廓',bowl:'耳窝',canal:'耳道'}
export type Player='hand'|'tail'|'mouth'|'palm'
export type Tuning={
  trim?:number, tempo?:number, tuning?:number, decay?:number, grain?:number, air?:number,
  rub?:number, strike?:number, k?:number, press?:number, mass?:number, mu?:number, pulse?:number,
  rate?:number, damping?:number, hand?:number, tone?:number, gain?:number, density?:number,
  action?:Motion, player?:Player, visual?:string, stem?:number, aliases?:string[]
}
export interface Instrument extends Tuning {
  options:Motion[],id:string,name:string,group:Category,hint:string,basis:number,texture:Texture,action:Motion,
  visual:string,player:Player,tint:number
}

function item(id:string,name:string,group:Category,hint:string,basis:number,texture:Texture,tint:number,t:Tuning={}):Instrument {
  const basisAction=t.action??(['sweep','sweep','circle','press','tap','tap'] as Motion[])[basis]
  const options=uses[id]??[basisAction]
  return {id,name,group,hint,trim:trimDb[id]?.[options[0]]??0,basis,texture,tint,player:'hand',visual:id,
    ...t,options,action:options[0]}
}

// Per-technique gain in dB, on a 16 s trial with the default mix. The
// rim and free-field gestures of the same tool may differ by many dB.
export const trimDb:Record<string,Partial<Record<Motion,number>>>={
  brush:{sweep:-2.9},
  feather:{sweep:0.7},
  swab:{circle:2.1},
  sponge:{press:7.3,squeeze:5.3},
  wood:{tap:2.4},
  glass:{tap:5.6,circle:12},
  tail:{sweep:0.4},
  goose:{sweep:4.5},
  lash:{circle:-1.6},
  snow:{sweep:0.3},
  red:{squeeze:2.1,sweep:-0.6},
  wipe:{sweep:10.6,squeeze:7.3},
  pin:{pierce:8.1,press:-0.2},
  heart:{squeeze:1.2,press:5.2},
  spikes:{circle:0.2,squeeze:6},
  palms:{rub:1.3},
  cover:{press:17},
  cone:{scrape:11.2,tap:12.5,sweep:0.3},
  tape:{peel:0.85,crush:1.8},
  sand:{squeeze:3.6,shake:10.2},
  sachet:{squeeze:0,shake:5.2},
  cards:{riffle:10.1,tap:5},
  tube:{extend:6.35,shake:6.5},
  ridge:{scrape:7.7,tap:13.2},
  crinkle:{crush:5.4,squeeze:9.2,tap:19.3},
  spoon:{tap:10.7},
  straw:{pinch:7.7,twist:2.4,circle:-3.1},
  stick:{rake:4.3,tap:6.4},
  soup:{stir:2.6,shake:-1},
  tofu:{shake:-0.35,squeeze:0,press:4},
  stream:{pour:10.4,swirl:14.2},
  sakura:{swirl:6.4,shake:8.9,tap:1.1},
  goo:{squeeze:15.2,extend:14.8},
  candy:{pour:7.7,shake:3.5},
  mouth:{circle:6.9,patter:3.4},
  hollow:{press:5},
  lick:{circle:7.5},
  kiss:{press:8.4,peck:7.2}
}

export const catalog:Instrument[]=[
  item('brush','化妆刷','轻扫','软毛沿耳缘来回扫过',0,'plain',0xffa7bc,{aliases:['绒毛刷','毛刷']}),
  item('feather','羽毛','轻扫','轻盈的羽枝拂过耳尖',1,'plain',0x8fddff),
  item('swab','棉签','轻扫','贴近耳窝缓慢画圈',2,'plain',0xeadfff),
  item('sponge','海绵球','按揉','海绵孔隙缓缓回弹',3,'plain',0xffbd5e),
  item('wood','小木槌','敲击','低沉短促的木质敲击',4,'plain',0xc77b45,{pulse:.267,strike:.63,aliases:['木槌']}),
  item('glass','水晶棒','敲击','清亮的玻璃余振',5,'plain',0xc6a1ff,{pulse:.126,strike:.48}),
  item('tail','鲸尾','特色','双叶尾鳍贴耳轻拍、滑过',0,'fluke',0x6699ff,
    {player:'tail',mass:.048,k:.045,damping:.00145,hand:.116,mu:.57,grain:.129,air:1810,rate:9.6,press:6.6,rub:.96,strike:.134,pulse:3.2,tempo:.77,tuning:.78,tone:118,gain:.022,aliases:['大肥鱼的尾巴','尾巴','尾鳍','鱼尾']}),
  item('goose','鹅毛棒','轻扫','一簇柔韧的白绒羽丝',1,'felt',0xfff1e1,
    {tempo:.77,grain:.032,air:5510,rate:32,k:.011,rub:1.51,stem:68,tone:761,gain:.009}),
  item('lash','睫毛刷','轻扫','短硬螺旋刷毛细刮',2,'teeth',0xad77ab,
    {tempo:1.03,air:5410,grain:.039,rate:12,mu:.36,rub:.81,stem:70,density:1.4,tone:1970,gain:.019}),
  item('snow','雪绒球','轻扫','细绒慢滚，毛尖聚散',0,'felt',0xdce6ff,
    {tempo:.74,mu:.34,air:2530,grain:.082,rate:52,rub:1.53,k:.019,stem:61,tone:345,gain:.007}),
  item('red','红绵绵','按揉','厚绒布团的闷擦与轻按',3,'felt',0xe6436e,
    {air:1210,grain:.11,k:.022,rate:21.4,mu:.52,rub:1.66,tempo:.85,tone:220,gain:.012,stem:55,aliases:['红棉棉']}),
  item('wipe','海绵擦','按揉','宽面海绵连贯擦拭',0,'foam',0x78d6c2,
    {k:.05,grain:.109,rate:17,air:2170,tempo:1.13,mu:.69,press:5.9,rub:1.04,stem:53,tone:461,gain:.014}),
  item('pin','海绵针','按揉','细针穿过泡孔的轻微噼啪',3,'spines',0xffbdcf,
    {k:.038,grain:.053,rate:3,air:3210,rub:.65,tempo:1.32,density:1.87,tone:1420,gain:.028,stem:68}),
  item('heart','海绵心','按揉','柔软心形泡棉收缩、释压',3,'foam',0xff92aa,
    {grain:.197,air:1920,k:.018,mu:.64,rate:12,tempo:.69,rub:1.28,tone:358,gain:.019,stem:55}),
  item('spikes','刺刺球','按揉','软刺挨个弹开',3,'spines',0x99efc9,
    {action:'circle',tempo:1.16,grain:.107,k:.049,press:7.9,rub:.58,rate:3.6,tone:585,density:.38,gain:.075,stem:56}),
  item('palms','搓手','按揉','掌纹摩擦的细暖沙声',0,'palm',0xffcdb9,
    {player:'palm',tempo:1.48,air:2580,mu:.66,rate:43,grain:.058,k:.038,rub:.89,tone:624,gain:.01}),
  item('cover','捂耳','按揉','手掌合拢、放开时的气压变化',3,'seal',0xf1b3b0,
    {player:'palm',tempo:.63,air:680,grain:.19,mu:.43,rub:1.38,rate:5,tone:105,gain:.062}),
  item('cone','松塔','颗粒','逐片拨动松鳞，也可轻敲耳廓',0,'teeth',0xb77344,
    {k:.134,press:3.5,grain:.136,air:3390,mu:.46,rub:.71,tempo:.72,tone:950,gain:.091,density:.33,stem:57}),
  item('tape','宽胶带','颗粒','黏层逐段剥离的脆响',0,'tear',0xe8c595,
    {grain:.05,rate:6,air:5350,tempo:.62,rub:.43,press:5.8,tone:2140,gain:.064,density:4.9,stem:54}),
  item('sand','沙包','颗粒','捏紧再松开，细沙在布袋里滑落',3,'sand',0xd4a076,
    {action:'circle',mass:.04,rate:7,tempo:1.23,rub:.52,mu:.48,tone:2420,density:8,gain:.029,stem:53}),
  item('sachet','香包','颗粒','细布与干花轻轻翻动',3,'shaker',0xb498ee,
    {action:'circle',tempo:.97,rub:.74,rate:14,k:.021,air:3620,tone:1250,density:2.3,gain:.039,stem:57}),
  item('cards','卡牌','颗粒','纸牌边缘依次弹开',0,'paper',0x607bc7,
    {k:.074,grain:.103,air:4210,rate:7,tempo:.66,rub:.48,tone:1140,density:.86,gain:.099,stem:55}),
  item('tube','伸缩管','颗粒','折纹伸缩，管腔回响',0,'ribs',0x8be6d8,
    {mass:.025,k:.076,rate:6,grain:.14,air:1940,tempo:.73,rub:.41,tone:558,density:.38,gain:.16,stem:69}),
  item('ridge','刮刮板','颗粒','细密沟槽连续刮擦',0,'teeth',0xecb582,
    {mass:.016,mu:.34,k:.14,press:4.2,rate:10,grain:.09,air:4620,tempo:.83,rub:.65,tone:1670,density:.89,gain:.066,stem:54}),
  item('crinkle','响纸球','颗粒','折痕受力屈曲、弹回',3,'paper',0xbecdfa,
    {rate:9,grain:.065,air:5280,k:.048,press:7.1,tempo:.84,rub:.38,tone:2390,density:2.26,gain:.086,stem:59}),
  item('spoon','木勺','敲击','木勺背贴近上耳缘，成对轻扣',4,'shell',0xd1975d,
    {mass:.012,strike:.86,pulse:1.05,rub:.54,tempo:.82,tone:443,gain:.11,stem:73}),
  item('straw','麦杆','轻扫','空心麦秆捏压、整束扭转或耳边打圈',2,'ribs',0xe7bb65,
    {k:.065,tempo:.85,air:4010,rate:8,grain:.046,rub:.93,tone:974,density:.18,gain:.043,stem:77,aliases:['麦秆','麦秆吸管','麦杆吸管']}),
  item('stick','雪糕棍','敲击','拨过成束薄木片，也能取单片轻敲',4,'shell',0xf2ca90,
    {mass:.011,strike:.58,pulse:.25,tempo:1.17,tone:737,gain:.074,stem:69}),
  item('soup','木头汤','敲击','木勺搅动木珠，滚落碰撞',3,'shaker',0xbd7d4b,
    {action:'circle',tempo:1.18,mass:.032,grain:.152,air:1230,rub:.28,k:.054,press:6.7,tone:536,density:.39,gain:.13,stem:62}),
  item('tofu','水豆腐','水声','握住软水袋，摇出流动的水声',3,'water',0x9de3f3,
    {tempo:.84,k:.024,mu:.33,air:1580,rate:4,rub:.49,tone:387,density:1.04,gain:.157,stem:55}),
  item('stream','流水线','水声','翻转水沙漏，细流从窄颈穿过',1,'water',0x81daff,
    {tempo:.58,air:3410,grain:.036,rate:18,rub:.85,tone:924,density:3.1,gain:.063,stem:67}),
  item('sakura','樱花瓶','水声','转动瓶颈，听花瓣间冒出成串低泡',3,'water',0xf79cc6,
    {action:'circle',tempo:1.14,mass:.045,grain:.146,k:.046,rate:6,rub:.37,tone:672,density:1.19,gain:.118,stem:63}),
  item('goo','粘稠音','水声','黏液拉伸，细泡破裂',3,'stick',0xba9cf5,
    {tempo:.77,grain:.096,rate:5,rub:.43,mu:.96,tone:441,density:1.06,gain:.168,stem:58,aliases:['黏稠音']}),
  item('candy','跳跳糖','颗粒','洒在湿海绵上，糖粒陆续爆开',3,'pops',0xffc180,
    {tempo:.97,rub:.18,rate:3,tone:2910,density:1.25,gain:.182,stem:60}),
  item('mouth','口腔音','口腔音','舌尖轻弹、唇音与气流交替',2,'mouth',0xffb4c5,
    {player:'mouth',tempo:.81,rub:.37,rate:4,tone:820,density:.52,gain:.176,aliases:['口腔音所有','弹舌','唇音']}),
  item('hollow','黑洞','口腔音','低沉的贴耳封闭腔共鸣',3,'seal',0x9495ec,
    {player:'mouth',tempo:.66,air:910,rate:8,grain:.144,rub:.71,tone:189,density:.44,gain:.137}),
  item('lick','舔耳','口腔音','湿润表面的短促滑动与气泡',2,'stick',0xffacbf,
    {player:'mouth',tempo:.64,grain:.08,air:1800,rub:.59,tone:716,density:1.23,gain:.156}),
  item('kiss','亲亲','口腔音','轻柔的闭唇释压声',3,'lips',0xff859d,
    {player:'mouth',tempo:1.21,k:.052,rub:.21,rate:2,tone:655,density:.12,gain:.214})
]
export const ids=catalog.map(x=>x.id)
export const TAIL=ids.indexOf('tail')
export function indexFor(name:string) {
  return catalog.findIndex(x=>x.id===name || x.name===name || x.aliases?.includes(name))
}
