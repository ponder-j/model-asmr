import {chromium} from 'playwright'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {createHub} from '../control/hub.mjs'
import {setTimeout as wait} from 'node:timers/promises'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
import example from '../examples/whale.json' with {type:'json'}

const hub=createHub(43129)
const url=await hub.listen()
const client=new Client({name:'whale-test',version:'1'})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
const errors=[]
const rpc=async(name,args={})=>{
  const r=await client.callTool({name,arguments:args})
  if(r.isError)throw new Error(r.content[0].text)
  return name==='listen'?r.content:JSON.parse(r.content[0].text)
}
try {
  const transport=new StdioClientTransport({command:process.execPath,args:['control/mcp.mjs'],env:{...process.env,WHALE_PORT:'43129'}})
  await client.connect(transport)
  const list=(await client.listTools()).tools
  assert.equal(list.length,9)
  const {instruments}=await rpc('catalog')
  assert.equal(instruments.length,38)
  assert.ok(instruments.find(m=>m.id==='tube').paired.includes('extend'))
  assert.equal(instruments.find(m=>m.id==='swab').maxInsertionMm,10)
  console.log('stdio',list.map(t=>t.name))
  assert.equal((await rpc('observe')).connected,false)
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.on('pageerror',err=>errors.push(String(err)))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,500))})
  await page.goto(url)
  await page.waitForSelector('#wish:visible')
  assert.equal((await rpc('observe')).state.needsTap,true)
  const pre=await rpc('perform',{score:example})
  assert.ok(pre.needsTap && pre.state.score.remaining>30)
  await page.click('#play')
  await page.waitForSelector('#play.playing')
  await wait(1350)
  const first=await rpc('observe')
  console.log('Unlocked after queued score',first.state)
  assert.ok(first.state.running && first.state.tail?.side==='right')
  assert.ok(first.state.score.remaining<30.2)
  assert.ok(first.state.levelsDb[1]>-90)
  await page.screenshot({path:'.local/mcp-tail.png'})
  const seg={title:'测试轮换',steps:[{seconds:4,left:{tool:'swab',cycles:2},right:{tool:'goose',cycles:1}}]}
  let result=await rpc('perform',{score:seg,append:true})
  assert.ok(result.state.score.remaining>30)
  result=await rpc('perform',{score:seg})
  assert.ok(result.state.score.remaining<=4)
  result=await rpc('mix',{force:.48,spread:.95})
  assert.equal(result.state.settings.force,.48)
  await wait(1100)
  const body=(await rpc('observe')).state
  assert.equal(body.left.tool,'swab')
  assert.equal(body.right.tool,'goose')
  assert.equal(body.tail,null)
  console.log('Two hands',body.left,body.right)
  const take=await rpc('listen',{seconds:1})
  assert.equal(take[1].type,'audio')
  const data=Buffer.from(take[1].data,'base64')
  assert.equal(data.byteLength,192044)
  assert.ok(data.subarray(44).some(x=>x!==0))
  fs.writeFileSync('.local/monitor.wav',data)
  const rev=(await rpc('observe')).revision
  const wake=rpc('wait_for_cue',{seconds:.1,revision:rev,timeout:5})
  await page.click('#wish')
  await page.fill('#message','换左边，轻一点')
  await page.click('#wish-form button')
  const reply=await wake
  assert.equal(reply.request?.text,'换左边，轻一点')
  const paused=await rpc('transport',{action:'pause'})
  assert.equal(paused.state.running,false)
  await rpc('transport',{action:'stop'})
  result=await rpc('transport',{action:'play'})
  assert.ok(!result.state.score && result.state.running)
  await rpc('mix',{timer:1.8})
  await wait(2400)
  const end=await rpc('observe')
  assert.ok(end.state.timer===0 && !end.state.running)
  const invalid=await client.callTool({name:'perform',arguments:{score:{steps:[{left:{tool:'wood',path:[[.4,7,4,2]]},seconds:-1}]}}})
  assert.ok(invalid.isError)
  assert.equal((await fetch(url+'/api/state')).status,401)
  assert.equal((await fetch(url+'/api/state',{headers:{Origin:'https://other.example'}})).status,403)
  assert.equal((await fetch(url+'/.local/studio-43129.json')).status,404)
  assert.deepEqual(errors,[])
  console.log('MCP lifecycle, monitoring, listener input, invalid score, timer and local access tests passed.')
} finally {
  if(errors.length)console.error(errors)
  await browser.close()
  await client.close()
  hub.close()
}
