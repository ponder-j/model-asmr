"""Only read frame landmarks. No source images are modified."""
import sys,json
from pathlib import Path
from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter,uniform_filter

def locate(p,prev):
    img=np.array(Image.open(p).convert('RGB'),dtype=np.float32)
    k=img.shape[1]/1536
    x0,y0=prev
    a,b=int((x0-76)*k),int((y0-34)*k)
    data=img[b:int((y0+35)*k),a:int((x0+76)*k)]
    r,g,d=np.moveaxis(data,-1,0)
    v=(np.clip(203-g,0,140)*np.clip((r-d-29)/27,0,1)*np.clip((r-g-35)/25,0,1))
    covered=uniform_filter(((r>210)&(g>148)&(d>143)).astype(float),max(3,int(22*k)))
    v*=np.clip((covered-.52)*3.7,0,1)
    v=gaussian_filter(v,k*1)
    iy,ix=np.indices(v.shape)
    x,y=(ix+a+.5)/k,(iy+b+.5)/k
    weight=v*np.exp(-.5*((x-x0)/43)**2-.5*((y-y0)/18)**2)
    center=uniform_filter(weight,[max(1,int(15*k)),max(1,int(42*k))])
    top=np.unravel_index(center.argmax(),center.shape)
    span=(abs(x-x[top])<29)&(abs(y-y[top])<10)
    mask=v*span
    if mask.sum()<55:return prev,0
    new=[round(float((q*mask).sum()/mask.sum()),2) for q in (x,y)]
    return new,round(float(mask.sum()/k**2))
if __name__=='__main__':
    for take in sys.argv[1:]:
        folder=Path(take)
        cur=[617.,466.] if 'across' in take or 'left-return' in take else [967.,466.] if 'right-return' in take else [791.,432.]
        points=[]
        for file in sorted(folder.glob('cel_*.png')):
            cur,q=locate(file,cur)
            points.append(cur)
            if q<200:print('Check',file,q)
        (folder/'tracking.json').write_text(json.dumps(points))
        print(folder.name,len(points),'frames')
        print('x',' '.join(str(round(x))for x,y in points))
        print('y',' '.join(str(round(y))for x,y in points))
