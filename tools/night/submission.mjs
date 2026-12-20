// Build a local review page. This code does not access creator accounts,
// upload a file or publish anything.
import fs from 'node:fs'
import {join} from 'node:path'
import {all,release,movie,preview,mmss,solo} from './edition.mjs'
if(!solo&&!process.argv.includes('--review'))throw Error('Expected the review edition')
const focused=solo?'重点审看-鲸尾独奏-2分钟.mp4':'重点审看-搓手捂耳与口腔音-30秒.mp4'
const text=fs.readFileSync(join(release,'今夜有鲸-B站标题与简介.txt'),'utf8').replace(/^\ufeff/,'').replaceAll('\r\n','\n').trim()
const [title,...lines]=text.split('\n')
const description=lines.join('\n').trim()
const tags=['ASMR','助眠','双耳','物理建模','虚拟主播','大肥鱼','水豆腐','化妆刷','鲸尾','程序合成']
const stamp=all.map(c=>mmss(c.start)+' '+c.name+' · '+c.action).join('\r\n')
fs.writeFileSync(join(release,'今夜有鲸-章节时间轴.txt'),'\ufeff'+stamp+'\r\n')
const json=x=>JSON.stringify(x).replaceAll('<','\\u003c')
const files=[preview,focused,movie]
const page=fs.readFileSync('tools/night/submission.html','utf8')
  .replace('<!--BRAND-->',fs.readFileSync('public/whale.svg','utf8'))
  .replace('本地送审版',solo?'鲸尾独奏版':'本地送审版')
  .replace('今夜有鲸 · 投稿审片',solo?'今夜有鲸 · 鲸尾独奏版审片':'今夜有鲸 · 投稿审片')
  .replace('重点 00:30',solo?'鲸尾 02:00':'重点 00:30')
  .replace('00:28 听隔空轻吻。',solo?'00:28 听隔空轻吻，00:32 看尾鳍绕左耳。':'00:28 听隔空轻吻。')
  .replace('/*PARAMS*/',json({solo,files,title,description,tags,chapters:all.map(({name,action,start,end})=>({name,action,start,end}))}))
fs.writeFileSync(join(release,'开始审片.html'),page)
console.log('Prepared local review:',title,all.length,'chapters',description.length,'characters')
