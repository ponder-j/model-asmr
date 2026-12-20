import fs from 'node:fs'
import path from 'node:path'
import {catalog,indexFor} from '../src/engine/catalog.ts'
const source=path.resolve(process.argv[2]||'.local/bank')
const target=path.resolve(process.argv[3]||'takes/逐件试听')
const read=file=>fs.readFileSync(file,'utf8')
const data=file=>JSON.parse(read(file))
const image=(file,type)=>'data:image/'+type+';base64,'+fs.readFileSync(file).toString('base64')
const refs=data('docs/references.json').triggers
const local=path.join(source,'measurements.json')
const measurements=data(fs.existsSync(local)?local:'docs/measurements.json')
const order=data(path.join(target,'index.json')).filter(v=>v.main)
const items=order.map(({id,name,start})=>{
  const i=indexFor(id)
  const m=catalog[i],details=refs.find(x=>x.id===id),metrics=measurements[id]
  const search=[id,name,m.group,...m.aliases??[],...metrics.takes.map(t=>t.label)].join(' ').toLowerCase()
  return {...details,...metrics,references:[...details.references,...details.supplement??[]],name,start,group:m.group,search,icon:image('src/assets/prop-'+i+'.webp','webp')}
})
const html=read('tools/listening.html').replaceAll('__LOGO__',image('public/whale.svg','svg+xml'))
  .replace('__ITEMS__',()=>JSON.stringify(items).replaceAll('<','\\u003c'))
  .replace('__TRACES__',()=>read(path.join(source,'envelopes.json')))
  .replace('__CODE__',()=>read('tools/listening-client.js'))
fs.writeFileSync(path.join(target,'试听室.html'),html)
console.log('Listening room generated for',items.length,'instruments')
