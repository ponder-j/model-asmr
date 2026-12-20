"""Make an exact-length stereo master. Preview offsets refer to the very same final performance."""
from audit import root,capture,sr,np,json,stats,peak
import soundfile as sf
from pathlib import Path
from master import fade_edge
out=Path('takes/今夜有鲸')
out.mkdir(parents=True,exist_ok=True)
pcm=np.memmap(root/'main.f32',dtype='<f4',mode='r').reshape(-1,2)
pre=[]
cuts=json.loads(Path('tools/night/highlights.json').read_text(encoding='utf8'))
for q in cuts:
    ch=capture['chapters'][q['chapter']-1]
    begin=round((ch['start']-36+q['seconds'])*sr)
    a=pcm[begin:begin+4*sr].copy()
    # No overlaps or speed changes: every visual edit has the same
    # frame-locked ramp as the sound cut. Preserve the stereo field.
    fade_edge(a,.17 if pre else .38)
    fade_edge(a,.18 if q['number']!=len(cuts) else .46,True)
    a*=10**(-.4/20)
    pre.append(a)
    print(q['number'],q['name'],ch['start']+q['seconds'],stats(a))
intro=np.concatenate(pre,axis=0)
assert len(intro)==36*sr and len(pcm)==1764*sr
sf.write(root/'montage.wav',intro,sr,subtype='PCM_24')
with sf.SoundFile(root/'master.wav','w',sr,2,subtype='PCM_24') as w:
    w.write(intro)
    for j in range(0,len(pcm),sr*20):w.write(pcm[j:j+sr*20])
assert sf.info(root/'master.wav').frames==1800*sr
print('30:00, 48000 Hz, PCM 24-bit stereo. Peak',peak(pcm))
