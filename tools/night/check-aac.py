"""Compare every decoded stereo sample with its source master in small blocks."""
import os,sys,subprocess,json
from pathlib import Path
os.environ['OPENBLAS_NUM_THREADS']='1'
import numpy as np
import soundfile as sf
root=Path(sys.argv[1] if len(sys.argv)>1 else '.local/concert')
suffix='-手部修订版' if '--hands' in sys.argv else '-鲸尾独奏版' if '--solo' in sys.argv else '-送审版' if '--review' in sys.argv else '-全界面版' if '--ui' in sys.argv else ''
movie=Path('takes/今夜有鲸'+suffix)/('今夜有鲸-大肥鱼双耳助眠-30分钟'+suffix+'.mp4')
sr=48000
def decoder(file):
    return subprocess.Popen(['ffmpeg','-v','error','-nostdin','-xerror','-i',str(file),'-map','0:a:0','-ac','2','-ar','48000','-f','f32le','pipe:1'],stdout=subprocess.PIPE,creationflags=0x08000000 if os.name=='nt' else 0)
d=decoder(movie)
refs=sf.SoundFile(root/'master.wav')
lossless=sf.SoundFile(movie.parent/'今夜有鲸-双耳无损.flac')
assert refs.frames==lossless.frames==1800*sr and refs.channels==lossless.channels==2
blocks=[]
for second in range(0,1800,4):
    size=sr*4
    f=refs.read(size,dtype='float32')
    assert np.array_equal(f,lossless.read(size,dtype='float32')),'FLAC deviation at '+str(second)
    a=d.stdout.read(size*8)
    if len(a)!=size*8:raise RuntimeError('missing AAC samples at '+str(second))
    audio=np.frombuffer(a,dtype='<f4').reshape(-1,2)
    assert np.isfinite(audio).all()
    xy=np.sum(f*audio,axis=0,dtype='float64')
    xx=np.sum(f*f,axis=0,dtype='float64')
    yy=np.sum(audio*audio,axis=0,dtype='float64')
    similarity=np.where(xx>.00001,xy/(np.sqrt(xx*yy)+1e-18),1)
    blocks.append(dict(second=second,correlation=similarity.tolist(),peak=float(np.max(np.abs(audio))),rms=np.sqrt(yy/size).tolist()))
padding=len(d.stdout.read())//8
assert d.wait()==0 and 0<=padding<1024
bad=[b['second'] for b in blocks if min(b['correlation'])<.89]
out={'stereoFrames':sr*1800,'padding':padding,'lowCorrelation':bad,'peakDb':float(20*np.log10(max(b['peak'] for b in blocks))),'minCorrelation':np.min([b['correlation'] for b in blocks],axis=0).tolist()}
print(out)
(root/'audio-check.json').write_text(json.dumps(dict(report=out,blocks=blocks),indent=1))
if bad:raise RuntimeError('Please inspect weak or displaced blocks at '+str(bad[:10]))
