import {chromium} from 'playwright'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {createHub} from '../control/hub.mjs'
import path from 'node:path'
import fs from 'node:fs'
const hub=createHub(43137)
const url=await hub.listen()
const run=async (...args)=>JSON.parse((await promisify(execFile)(process.execPath,['whale.mjs',...args],{env:{...process.env,WHALE_PORT:'43137'},windowsHide:true})).stdout)
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'msedge',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
  const errors=[]
  const p=await browser.newPage({viewport:{width:1440,height:900}})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,150))})
  p.setDefaultTimeout(7200)
  await p.goto(url)
  await p.waitForSelector('#wish:visible')
  await p.click('#play')
  await p.waitForSelector('#play.playing')
  await run('cue','left','棉签','9','6','.6','--zone','canal','--depth','.5')
  await delay(980)
  const a=(await run('status')).state
  console.log(a.left)
  assert.equal(a.right,null)
  assert.equal(a.left.zone,'canal')
  assert.ok(Math.abs(a.left.insertionMm-5)<.12)
  await run('cue','right','水豆腐','8','18','.65','--motion','shake','--distance','40')
  await delay(930)
  const b=(await run('status')).state
  console.log(b.right)
  assert.equal(b.left,null)
  assert.equal(b.right.technique,'shake')
  assert.ok(b.right.air&&b.right.forceN===0&&b.right.motionEnergy>.01)
  const c=await run('append','examples/whale.json')
  assert.ok(c.state.score.remaining>30)
  await run('pause')
  await run('stop')
  const off=await run('status')
  assert.ok(!off.state.running&&!off.state.score)
  const take=await run('listen','1','--out','.local/cli-'+Date.now()+'.wav')
  assert.equal(fs.statSync(take.file).size,192044)
  await p.click('[data-tool="2"]')
  await p.click('#zones button:nth-child(4)')
  await p.fill('#insertion','87')
  await delay(1160)
  const d=(await run('status')).state
  assert.equal(d.left.zone,'canal')
  assert.ok(d.left.insertionMm>7.4)
  await p.click('#programs')
  assert.equal(await p.locator('#program-list button').count(),8)
  await p.locator('#program-list button').nth(3).click()
  await delay(1200)
  assert.equal((await run('status')).state.score.title,'水豆腐 · 近远之间')
  await p.click('#cancel')
  await p.click('#library')
  await p.fill('#search','水豆腐')
  await p.click('[data-item="29"]')
  await p.click('#moves button:nth-child(2)')
  await delay(740)
  assert.equal((await run('status')).state.left.technique,'squeeze')
  await p.click('#moves button:nth-child(3)')
  await delay(620)
  assert.equal((await run('status')).state.left.air,false)
  await p.click('#moves button:nth-child(1)')
  await p.click('#touch')
  await p.mouse.move(243,304)
  await p.mouse.down()
  await p.mouse.move(420,245,{steps:13})
  await p.mouse.wheel(0,-420)
  await delay(420)
  const before=(await run('status')).state.left
  assert.ok(before.air&&before.worldMm[2]>44)
  await p.mouse.up()
  await delay(2200)
  const after=(await run('status')).state
  console.log('Settled water',after.levelsDb)
  assert.ok(after.levelsDb.every(x=>x<-66))
  assert.deepEqual(errors,[])
  assert.ok(path.isAbsolute(take.file))
  console.log('CLI, 3D motion, depth, technique, program selection and manual release verified.')
}finally {await browser.close();hub.close()}
