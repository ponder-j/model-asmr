"""Prepare matched-length numerical comparisons and optional old-version
listening clips. Only synthetic raw files from the local project are used.
"""
import sys,os,json,subprocess
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
from compare import profile

root=Path(__file__).resolve().parent.parent
docs=root/'docs'
new=Path(sys.argv[1])
old=Path(sys.argv[2])
out=Path(sys.argv[3])
prev=out/'旧版'
prev.mkdir(parents=True,exist_ok=True)
ref=json.loads((docs/'references.json').read_text(encoding='utf8'))
cases=json.loads((new/'metrics.json').read_text())
files=json.loads((out/'index.json').read_text(encoding='utf8'))
def read(base,fn):
    return np.fromfile(base/fn,'<f').reshape(-1,2)
def envelope(x):
    # 20 ms stereo RMS. Store only a logarithmic display envelope.
    rms=(np.mean(x.reshape(-1,1920)**2,axis=1))
    return np.rint(np.clip((10*np.log10(rms+1e-12)+68)/50,0,1)*100).astype(int).tolist()
def distance(x,y):return round(float(np.mean((np.array(x[:4])-y[:4])**2)**.5),2)
samples={}
traces={}
for m in cases:
    render=read(new,m['file'])
    entry=next(a for a in files if a['id']==m['id'] and a['technique']==m['technique'])
    traces[entry['file']]=envelope(render)
    d=samples.setdefault(m['id'],{'takes':[]})
    d['takes'].append({**entry,'lufs':m['lufs'],'peakdb':m['peakdb'],'max100':m['max100'],
        'profile':m['profile'],'duration':m['seconds']})
    if not m['main']:continue
    base=read(old,str(m['tool'])+'.raw')
    n=min(len(base),len(render),12*48000)
    d['compareSeconds']=n/48000
    d['old']=profile(base[:n].astype(float))
    d['current']=profile(render[:n].astype(float))
    refs=next(t for t in ref['triggers'] if t['id']==m['id'])['references']
    # Primary observation by physical operation. For candy the wet foam
    # example is isolated. Straw's second example is a different gesture.
    index=1 if m['id'] in ('sponge','wipe','candy') else 0
    target=refs[index]['profile']
    d['referenceIndex']=index
    d['beforeDb']=distance(d['old'],target)
    d['afterDb']=distance(d['current'],target)
    file=m['id']+'.mp3'
    d['priorFile']='旧版/'+file
    traces[d['priorFile']]=envelope(base[:n])
    if not (prev/file).exists():
        args=['ffmpeg','-hide_banner','-loglevel','error','-n','-f','f32le','-ar','48000','-ac','2',
              '-i','pipe:0','-af',f'afade=t=in:d=0.095,afade=t=out:st={n/48000-.22}:d=0.22',
              '-c:a','libmp3lame','-b:a','256k',str(prev/file)]
        subprocess.run(args,input=base[:n].tobytes(),check=True,creationflags=0x08000000 if os.name=='nt' else 0)
report=(new if '--local' in sys.argv[4:] else docs)/'measurements.json'
report.write_text(json.dumps(samples,ensure_ascii=False,indent=1),encoding='utf8')
(new/'envelopes.json').write_text(json.dumps(traces,separators=(',',':')),encoding='utf8')
print(len(samples),'compared,',sum(d['afterDb']<d['beforeDb'] for d in samples.values()),'closer')
print('Mean of four-band RMS differences before/after',
      *[round(float(np.mean([d[k] for d in samples.values()])),2) for k in ['beforeDb','afterDb']])
print('Inspect in person:',[k for k,d in samples.items() if d['afterDb']>=d['beforeDb']])
