"""Measure the bank produced by node tools/bank.mjs."""
from pathlib import Path
import os,sys,json
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
import pyloudnorm as pyln
from compare import profile

path=Path(sys.argv[1] if len(sys.argv)>1 else '.local/bank')
index=json.loads((path/'bank.json').read_text())
meter=pyln.Meter(48000)
for item in index:
    a=np.fromfile(path/item['file'],dtype='<f').reshape(-1,2).astype('float64')
    item['profile']=profile(a)
    item['lufs']=round(float(meter.integrated_loudness(a)),2)
    item['peakdb']=round(20*np.log10(item['peak']),1)
    item['max100']=round(10*np.log10(np.max(np.mean(a[:len(a)//4800*4800].reshape(-1,9600)**2,axis=1))),1)
    print(f"{item['tool']:2} {item['id'] if item['main'] else ' '+item['technique']:8} {item['lufs']:5.1f} {item['peakdb']:5.1f} {item['max100']:5.1f}")
(path/'metrics.json').write_text(json.dumps(index,indent=1))
