"""Make a compact FIR atlas from J. M. Arend's TH Köln near-field KU100 set.
Redistributed transform under CC BY-SA 4.0. See docs/Credits.md.
"""
import pathlib, urllib.request
import h5py
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d

def load(name, filename):
    path = pathlib.Path('.local') / filename
    path.parent.mkdir(exist_ok=True)
    if not path.exists():
        urllib.request.urlretrieve('https://sofacoustics.org/data/database/thk/'+name+'.sofa', path)
    with h5py.File(path,'r') as f:
        assert f['Data.SamplingRate'][0] == 48000
        h = f['Data.IR'][:]
        # Smooth on a scale finer than most auditory bands. Floor deep
        # nulls, decompose each direction into minimum phase + arrival.
        spectra = np.log(np.maximum(np.abs(np.fft.rfft(h,512)),.018))
        spectra = gaussian_filter1d(spectra,1,axis=-1)
        # Smoothed onset at -14dB of peak in the first wavefront.
        early = np.abs(h)
        times = (early >= .20*early.max(axis=-1,keepdims=True)).argmax(axis=-1)
        return f['SourcePosition'][:], spectra, times

def xyz(az,el):
    az,el = np.radians(az),np.radians(el)
    return np.stack((np.cos(az)*np.cos(el),np.sin(az)*np.cos(el),np.sin(el)),axis=-1)
def minimum_phase(log_mag, taps):
    cep = np.fft.irfft(log_mag)
    cep[...,1:256] *= 2
    cep[...,257:] = 0
    minimum = np.fft.irfft(np.exp(np.fft.rfft(cep)))[...,:taps]
    minimum[..., -16:] *= np.cos(np.linspace(0,np.pi/2,16))**2
    return minimum

a,plane,arrival = load('HRIR_CIRC360_NF025','ku.sofa')
b,sphere,sarrival = load('HRIR_L2702_NF050','sphere.sofa')
all_az = np.arange(0,360,5)
all_el = np.arange(-90,91,10)
az,el = np.meshgrid(all_az,all_el)
assert np.allclose(a[:,0],np.arange(360))
distances,indices = cKDTree(xyz(b[:,0],b[:,1])).query(xyz(az,el),k=6)
weights = np.exp(-0.5*(distances/.049)**2)
weights /= weights.sum(axis=-1,keepdims=True)
sph = np.einsum('ijm,ijmkn->ijkn', weights,sphere[indices])
equator = sph[9]
# Preserve the 25 cm measurements in the horizontal plane. Apply the
# measured elevation-dependent residual from 50 cm. Angular fade removes
# the azimuth singularity at the poles.
c = np.cos(np.radians(el))[...,None,None]
spec = sph + c**1.6 * (plane[all_az] - equator)
# RMS normalization is common to both ears. Keep natural spectral ILDs.
ref = np.log(np.mean(np.exp(2*spec[...,:37]),axis=(-1,-2),keepdims=True)) / 2
spec -= ref*.93
# Reduce very deep contralateral nulls slightly for headphone comfort.
spec = np.clip(spec*.89, -4.2, 1.06)
fir = minimum_phase(spec,64)
# Difference of arrival in samples, not a phase blend between raw filters.
itd = gaussian_filter1d((arrival[:,1]-arrival[:,0]).astype(float),sigma=3,mode='wrap')
# Regularize the measured nearfield ITD toward elevation-dependent delays.
delays = itd[all_az][None,:]*c[...,0,0]
delays = np.stack((np.maximum(0,-delays),np.maximum(0,delays)),axis=-1)
taps = np.concatenate((delays[...,None]*256, fir*15000), axis=-1)
print(taps.shape,'Max coeff',abs(fir).max(),'Left source delay (samples)',delays[9,18,:])
assert np.max(abs(taps)) < 32768
assert delays[9,18,1]>22 and delays[9,54,0]>22
out = pathlib.Path('src/assets')
out.mkdir(parents=True,exist_ok=True)
np.rint(taps).astype('<i2').tofile(out/'ku100.bin')
