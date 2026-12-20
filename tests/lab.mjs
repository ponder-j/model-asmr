import {chromium} from 'playwright'
import {strict as assert} from 'node:assert'
import {createHash} from 'node:crypto'
import {mkdirSync,readFileSync} from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
const file=path.resolve(process.argv[2]||'.local/lab/index.html')
const full=process.argv.includes('--full')
const ref=JSON.parse(readFileSync('proof/sources.json','utf8'))
const dir='.local/lab-check'
mkdirSync(dir,{recursive:true})
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',args:['--disable-gpu','--mute-audio'],headless:true})
try{
  const p=await b.newPage({viewport:{width:1440,height:920}})
  const errors=[],external=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,250))})
  p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))external.push(r.url())})
  await p.goto(pathToFileURL(file).href)
  await p.waitForFunction(()=>document.querySelector('#result').dataset.ok||!document.querySelector('#error').hidden)
  const note=async()=>p.locator('#error').textContent()
  console.log('Clip',await p.locator('#result').textContent(),await note())
  assert.equal(await p.locator('#brush-sha').textContent(),ref.first11Seconds)
  const clip=p.waitForEvent('download')
  await p.locator('#save-brush').click()
  const downloaded=readFileSync(await (await clip).path())
  assert.equal(downloaded.length,528000*8+44)
  assert.equal(createHash('sha256').update(downloaded.subarray(44)).digest('hex'),ref.first11Seconds)
  for(const [width,height] of [[1440,920],[390,844],[320,650],[768,940]]){
    await p.setViewportSize({width,height})
    for(const key of ['intro','tap','full']){
      await p.locator('[data-page='+key+']').click()
      if(key==='intro'||key==='tap'){
        const button=p.locator(key==='intro'?'#play-intro':'#play-pair')
        await button.click()
        assert.equal(await button.textContent(),'停止')
        await button.click()
        assert.notEqual(await button.textContent(),'停止')
      }
      await p.waitForTimeout(90)
      const leak=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
      assert.ok(leak<2,'horizontal overflow '+width+' '+key+': '+leak)
      if(width>350)await p.screenshot({path:path.join(dir,key+'-'+width+'.jpg'),type:'jpeg',quality:92,fullPage:true})
    }
  }
  await p.locator('[data-page=tap]').click()
  const before=await p.locator('#decay').textContent()
  console.log('Comparison',await p.locator('#pair-result').textContent(),before)
  await p.locator('#loss').focus()
  await p.keyboard.press('End')
  await p.waitForFunction(s=>document.querySelector('#decay').textContent!==s,before)
  await p.locator('#restore').click()
  await p.waitForFunction(s=>document.querySelector('#decay').textContent===s,before)
  await p.locator('[data-page=full]').click()
  await p.locator('#verify').click()
  await p.waitForFunction(()=>document.querySelector('#total').value>10000)
  await p.locator('#verify').click()
  assert.match(await p.locator('#full-state').textContent(),/已停止|已暂停/)
  if(full){
    await p.locator('#verify').click()
    await p.waitForFunction(()=>!document.querySelector('#error').hidden||document.querySelector('#full-state').textContent.includes('完成 84,672,000'),null,{timeout:1200000})
    console.log('Full render',await p.locator('#full-state').textContent(),await note())
    assert.equal(await p.locator('output.ok,output.quantized').count(),15)
    await p.screenshot({path:path.join(dir,'verified.jpg'),type:'jpeg',quality:92,fullPage:true})
  }
  assert.deepEqual(external,[])
  assert.deepEqual(errors,[])
  assert.equal(await note(),'')
  console.log('Offline audio proof, PCM, modal controls and four layouts passed')
}finally{await b.close()}
