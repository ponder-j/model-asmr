// Build a self-contained file for readers with no web server or audio files.
// The numerical inputs stay as individual files in the source repository.
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const root=process.argv[2]||'.local/lab'
const read=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n')
const base=file=>readFileSync(file).toString('base64')
const packed=await build({entryPoints:['lab/solve.mjs'],target:'es2022',format:'iife',platform:'browser',bundle:true,minify:false,write:false})
const input={files:{score:base('examples/whale-night.json'),ear:base('src/assets/contact.bin'),hrir:base('src/assets/ku100.bin')},
  reference:JSON.parse(read('proof/sources.json')),portable:JSON.parse(read('proof/pcm16.json'))}
const blocks={STYLE:read('lab/lab.css'),BRAND:read('public/whale.svg'),SOLVE:packed.outputFiles[0].text,
  DATA:JSON.stringify(input),CLIENT:read('lab/listen.mjs'),NOTICE:(read('public/NOTICE.txt').trimEnd()+'\n').replaceAll('&','&amp;').replaceAll('<','&lt;')}
const html=read('lab/lab.html').replace(/<!--([A-Z]+)-->/g,(_,key)=>{
  if(!Object.hasOwn(blocks,key))throw Error(key)
  return blocks[key]
})
mkdirSync(root,{recursive:true})
const file=join(root,'index.html')
writeFileSync(file,html)
console.log('Open the offline audio lab:',file)
