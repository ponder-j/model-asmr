import fs from 'node:fs'
import path from 'node:path'
const base='dist'
let page=fs.readFileSync(path.join(base,'index.html'),'utf8')
const mime={'.bin':'application/octet-stream','.webp':'image/webp','.woff2':'font/woff2','.svg':'image/svg+xml'}
function asset(p) {
  const ext=path.extname(p)
  if(!mime[ext])throw new Error('unhandled asset '+p)
  return 'data:'+mime[ext]+';base64,'+fs.readFileSync(path.join(base,p)).toString('base64')
}
page=page.replace(/<script type="module" crossorigin src="\.\/(.*?)"><\/script>/,(_m,filename)=>{
  let js=fs.readFileSync(path.join(base,filename),'utf8')
  js=js.replace(/new URL\([`'"]([^'"`]+)[`'"],\s*import.meta.url\).href/g,(_m,name)=>JSON.stringify(asset(path.join('assets',name))))
  js=js.replace(/<\/script/gi,'<\\/script')
  return '<script type="module">'+js+'</script>'
})
page=page.replace(/<link rel="stylesheet" crossorigin href="\.\/(.*?)">/,(_m,filename)=>{
  const css=fs.readFileSync(path.join(base,filename),'utf8').replace(/url\((?:['"])?(?:\.\/)?([\w.-]+\.woff2)(?:['"])?\)/g,(_m,n)=>'url('+asset(path.join('assets',n))+')')
  return '<style>'+css+'</style>'
}).replace('href="./whale.svg"','href="'+asset('whale.svg')+'"')
if(page.includes('src="./assets/') || page.includes('.bin`,import.meta.url'))throw new Error('Assets were not inlined')
const notices=fs.readFileSync(path.join(base,'NOTICE.txt'),'utf8').replaceAll('--','—')
page=page.replace('</html>','<!--\n'+notices+'\n-->\n</html>')
fs.writeFileSync('鲸眠-离线版.html',page)
console.log('Portable HTML • '+(Buffer.byteLength(page)/1e6).toFixed(2)+' MB')
