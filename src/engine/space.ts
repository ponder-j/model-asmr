import { clamp, mix, position, materials } from './models.ts'
import type { Vec3 } from './models.ts'
import type { Hand } from './gesture.ts'

// Head-relative coordinates use +x for the viewer's right, +y up, -z
// forward. SOFA azimuth instead measures positive angles to the left.
export class DirectionalFilter {
  atlas: Int16Array
  delay = new Float32Array(512)
  coeff = new Float32Array(128)
  private pos:Vec3 = [0,0,0]
  private ix = 0
  private dl = 0
  private dr = 0
  private structure = 0
  private ready = false
  private direct = 1
  private coupling = 0
  left = 0
  right = 0
  constructor(atlas:Int16Array) { this.atlas=atlas }

  update(hand: Hand, q: number[], dt: number) {
    const p=hand.p
    const r=hand.surface-hand.pinna.height(hand.tool,p.u,p.v)+10*p.insertion
    const lips=materials[p.tool].player==='mouth'
    const v=lips?p.xyz:p.air?(p.paired?hand.source:p.xyz):position(this.pos,hand.side,p.u,p.v,p.w-r+Math.min(r*.53,p.flex))
    const localX=v[0], localY=v[1], localZ=-(v[2]+10)
    // Inverse headset rotation. A listener sits at the capsule midpoint,
    // independent of the free viewpoint used to inspect the studio.
    const ax=-q[0],ay=-q[1],az=-q[2],aw=q[3]
    const tx=2*(ay*localZ-az*localY), ty=2*(az*localX-ax*localZ), tz=2*(ax*localY-ay*localX)
    const x=localX+aw*tx+ay*tz-az*ty
    const y=localY+aw*ty+az*tx-ax*tz
    const z=localZ+aw*tz+ax*ty-ay*tx
    const a=(Math.atan2(-x,-z)*36/Math.PI+72)%72
    const b=clamp(Math.atan2(y, Math.sqrt(z*z+x*x))*18/Math.PI+9,0,17.9999)
    const i=a|0,j=b|0, f=a-i,g=b-j
    const at=this.atlas
    let l=(i+j*72)*130,h=((i+1)%72+j*72)*130
    const step=this.ready ? 1-Math.exp(-dt*80) : 1
    const s=72*130
    for (let ear=0;ear<2;ear++,l+=65,h+=65) {
      const delay=mix(mix(at[l],at[h],f),mix(at[l+s],at[h+s],f),g)/256
      if (ear===0) this.dl+=step*(delay-this.dl)
      else this.dr+=step*(delay-this.dr)
      for (let k=1;k<=64;k++) {
        const ptr=ear*64+k-1
        const c=mix(mix(at[l+k],at[h+k],f), mix(at[l+s+k],at[h+s+k],f),g)/15000
        this.coeff[ptr]+=step*(c-this.coeff[ptr])
      }
    }
    // Contact range is closer than the nearest measured sphere. Model the
    // remaining distance with a finite source radius and a conducted path.
    const distance=Math.sqrt((Math.abs(localX)-78)**2+localY**2+(localZ+15)**2)
    const close=lips?clamp(76/(36+distance),.26,1.24):p.air?clamp(124/(68+distance),.42,1.3):clamp(45/(25+distance),.51,1.27)
    this.direct+=step*(close*(1+.16*p.insertion)-this.direct)
    const body=p.air||lips?0:clamp(.095+p.force*.23,0,.24)*(1-.83*p.insertion)
    this.coupling+=step*(body-this.coupling)
    this.ready=true
  }

  sample(source:number) {
    const i=this.ix, d=this.delay, c=this.coeff
    // Duplicated circular history for contiguous reads.
    d[i]=d[i+256]=source
    const l=i+(this.dl|0), r=i+(this.dr|0)
    const a=this.dl%1, b=this.dr%1
    let x=0,y=0
    for (let k=0;k<64;k++) {
      const u=d[l+k], v=d[r+k]
      x+=c[k]*(u+(d[l+k+1]-u)*a)
      y+=c[k+64]*(v+(d[r+k+1]-v)*b)
    }
    this.ix=(i-1)&255
    this.structure+=(d[i+13]-this.structure)*.11
    const common=this.structure*this.coupling
    this.left=x*this.direct + common
    this.right=y*this.direct + common
  }
}

// A dark, short four-path feedback delay network. The orthonormal
// scattering matrix and lossy walls put the tail below the direct sound.
export class Room {
  a=new Float32Array(659)
  b=new Float32Array(887)
  c=new Float32Array(1153)
  d=new Float32Array(1409)
  ia=0; ib=0; ic=0; id=0
  fa=0; fb=0; fc=0; fd=0
  left=0; right=0

  sample(l:number,r:number,amount:number) {
    this.fa+=.32*(this.a[this.ia]-this.fa)
    this.fb+=.34*(this.b[this.ib]-this.fb)
    this.fc+=.26*(this.c[this.ic]-this.fc)
    this.fd+=.24*(this.d[this.id]-this.fd)
    const a=this.fa,b=this.fb,c=this.fc,d=this.fd
    const w=.218+amount*.106
    this.a[this.ia++]=l*.67+w*(a+b+c+d)
    this.b[this.ib++]=r*.67+w*(a-b+c-d)
    this.c[this.ic++]=l*.43+w*(a+b-c-d)
    this.d[this.id++]=r*.43+w*(a-b-c+d)
    if(this.ia>=659) this.ia=0
    if(this.ib>=887) this.ib=0
    if(this.ic>=1153) this.ic=0
    if(this.id>=1409) this.id=0
    this.left=l+(a+d-b*.4)*amount*.34
    this.right=r+(b+c-a*.4)*amount*.34
  }
}
