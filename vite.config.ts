import { defineConfig } from 'vite'
import { build } from 'esbuild'
import path from 'node:path'

export default defineConfig({
  base:'./',
  plugins:[{
    name:'worklet-code',
    enforce:'pre',
    async load(id) {
      if(!id.endsWith('?processor')) return
      const entry=id.slice(0,-10)
      const pack=await build({entryPoints:[entry],target:'es2022',format:'iife',platform:'browser',metafile:true,write:false,bundle:true,minify:true})
      for(const file of Object.keys(pack.metafile.inputs)) this.addWatchFile(path.resolve(file))
      return 'export default '+JSON.stringify(pack.outputFiles[0].text)
    }
  }],
  server:{host:'127.0.0.1',port:43125,watch:{ignored:['**/.local/**','**/takes/**','**/docs/**']}},
  build:{target:'es2022',assetsInlineLimit:0,chunkSizeWarningLimit:1000}
})
