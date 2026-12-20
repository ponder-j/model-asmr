// Check what the audience sees, not just the score generator. This is an
// isolated, silent renderer; the listener's session is never connected.
import {createServer} from 'vite'
import {mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {createStudio} from '../tools/render.mjs'
import {TAIL} from '../src/engine/catalog.ts'
import {parseScore} from '../control/schema.mjs'
import {chapters} from '../tools/night/show.mjs'

const server=await createServer({server:{port:43287,host:'127.0.0.1',strictPort:true,hmr:false,open:false,watch:null},logLevel:'error'})
await server.listen()
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-gpu-compositing']})
try{
  mkdirSync('.local/tail-rest',{recursive:true})
  const page=await browser.newPage({viewport:{width:1366,height:768}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForFunction(()=>!!window.stage)
  await page.evaluate(()=>{stage.renderer.setAnimationLoop(null);stage.pausedMotion=true})
  const manual=createStudio({tool:TAIL,mode:'touch'})
  manual.send({type:'gesture',index:0,data:{u:5,v:12,gap:-1,strength:.68}})
  const old=createStudio()
  old.send({type:'score',score:parseScore({steps:[
    {seconds:2,tail:{side:'right',cycles:1},left:{tool:'feather',cycles:3}},
    {seconds:2,tail:{side:'left',cycles:1},right:{tool:'brush',cycles:2}},
    {seconds:2,left:{tool:'swab',cycles:2}}
  ]}),append:false})
  const auto=createStudio({tool:TAIL})
  const cases=[]
  const tick=(s,t)=>{s.render(new Float32Array(48000*t),new Float32Array(48000*t));return s.frame()}
  for(const s of [manual,auto])cases.push(tick(s,1))
  cases.push(tick(old,1),tick(old,2))
  const returned=tick(old,2)
  assert.deepEqual(returned.visible,[true,false])
  for(const num of [3,14]){
    const s=createStudio()
    s.send({type:'score',score:chapters[num-1].score,append:false})
    cases.push(tick(s,2))
  }
  for(const f of cases){
    assert.ok(f.tail)
    assert.deepEqual(f.visible,[false,false])
    for(const actor of f.trace.sources.slice(0,2)){
      assert.equal(actor.rms,0)
      assert.equal(actor.friction,0)
    }
  }
  for(const [width,height] of [[1366,768],[390,844]]){
    await page.setViewportSize({width,height})
    for(const f of [...cases,returned]){
      const status=await page.evaluate(f=>{
        player.frame=f
        controls.update(f)
        stage.draw(stage.previous+33)
        return {seated:stage.actress.back.visible,fin:stage.fluke.root.visible,prop:stage.tandem.root.visible,
          arms:stage.hands.map(h=>h.root.visible||h.hand.object.visible),
          sleeve:stage.actress.rear.material.uniforms.hands.value.toArray(),
          highlighted:Array.from(document.querySelectorAll('[data-tool][aria-pressed=true]'),b=>+b.dataset.tool)}
      },f)
      if(f.tail) {
        assert.ok(status.fin&&status.seated&&!status.prop)
        assert.deepEqual(status.arms,[false,false])
        assert.deepEqual(status.sleeve,[0,0])
        if(f.score)assert.deepEqual(status.highlighted,[TAIL])
        if(f===cases[2]||f===cases[3])await page.screenshot({path:'.local/tail-rest/'+width+'-'+(f.tail.side<0?'left':'right')+'.jpg',quality:93})
      }else{
        assert.deepEqual(status.arms,[true,false])
        assert.ok(!status.seated&&!status.fin)
      }
    }
  }
  assert.deepEqual(errors,[])
  console.log('Tail rest and front-facing recovery passed on desktop and mobile')
}finally{await browser.close();await server.close()}
