"""Run after node tools/render.mjs. Level, stereo balance and spectral checks."""
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
import sys
from scipy import signal
import pathlib

meter=pyln.Meter(48000)
def db(x): return 10*np.log10(np.maximum(1e-14,x))
def analyse(fn):
    if pathlib.Path(fn).suffix=='.raw':
        y=np.fromfile(fn,dtype='float32').reshape(-1,2)
    else:
        y,sr=sf.read(fn)
        assert sr==48000
    assert np.isfinite(y).all()
    f,p=signal.welch(y,fs=48000,axis=0,nperseg=4096)
    p=p.sum(axis=1)
    bands=[0,65,140,300,600,1200,2400,4800,9600,16000,24000]
    loud=meter.integrated_loudness(y)
    pow=np.mean(y*y,axis=0)
    n=4800
    pr=np.mean(y[:len(y)//n*n].reshape(-1,n,2)**2,axis=(1,2))
    print(fn,'%5.1f LUFS  %4.1f dBpk  L/R %+.1f dB  Max100ms %5.1f dB  duty %2.0f%%  Ct %dHz' % (loud,db(np.max(y*y)),db(pow[0]/pow[1]),db(np.max(pr)),100*np.mean(db(pr)>loud-15),np.sum(p*f)/np.sum(p)))
    print('   bands(dB rel): ', np.round([db(np.sum(p[(f>=a)&(f<b)])/np.sum(p)) for a,b in zip(bands,bands[1:])],1))
for fn in (sys.argv[1:] or [f'.local/{i}.raw' for i in range(6)]):
    analyse(fn)
