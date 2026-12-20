"""Bake the skin atlas and generate the tileable material maps (Pillow, NumPy, SciPy)."""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

OUT = Path(__file__).resolve().parents[1] / "textures"


def write(name, pixels):
    OUT.mkdir(exist_ok=True)
    Image.fromarray(np.clip(pixels * 255 + .5, 0, 255).astype(np.uint8)).save(
        OUT / (name + ".png"), compress_level=5)


def grid(n):
    return np.meshgrid((np.arange(n, dtype=np.float32) + .5) / n,
                       (np.arange(n, dtype=np.float32) + .5) / n)


def rgb(base, detail):
    return np.array(base, dtype=np.float32)[None, None, :] + detail[:, :, None]


def normal(height, strength):
    # png rows go down, glTF tangent-space Y goes toward increasing texture V.
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * strength
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * strength
    normal = np.stack((-dx, dy, np.ones_like(dx)), axis=-1)
    return .5 + .5 * normal / np.linalg.norm(normal, axis=-1, keepdims=True)


def orm(rough, occlusion=1, metal=0):
    return np.stack((np.broadcast_to(occlusion, rough.shape), rough,
                     np.broadcast_to(metal, rough.shape)), axis=-1)


def vertex_channels(vertices, eye, lip):
    x, y, z = vertices.T
    ax = abs(x)
    front = np.clip((-y - .075) / .037, 0, 1)
    ex, _, ez = eye
    _, ly, lz = lip
    def bulb(u, v, a, b, sx, sy):
        return np.exp(-((u-a)/sx)**2 - ((v-b)/sy)**2)
    rosy = front * (.35*bulb(ax,z,.046,ez-.022,.027,.026)
                     + .52*bulb(ax,z,0,ez-.021,.018,.018))
    rosy += .55*bulb(ax,z,.072,ez-.015,.016,.027)
    rosy += .48*bulb(ax,z,.458,1.004,.038,.038)
    rosy += .20*bulb(ax,z,.306,1.10,.035,.035)
    width = .028
    taper = np.maximum(0, 1 - (ax/width)**2)
    bow = .0018 * bulb(ax,z,.008,lz,.006,.2) - .0007
    upper = lz + (.0083+bow) * taper**.65
    lower = lz - .0102 * taper**.56
    vermilion = np.clip((upper-z)/.0021,0,1)*np.clip((z-lower)/.0017,0,1)
    vermilion *= np.clip((ly+.020-y)/.012,0,1)*np.clip((width-ax)/.003,0,1)
    crease = front*bulb(ax,z,ex,ez+.009,.023,.005) * .33
    nostril = front*bulb(ax,z,.008,ez-.031,.005,.0026) * .6
    base = np.array([.804, .593, .522])
    color = base + rosy[:, None]*[.075,-.048,-.034]
    color = color*(1-vermilion[:,None]*.78) + vermilion[:,None]*.78*[.62,.302,.282]
    color -= (crease + nostril)[:,None]*[.22,.225,.215]
    rough = .51-.16*vermilion - .045*rosy + .12*bulb(ax,z,.45,1,.07,.10)
    return np.column_stack((color, rough, vermilion))


