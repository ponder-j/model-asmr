"""Compare a local encoded soundtrack to the independently reconstructed WAV.
No URL input. Read-only. Report similarity and sample alignment, not ownership.
"""
from pathlib import Path
import argparse
import json
import os
import subprocess
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
from scipy import signal
import soundfile as sf

rate=48000
stride=8  # two float32 samples per stereo frame
block=rate*4
search=2*rate
flags=getattr(subprocess,'CREATE_NO_WINDOW',0)

def media(file):
    p=Path(file)
    if not p.is_file():
        raise argparse.ArgumentTypeError('Supply an existing local media file')
    return p.resolve()

def decoder(file):
    # Restrict input protocols. Do not fetch media, playlists, or subtitles.
    return subprocess.Popen(['ffmpeg','-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe',
        '-threads','2','-i',str(file),'-map','0:a:0','-vn','-sn','-dn','-ar',str(rate),
        '-ac','2','-t','1805','-f','f32le','pipe:1'],stdout=subprocess.PIPE,creationflags=flags)

def floats(buf):
    a=np.frombuffer(buf,dtype='<f4').reshape(-1,2)
    if not np.isfinite(a).all():
        raise ValueError('non-finite audio')
    return a

def align(master,file):
    # Estimate a *single* transport delay. Do not move individual phrases
    # into alignment, drop silence, time-stretch, EQ, or swap channels.
    probe=decoder(file)
    try:
        data=floats(probe.stdout.read(rate*36*stride))
    finally:
        probe.terminate()
        probe.stdout.close()
        probe.wait()
    if len(data)<rate*36:
        raise ValueError('Need the complete opening with preview')
    ref=master.read(rate*36,dtype='float32')
    offsets=[]
    for t in (3,10,17,25):
        at=t*rate
        for ch in (0,1):
            a=ref[at:at+block,ch]
            b=data[at-search:at+block+search,ch]
            cc=signal.correlate(b.astype('d'),a.astype('d'),mode='valid',method='fft')
            offsets.append(int(np.argmax(cc))-search)
    return int(np.median(offsets)),offsets

def compare(master,file):
    shift,estimates=align(master,file)
    start=max(0,-shift)
    master.seek(start)
    stream=decoder(file)
    values=[]
    try:
        if shift>0:stream.stdout.read(shift*stride)
        while master.tell()<len(master):
            at=master.tell()
            a=master.read(block,dtype='float64')
            b=floats(stream.stdout.read(len(a)*stride))
            if not len(b):break
            a=a[:len(b)]
            x=a-np.mean(a,axis=0)
            y=b.astype('d')-np.mean(b,axis=0,dtype='d')
            xx=np.sum(x*x,axis=0)
            yy=np.sum(y*y,axis=0)
            xy=np.sum(x*y,axis=0)
            for ch in (0,1):
                if max(xx[ch],yy[ch])/len(b)<1e-10:continue
                r=float(xy[ch]/max(1e-30,np.sqrt(xx[ch]*yy[ch])))
                values.append((r,at/rate,ch))
            if len(b)<block:break
        extra=len(stream.stdout.read())//stride
    finally:
        stream.stdout.close()
        if stream.wait()!=0:raise ValueError('audio decode failed')
    compared=at+len(b)-start
    if compared<len(master)-2*rate or extra>rate*2:
        raise ValueError('media length differs by more than two seconds')
    result={'sampleRate':rate,'offsetFrames':shift,'previewOffsetEstimates':estimates,
            'framesCompared':compared,'additionalDecodedFrames':extra,'blockSeconds':4}
    for ch,key in ((0,'L'),(1,'R')):
        seq=[(r,t) for r,t,c in values if c==ch]
        if not seq:raise ValueError('missing channel data')
        low=sorted(seq)[0]
        result[key]={'blocks':len(seq),'medianCorrelation':float(np.median([v[0] for v in seq])),
          'minimumCorrelation':low[0],'weakestBlockAtSeconds':low[1],
          'below0.9Seconds':[t for r,t in seq if r<.90]}
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('master',type=media,help='reconstructed master.wav')
    parser.add_argument('media',type=media,help='local video or audio including the preview')
    args=parser.parse_args()
    with sf.SoundFile(args.master) as master:
        if master.channels!=2 or master.samplerate!=rate or master.frames!=1800*rate:
            raise ValueError('Expected the 30 minute stereo reference at 48 kHz')
        print(json.dumps(compare(master,args.media),ensure_ascii=False,indent=2))
