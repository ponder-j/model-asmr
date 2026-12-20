"""Convert the pinna of the RWTH Aachen KEMAR scan into a silicone insert.
See docs/Credits.md for attribution and terms. Not needed at run time.
"""
import pathlib, urllib.request
import numpy as np
from scipy.ndimage import gaussian_filter
import trimesh as tm

cache = pathlib.Path('.local')
cache.mkdir(exist_ok=True)
out = pathlib.Path('src/assets')
out.mkdir(parents=True, exist_ok=True)
scan = cache / 'kemar.stl'
if not scan.exists() or scan.stat().st_size < 10_000_000:
    urllib.request.urlretrieve('https://sofacoustics.org/data/database/aachen%20%28high-resolution%20kemar%29/Kemar_3D-Model.stl', scan)
m = tm.load_mesh(scan)
x, y, z = m.vertices.T
# The auditory meatus is very close to the scan's +y axis. Transform mm
# to local coordinates (helix, cranial, lateral), mirrored on stage left.
u, v, w = -x-11.8, z-5.6, y-74.5
roi = (u/25)**2 + (v/35.8)**2
keep = (w > -10) & (roi < 1.0)
mesh = tm.Trimesh(np.stack((u, v, w), axis=-1), m.faces[keep[m.faces].all(axis=1)])
mesh = max(mesh.split(only_watertight=False), key=lambda piece: len(piece.faces))
u,v,w = mesh.vertices.T
# The trimmed outer rim terminates below the carrier. Retain the canal
# and the undercut on the back side of the helix.
edge = np.clip((1-(u/24.5)**2 - (v/35.2)**2) * 5, 0, 1)
edge = np.maximum(edge, np.clip((w-1)*.4,0,1))
mesh.vertices[:,2] = (w+5.6)*edge - 5.6
tm.smoothing.filter_taubin(mesh, lamb=0.37, nu=0.4, iterations=4)
print(mesh, mesh.bounds)
# Bake diffuse accessibility. A fixed low-discrepancy cosine hemisphere
# resolves dark concha folds even on phones without real-time shadows.
normals = mesh.vertex_normals
t = np.cross(normals, [0,1,0])
t /= np.maximum(np.linalg.norm(t,axis=-1,keepdims=True), 1e-9)
b = np.cross(normals,t)
origins = mesh.vertices+normals*.08
n = 96
ao = np.zeros(len(origins))
ray = mesh.ray
for i in range(n):
    r = np.sqrt((i+.5)/n)
    phi = i*2.399963229728653
    d = normals*np.sqrt(1-r*r)+r*(t*np.cos(phi)+b*np.sin(phi))
    loc, idx, _ = ray.intersects_location(origins,d,multiple_hits=False)
    ao[idx] += np.exp(-np.linalg.norm(loc-origins[idx],axis=1)/18)/n
accessibility = np.clip(1-ao,0,1)
# First-hit surface and rounded probe support maps. A ball's deepest
# permissible approach is the upper envelope of translated spherical caps.
xx,yy = np.meshgrid(np.arange(-32,33),np.arange(-40,41))
origins = np.column_stack((xx.ravel(), yy.ravel(), np.full(xx.size,40.)))
loc,idx,_ = ray.intersects_location(origins, np.tile([0,0,-1.],(len(origins),1)),multiple_hits=False)
base = np.full(xx.size, -2.)
base[idx] = np.maximum(loc[:,2], -6.)
height = base.reshape(xx.shape)
heights = []
for rad in [13, 5, 3, 16, 10, 11]:
    env = np.copy(height)
    for dx in range(-rad, rad+1):
        for dy in range(-rad, rad+1):
            d2 = dx*dx+dy*dy
            if d2 > rad*rad:
                continue
            moved = np.roll(height,(dy,dx),axis=(0,1))
            if dx>0: moved[:,:dx]=-2
            if dx<0: moved[:,dx:]=-2
            if dy>0: moved[:dy,:]=-2
            if dy<0: moved[dy:,:]=-2
            env = np.maximum(env,moved+(np.sqrt(rad*rad-d2)-rad))
    heights.append(gaussian_filter(env, sigma=.73))
# Quantize to 1/100 mm. Geometry and collision maps share a local frame.
with (out/'pinna.bin').open('wb') as f:
    np.array([len(mesh.vertices),len(mesh.faces)],dtype='<u4').tofile(f)
    np.round(np.column_stack([mesh.vertices*100, accessibility*10000])).astype('<i2').tofile(f)
    np.array(mesh.faces,dtype='<u2').tofile(f)
with (out/'contact.bin').open('wb') as f:
    np.round(np.array(heights)*100).astype('<i2').tofile(f)
print('Cavity / ridge', np.min(heights), np.max(heights))
