"""Stereo-linked, gentle programme trim. No music, sound effects or mic input."""
from audit import root, capture, pcm, sr, np, stats, windows, json, rms, peak
from scipy import signal, ndimage
import soundfile as sf
from pathlib import Path

# Listen through the quiet and bright chapters separately. A single target
# cannot represent the very different crest factors of taps and brushing.
targets=[-23.7,-24.0,-23.9,-26.2,-24.2,-24.2,-24.5,-24.1,-24.5,
         -24.6,-26.2,-24.9,-24.8,-25.0,-26.0]
# A common gain on both channels preserves the interaural level difference.
def smooth(x):
    y=np.clip(x,0,1)
    return y*y*(3-2*y)
def toamp(db):
    return np.power(10.,db/20.)
def reads():
    return json.loads((root/'audit.json').read_text(encoding='utf8'))['cues']
def recipe(cues):
    trims=[]
    for c in cues:
        num=c['chapter']
        at=c['at']
        target=targets[num-1]
        if num==15:target-=min(3.0,max(0,(at-1700)*.055))
        # Retain the chosen cue dynamics to some extent instead of
        # normalizing every phrase flat. Never turn up pauses or fades.
        rel=[d['lufs'] for d in cues if d['chapter']==num and d['lufs']>-90 and d['at']<1752]
        median=float(np.median(rel))
        base=target-median
        deviation=(median-c['lufs'])*.81
        delta=np.clip(deviation,-9.,7.5)
        gain=base+delta
        gain=min(gain,-17.1-c['loud100'],4.3-c['peak'],22.0)
        if num==15 and c['at']>1749:gain=trims[-1]
        if c['lufs']<-90 or c.get('turn') or c['seconds']<=1.55:gain=trims[-1] if trims else base
        trims.append(round(float(gain),2))
    return trims

def fade_edge(x,seconds,tail=False):
    count=int(sr*seconds)
    if count:
        ramp=smooth(np.arange(count)/(count-1))
        if tail:x[-count:]*=ramp[::-1,None]
        else:x[:count]*=ramp[:,None]

# Four-times interpolated true-peak estimate and stereo linked limiter.
# Apply a smooth look-ahead envelope; no per-ear gain changes or hard clips.
def limit(a):
    b=signal.resample_poly(a,4,1,axis=0,window=('kaiser',8.0)).reshape(-1,4,2)
    maximum=np.max(np.abs(b),axis=(1,2))
    top=ndimage.maximum_filter1d(maximum,int(.007*sr),mode='nearest')
    goal=np.minimum(1.,toamp(-2.35)/np.maximum(top,1e-9))
    # 1 ms attack and a two-stage release. Keep the attenuation of short
    # transients local rather than pumping the whole bed.
    gain=np.minimum(goal,signal.lfilter([.00073],[1.,-.99927],goal,zi=[.99927])[0])
    gain=ndimage.uniform_filter1d(gain,95,mode='nearest')
    gain=np.minimum(gain,np.minimum(1.,toamp(-2.18)/np.maximum(maximum,1e-9)))
    a*=gain[:,None]
    return float(20*np.log10(max(gain.min(),1e-9))),float(np.mean(gain<.985))

def main():
    cues=reads()
    trims=recipe(cues)
    out=np.memmap(root/'main.f32',mode='w+',dtype='<f4',shape=pcm.shape)
    track=np.empty((len(out)+47)//48,dtype='f4')
    for j,c in enumerate(cues):
        i=int(round(1000*c['at']))
        end=i+int(round(1000*c['seconds']))
        track[i:end]=trims[j]
        if not j:continue
        # Cross a gain boundary on the quieter side so a louder entry
        # never receives the higher gain of a previous soft chapter.
        change=trims[j]-trims[j-1]
        width=int(min(1250,c['seconds']*280,cues[j-1]['seconds']*280))
        lead=width if change<0 else 0
        track[i-lead:i-lead+width]=trims[j-1]+change*smooth(np.linspace(0,1,width))
    for t in range(0,len(out),sr*8):
        k=min(t+sr*8,len(out))
        levels=np.interp(np.arange(t,k)/48,np.arange(t//48,min(k//48+1,len(track))),track[t//48:k//48+1])
        out[t:k]=pcm[t:k]*toamp(levels[:,None])
    fade_edge(out,1.34)
    fade_edge(out,1.3,True)
    limits=[]
    for t in range(0,len(out),sr*8):
        end=min(len(out),t+sr*8)
        lower=max(0,t-sr//2)
        part=out[lower:end+sr//2].copy()
        limits.append(limit(part))
        out[t:end]=part[t-lower:end-lower]
    out.flush()
    check=[]
    for j,c in enumerate(cues):
        at=int(c['at']*sr+.5)
        n=int(c['seconds']*sr+.5)
        check.append(dict(c,trim=trims[j],master=stats(out[at:at+n])))
    print('Peak',peak(out),'max attenuation',round(min(x for x,_ in limits),2),'dB, ratio',round(100*np.mean([y for _,y in limits]),3),'%')
    for ch in capture['chapters']:
        v=[c['master']['lufs'] for c in check if c['seconds']>2 and c['chapter']==ch['number']]
        print(ch['number'],ch['name'],min(v),float(np.median(v)),max(v))
    (root/'master.json').write_text(json.dumps(dict(cues=check,targets=targets,limiter=limits),ensure_ascii=False,indent=2),encoding='utf8')
if __name__=='__main__':main()
