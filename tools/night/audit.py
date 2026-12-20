"""Inspect the whole performance before fixing levels or selecting highlights."""
from pathlib import Path
import sys,os,json,math
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
import pyloudnorm as pyln
root=Path(sys.argv[1] if len(sys.argv)>1 else '.local/night')
capture=json.loads((root/'capture.json').read_text(encoding='utf8'))
sr=capture['rate']
pcm=np.memmap(root/'studio.f32',dtype='<f4',mode='r').reshape(-1,2)
assert len(pcm)==sr*capture['duration']
meter=pyln.Meter(sr)
def loud(segment):
    a=meter.integrated_loudness(segment.copy())
    return round(float(a),2) if math.isfinite(a) else -120
def rms(x):
    return np.round(10*np.log10(1e-16+np.mean(np.square(x),axis=0)),2).tolist()
def peak(x):
    return round(float(20*np.log10(1e-12+np.abs(x).max())),2)
def windows(x,ms=100):
    n=int(ms*.001*sr)
    return 10*np.log10(1e-16+np.mean(x[:len(x)//n*n].reshape(-1,n*2)**2,axis=1))
def gaps(x):
    silent=windows(x,50)<-76.
    edges=np.flatnonzero(np.diff(np.r_[0,silent,0]))
    a=edges.reshape(-1,2)
    return [[round(i*.05,2),round(.05*(j-i),2)] for i,j in a if j-i>=11]
def stats(x):
    return dict(peak=peak(x),rms=rms(x),lufs=loud(x),loud100=round(float(windows(x).max()),2))
if __name__=='__main__':
    cues=[]
    for c in capture['counters']:
        a=int(round(c['at']*sr));b=a+int(round(c['seconds']*sr))
        cues.append(dict(c,**stats(pcm[a:b])))
    for ch in capture['chapters']:
        sub=[c for c in cues if c['chapter']==ch['number'] and c['lufs']>-90]
        print(ch['number'],ch['name'], 'LU range',min(c['lufs'] for c in sub),max(c['lufs'] for c in sub),'100ms',max(c['loud100'] for c in sub),'peak',max(c['peak'] for c in sub))
    quiet=gaps(pcm)
    print('gaps',len(quiet),'longest',sorted(quiet,key=lambda g:-g[1])[:9])
    (root/'audit.json').write_text(json.dumps(dict(cues=cues,gaps=quiet),ensure_ascii=False,indent=2),encoding='utf8')
