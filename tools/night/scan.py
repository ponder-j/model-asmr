"""Decode every frame in each reel. Check for missing images, freezes,
black frames and seams, and list the largest changes for visual review."""
from pathlib import Path
import sys,json,subprocess,os
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
dest=Path(sys.argv[1])
source=dest/'main-2560'
records=json.loads((dest/'capture.json').read_text(encoding='utf-8'))['chapters']
w,h=128,72
logs=dest/'qc'
logs.mkdir(exist_ok=True)
def check(name,src,expected):
    old=logs/(name+'.json')
    size=src.stat().st_size
    if old.exists() and json.loads(old.read_text())['bytes']==size:
        return
    decoder=subprocess.Popen(['ffmpeg','-hide_banner','-nostdin','-loglevel','error','-xerror','-threads','2','-filter_threads','1',
        '-i',str(src),'-map','0:v:0','-an','-vf',f'scale={w}:{h}:flags=fast_bilinear,format=gray','-fps_mode','passthrough',
        '-f','rawvideo','pipe:1'],stdout=subprocess.PIPE,creationflags=0x08000000 if os.name=='nt' else 0)
    signal=[];motion=[];last=None
    try:
        while True:
            a=decoder.stdout.read(w*h*120)
            if not a:break
            x=np.frombuffer(a,dtype='u1').reshape(-1,h,w)
            signal.extend(np.mean(x,axis=(1,2)))
            region=x[:,2:-4,14:-14].astype(np.int16)
            if last is None:last=region[:1].copy()
            d=np.abs(np.diff(region,axis=0,prepend=last)).mean(axis=(1,2))
            motion.extend(d)
            last=region[-1:].copy()
    finally:
        decoder.stdout.close()
    if decoder.wait():raise ValueError('decode failed '+name)
    assert len(signal)==expected,(name,len(signal),expected)
    a,b=np.array(signal),np.array(motion)
    dark=np.flatnonzero(a<10)
    edges=np.flatnonzero(np.diff(np.r_[False,b<.017,False]))
    still=[(round(i/60,2),round((j-i)/60,2)) for i,j in edges.reshape(-1,2) if j-i>=36]
    top=[]
    for idx in np.argsort(-b):
        if all(abs(idx/60-t)>.5 for t,_ in top):
            top.append((round(idx/60,2),round(b[idx],2)))
        if len(top)==5:break
    result=dict(title=name,bytes=size,frames=len(a),mean=round(float(a.mean()),3),darkFrames=len(dark),still=still,largeChanges=top)
    old.write_text(json.dumps(result,indent=1))
    print(name,len(a),'dark',len(dark),'still',still[:2],'top',top[0],flush=True)
args=sys.argv[2:] or [str(i) for i in range(1,16)]+['cuts']
for item in args:
    if item=='cuts':
        for i in range(1,10):
            name='cut-'+str(i)
            if (source/(name+'.mp4')).exists():check(name,source/(name+'.mp4'),240)
    elif item in ('final','final-ui','review','solo','hands'):
        suffix='-手部修订版' if item=='hands' else '-鲸尾独奏版' if item=='solo' else '-送审版' if item=='review' else '-全界面版' if item=='final-ui' else ''
        f=Path('takes/今夜有鲸'+suffix)/('今夜有鲸-大肥鱼双耳助眠-30分钟'+suffix+'.mp4')
        check('final',f,108000)
    else:
        i=int(item);name='chapter-'+str(i)
        row=records[i-1]
        check(name,source/(name+'.mp4'),(row['end']-row['start'])*60)