def skin(vertices, uv, faces, eye, lip, n=2048):
    channels = vertex_channels(vertices, eye, lip)
    atlas = np.zeros((n,n,5),np.float32)
    filled = np.zeros((n,n),bool)
    for polygon in faces:
        for i in range(1,len(polygon)-1):
            vi, ti = zip(polygon[0],polygon[i],polygon[i+1])
            p = uv[list(ti)]*[n-1,1-n]+[0,n-1]
            lo = np.maximum(np.floor(p.min(axis=0)).astype(int),0)
            hi = np.minimum(np.ceil(p.max(axis=0)).astype(int)+1,n)
            xx,yy = np.meshgrid(np.arange(lo[0],hi[0]),np.arange(lo[1],hi[1]))
            ax,ay = p[1]-p[0]
            bx,by = p[2]-p[0]
            det = ax*by-ay*bx
            if abs(det)<1e-7:
                continue
            dx,dy = xx-p[0,0],yy-p[0,1]
            u,v = (dx*by-dy*bx)/det,(dy*ax-dx*ay)/det
            inside = (u>=-1e-5)&(v>=-1e-5)&(u+v<=1.00001)
            vals = channels[list(vi)]
            atlas[yy[inside],xx[inside]] = vals[0]+u[inside,None]*(vals[1]-vals[0])+v[inside,None]*(vals[2]-vals[0])
            filled[yy[inside],xx[inside]] = True
    distance, idx = distance_transform_edt(~filled, return_indices=True)
    padding = (~filled)&(distance<=18)
    atlas[padding] = atlas[idx[0][padding], idx[1][padding]]
    atlas[(~filled)&(~padding)] = [.773,.560,.466,.51,0]
    rng = np.random.default_rng(9442)
    grain = gaussian_filter(rng.normal(0,1,(n,n)).astype(np.float32), .73, mode="wrap")
    x,y = grid(n)
    write("skin-base",atlas[:,:,:3]+grain[:,:,None]*.007)
    write("skin-normal",normal(grain+.32*atlas[:,:,4]*np.sin(x*2*np.pi*230),.13))
    write("skin-orm",orm(atlas[:,:,3]+grain*.015))


def tiles():
    x,y = grid(1024)
    rng = np.random.default_rng(471)
    grain = rng.normal(0,1,x.shape).astype(np.float32)
    definitions = [
        ("tank", (.89,.873,.838), 96, 26, .73),
        ("suiting", (.918,.901,.875), 91, 93, .67),
        ("shorts", (.858,.841,.808), 72, 104, .79),
        ("collar", (.91,.886,.827), 104, 51, .55),
        ("headset", (.105,.122,.151), 36, 53, .54),
        ("tongue", (.48,.171,.188), 59, 67, .45),
    ]
    for name, base, u, v, rough in definitions:
        warp = np.cos(2*np.pi*u*x)
        weft = np.cos(2*np.pi*v*y)
        weave = .12*warp+.075*weft+.11*warp*weft+grain*.037
        write(name+"-base",rgb(base,weave*.08))
        write(name+"-normal",normal(weave,.68 if name != "headset" else .38))
        write(name+"-orm",orm(rough+.08*weave,1-.08*(.3-weave)))
    root = np.exp(-7.1*(1-y))
    filament = (
        .062*np.sin(2*np.pi*(x*33+.035*np.sin(2*np.pi*y)))+
        .024*np.sin(2*np.pi*(x*77+.11*np.sin(2*np.pi*y)))+
        .021*np.cos(2*np.pi*x*131)+.013*np.cos(2*np.pi*x*205))
    hair = rgb((.735,.621,.462),filament*.48) + root[:,:,None]*[-.240,-.202,-.152]
    write("hair-base",hair)
    write("hair-normal",normal(filament,1.1))
    write("hair-orm",orm(.49+.20*filament+.07*root))
    # Diamond repeat is 1 cm × 1 cm. Alpha includes a small antialiased transition.
    x,y = grid(512)
    d1 = abs((x+y+.5)%1-.5)
    d2 = abs((x-y+.5)%1-.5)
    radius = .052
    t1,t2 = np.clip(d1/radius,0,1), np.clip(d2/radius,0,1)
    h1,h2 = np.sqrt(1-t1*t1),np.sqrt(1-t2*t2)
    thread = np.maximum(h1,h2) + .13*np.minimum(h1,h2)
    alpha = np.clip((radius+.004-np.minimum(d1,d2))/.008,0,1)
    fiber = .010*np.sin(2*np.pi*42*(x+.08*np.sin(2*np.pi*y)))
    net_color = rgb((.092,.079,.075), .031 * thread + fiber)
    write("fishnet-base",np.dstack((net_color,alpha)))
    write("fishnet-alpha",alpha)
    write("fishnet-normal",normal(.76*thread+fiber, 2.2))
    write("fishnet-orm",orm(.68-.18*thread,.99-.19*np.minimum(h1,h2)))
    write("fishnet-roughness",.68-.18*thread)
    write("fishnet-ao",.99-.19*np.minimum(h1,h2))


if __name__ == "__main__":
    tiles()
