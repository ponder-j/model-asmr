// Build a local review page. This code does not access creator accounts,
// upload a file or publish anything.
import fs from 'node:fs'
import {join} from 'node:path'
import {all,release,movie,preview,mmss,solo,hands,focusPieces} from './edition.mjs'
if(!solo&&!process.argv.includes('--review'))throw Error('Expected the review edition')
const focused=hands?'重点审看-捂耳与换手-30秒.mp4':solo?'重点审看-鲸尾独奏-2分钟.mp4':'重点审看-搓手捂耳与口腔音-30秒.mp4'
const text=fs.readFileSync(join(release,'今夜有鲸-B站标题与简介.txt'),'utf8').replace(/^\ufeff/,'').replaceAll('\r\n','\n').trim()
const [title,...lines]=text.split('\n')
const description=lines.join('\n').trim()
const tags=['ASMR','助眠','双耳','物理建模','虚拟主播','大肥鱼','水豆腐','化妆刷','鲸尾','程序合成']
const stamp=all.map(c=>mmss(c.start)+' '+c.name+' · '+c.action).join('\r\n')
fs.writeFileSync(join(release,'今夜有鲸-章节时间轴.txt'),'\ufeff'+stamp+'\r\n')
const json=x=>JSON.stringify(x).replaceAll('<','\\u003c')
const files=[preview,focused,movie]
const timeline=focusPieces.map(([chapter,t,seconds])=>[all[chapter].start+t,seconds])
const stampFile=join(release,'今夜有鲸-送审文件校验.json')
const identity=fs.existsSync(stampFile)?JSON.parse(fs.readFileSync(stampFile,'utf8')).files?.video:null
if(identity&&(identity.filename!==movie||identity.bytes!==fs.statSync(join(release,movie)).size))
  throw Error('Review page and full movie have different identities')
const page=fs.readFileSync('tools/night/submission.html','utf8')
  .replace('<!--BRAND-->',fs.readFileSync('public/whale.svg','utf8'))
  .replace('本地送审版',hands?'手部修订版':solo?'鲸尾独奏版':'本地送审版')
  .replace('今夜有鲸 · 投稿审片',hands?'今夜有鲸 · 手部修订版审片':solo?'今夜有鲸 · 鲸尾独奏版审片':'今夜有鲸 · 投稿审片')
  .replace('重点 00:30',hands?'手部 00:30':solo?'鲸尾 02:00':'重点 00:30')
  .replace('00:28 听隔空轻吻。',solo?'00:28 听隔空轻吻，00:32 看尾鳍绕左耳。':'00:28 听隔空轻吻。')
  .replace('<!--TAIL-->',hands?'<a href="重点审看-鲸尾独奏-2分钟.mp4">两分钟鲸尾独奏</a>':'')
  .replace('/*PARAMS*/',json({solo,hands,files,timeline,identity,title,description,tags,chapters:all.map(({name,action,start,end})=>({name,action,start,end}))}))
fs.writeFileSync(join(release,'开始审片.html'),page)
console.log('Prepared local review:',title,all.length,'chapters',description.length,'characters')
