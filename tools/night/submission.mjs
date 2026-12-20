// Build a local review page. This code does not access creator accounts,
// upload a file or publish anything.
import fs from 'node:fs'
import {join} from 'node:path'
import {all,release,movie,preview,mmss} from './edition.mjs'
if(!process.argv.includes('--review'))throw Error('Expected the review edition')
const focused='重点审看-搓手捂耳与口腔音-30秒.mp4'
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
  .replace('/*PARAMS*/',json({files,title,description,tags,chapters:all.map(({name,action,start,end})=>({name,action,start,end}))}))
fs.writeFileSync(join(release,'开始审片.html'),page)
console.log('Prepared local review:',title,all.length,'chapters',description.length,'characters')
