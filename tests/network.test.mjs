import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bindings} from '../control/network.mjs'

const addr=(ip,cidr=24,mask='255.255.255.0')=>({
  address:ip,cidr:ip+'/'+cidr,netmask:mask,internal:false,family:ip.includes(':')?'IPv6':'IPv4'
})
const config={adapters:[{name:'Ethernet',net:'192.168.44.0/24'},{name:'Tailscale',net:'tail'}],dns:'desk.example.ts.net'}
const inventory={
  Ethernet:[addr('192.168.44.23'),addr('203.0.113.9'),addr('fe80::1234',64)],
  Tailscale:[addr('100.77.9.29',32),addr('fd7a:115c:a1e0::abcd',128),addr('fe80::23',64)],
  WSL:[addr('172.21.0.1')],unrelated:[addr('192.168.44.12')]
}
test('network sharing uses exact opted-in adapters and excludes public, loopback and link-local interfaces',()=>{
  const result=bindings(config,inventory)
  assert.deepEqual(result.map(x=>x.ip),['192.168.44.23','100.77.9.29','fd7a:115c:a1e0::abcd'])
  assert.deepEqual(result[0].hosts,['192.168.44.23'])
  assert.deepEqual(result[2].hosts,['[fd7a:115c:a1e0::abcd]','desk.example.ts.net','desk'])
  assert.deepEqual(bindings({adapters:[]},inventory),[])
})
test('LAN source filter cannot be reused from another subnet or from Tailscale',()=>{
  const [lan,v4,v6]=bindings(config,inventory)
  for(const x of ['192.168.44.1','192.168.44.241']){
    assert.ok(lan.accept(x))
    assert.equal(v4.accept(x),false)
  }
  for(const x of ['192.168.43.10','10.0.0.7','192.168.45.1','100.77.8.8','127.0.0.1','::1','198.51.100.8']){
    assert.equal(lan.accept(x),false)
  }
  for(const x of ['100.64.0.1','100.127.255.254','fd7a:115c:a1e0::1'])assert.ok(v4.accept(x)&&v6.accept(x))
  for(const x of ['100.63.255.254','100.128.0.1','fe80::abcd','fd7a:115c:a1e1::abcd','127.0.0.1'])assert.equal(v6.accept(x),false)
})
test('address renewal works within the saved subnet, moving networks fails closed',()=>{
  assert.equal(bindings(config,{Ethernet:[addr('192.168.44.81')]})[0].ip,'192.168.44.81')
  assert.deepEqual(bindings(config,{Ethernet:[addr('192.168.45.23')]}),[])
  assert.deepEqual(bindings(config,{Ethernet:[addr('192.168.44.23',16,'255.255.0.0')]}),[])
  assert.deepEqual(bindings(config,{Ethernet:[addr('100.64.1.90')],Tailscale:[addr('172.16.0.1')]}),[])
})
