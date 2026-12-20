"""Make a relative listening profile of exported Float32 stereo bounces.
Four overlapping bandpasses at 24 kHz match the short reference checks.
Not a LUFS measure, perceptual rating or attempt to reconstruct a recording.
"""
import sys, json
from pathlib import Path
import numpy as np
from scipy.signal import resample_poly, lfilter

def profile(data):
    stereo=resample_poly(data,1,2,axis=0)
    z=stereo.ravel()
    power=z@z
    def db(v):return round(10*np.log10(max(1e-12,v)),1)
    result=[]
    for hz in [90,360,1440,5760]:
        w=2*np.pi*hz/24000
        a=.73*np.sin(w)
        filt=lfilter([a,0,-a],[1+a,-2*np.cos(w),1-a],stereo,axis=0).ravel()
        result.append(db((filt@filt)/power))
    env=np.add.reduceat(z*z,np.arange(0,len(z),960))
    env=np.sort(env[env>power*1e-6])
    return result+[db(z.size*np.max(abs(z))**2/power),db(env[int(len(env)*.9)]/env[int(len(env)*.1)]),db(power/z.size)]

if __name__=='__main__':
    base=Path(sys.argv[1] if len(sys.argv)>1 else '.local')
    files=sorted((x for x in base.glob('*.raw') if x.stem.isdigit()),key=lambda x:int(x.stem))
    results={}
    print(' ID    90   360  1440  5760  peak  span   RMS')
    for x in files:
        data=np.fromfile(x,'<f').reshape(-1,2).astype(np.float64)
        row=results[x.stem]=profile(data)
        print(f'{x.stem:>3}',*(f'{k:5.1f}'for k in row))
    if len(sys.argv)>2:Path(sys.argv[2]).write_text(json.dumps(results,indent=1))
