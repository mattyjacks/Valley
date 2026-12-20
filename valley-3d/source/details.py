"""Valley-specific coiffure, hardware, nails, brow hair, lashes, and tattoo."""
from math import cos, sin, pi
import random

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from meshkit import Surface, catmull


def build_details(verts,groups,weights,rig,info,joints,col,mats,lip):
    body_faces = [[i for i,_ in f] for f in groups["body"]]
    bvh = BVHTree.FromPolygons(verts.tolist(),body_faces)

    def front(x,z,lift=.0007):
        result, normal, index,_ = bvh.ray_cast((x,-.55,z),(0,1,0),.72)
        if result is None:
            return Vector((x,-.13,z)),None
        return result+normal*lift, index

    def from_body(index, default):
        if index is None:
            return default
        merged = {}
        for i in body_faces[index]:
            for bone,value in weights[i].items():
                merged[bone] = merged.get(bone,0)+value
        return merged or default

    rng = random.Random(43173)
    scalp = Surface()
    # Varies the hairline from the center part to the temples and down the nape.
    n, m = 68, 22
    scalp_rows = []
    for i in range(m+1):
        row = []
        for j in range(n):
            a=2*pi*j/n
            rear = (1-cos(a))*.5
            ph=(.01+i/m)*(.93+.95*rear+.19*abs(sin(a)))
            rx=.087+.004*rear
            ry=.103
            row.append((rx*sin(a)*sin(ph),-.042-ry*cos(a)*sin(ph),1.52+.107*cos(ph)))
        scalp_rows.append(row)
    scalp.rings(scalp_rows,"head",caps=False)
    # Close both boundaries underneath the adjoining coiffure.
    scalp.quad(list(range(n))[::-1],[(.5,1)]*n)
    scalp.quad(list(range(m*n,(m+1)*n)),[(.5,0)]*n)
    scalp.faces=[f[::-1] for f in scalp.faces]
    scalp.uvs=[u[::-1] for u in scalp.uvs]
    scalp.build("Hair · sculpted scalp volume",[mats["hair"]],col["hair"],rig)

    locks = Surface()
    def weighted(p,region,side):
        z=p[2]
        swing = np.clip((1.47-z)/.090,0,1)
        tip = np.clip((1.301-z)/.13,0,1)
        suffix = "" if region=="back" else "_"+side
        return {"head":float(1-swing),f"hair_{region}_1{suffix}":float(swing*(1-tip)),
                f"hair_{region}_2{suffix}":float(swing*tip)}

    def lock(path, width, depth, region, side, count, phase):
        line=catmull(path,count)
        rad=[]
        for i in range(count):
            t=i/(count-1)
            w=(.28+.72*min(t*5,1))*(1-.96*t**5)
            rad.append((width*w,depth*(.47+.53*w)*(1-.91*t**7)))
        locks.tube(line,rad,lambda p,_:weighted(p,region,side),sides=6,
                   uv_offset=phase,uv_span=.19)

    # Back curtain. Overlapping broad sculpted locks cover the occipital and rear shoulder volumes.
    for i in range(38):
        a = -1.57+3.14*i/37
        s=sin(a); c=cos(a)
        shift = rng.uniform(-.007,.007)
        z_end=1.117+.092*abs(s)**3+rng.uniform(-.048,.038)
        lock([(s*.035,-.034+c*.063,1.622-.025*abs(s)),
              (s*.073,-.044+c*.097,1.584),
              (s*.091,-.030+c*.119,1.491),
              (s*.097,-.010+c*.115,1.400),
              (s*.126+shift,.031+c*.079,1.281),
              (s*.119-shift,.032+c*.079,z_end)],.016+rng.random()*.005,.0115,
             "back" if abs(s)<.8 else "side","left" if s>0 else "right",23,rng.random())
    # Left and right wings fan from the visible center part to the collarbone.
    for sign,side in ((1,"left"),(-1,"right")):
        for i in range(17):
            t=i/16
            z_end=1.126+.164*t+rng.uniform(-.025,.028)
            lock([(sign*(.0015+.006*t),-.113+.102*t,1.584+.043*t),
                  (sign*(.039+.011*t),-.137+.065*t,1.577+.031*t),
                  (sign*(.064+.028*t),-.139+.081*t,1.536+.036*t),
                  (sign*(.080+.020*t),-.106+.084*t,1.475+.021*t),
                  (sign*(.085+.026*t),-.084+.107*t,1.369),
                  (sign*(.107+.040*t),-.088+.126*t,1.278),
                  (sign*(.091+.066*t),-.108+.138*t,z_end)],
                 .0120+.0023*t,.0088,"front" if t<.60 else "side",side,25,rng.random())
        for i in range(8):
            t=i/8
            lock([(sign*(.007+.014*t),-.113+.119*t,1.590+.043*t),
                  (sign*(.050+.021*t),-.143+.074*t,1.562+.040*t),
                  (sign*(.082+.017*t),-.132+.085*t,1.475),
                  (sign*(.094+.023*t),-.114+.102*t,1.351),
                  (sign*(.117+.033*t),-.128+.102*t,1.236-.062*(1-t))],
                 .0014+.0011*t,.0017,"front",side,22,rng.random())
    locks.build("Hair · layered tapered locks and flyaways",[mats["hair"]],col["hair"],rig)

    gear = Surface()
    arch = [( .103*cos(a),-.037,1.491+.144*sin(a)) for a in np.linspace(.11,pi-.11,42)]
    gear.tube(arch,(.014,.006),"head",0,10,axis=(0,1,0))
    inner = [( .098*cos(a),-.045,1.493+.136*sin(a)) for a in np.linspace(.34,pi-.34,31)]
    gear.tube(inner,(.011,.004),"head",1,8,axis=(0,1,0))
    for sign in (1,-1):
        gear.tube([(sign*.098,-.036,1.545),(sign*.101,-.041,1.525),(sign*.108,-.045,1.503)],
                  (.010,.008),"head",0,10)
        gear.ellipsoid((sign*.100,-.037,1.482),(.020,.034,.042),"head",1,24,13)
        gear.ellipsoid((sign*.113,-.037,1.482),(.015,.032,.039),"head",0,24,13)
        gear.ellipsoid((sign*.123,-.038,1.482),(.007,.025,.032),"head",0,24,11)
        line=[(sign*.1275,-.038+.0223*cos(a),1.482+.0285*sin(a)) for a in np.linspace(0,2*pi,46)]
        gear.tube(line,.00087,"head",2,6,axis=(1,0,0))
    boom = catmull([(-.122,-.053,1.461),(-.112,-.099,1.436),(-.071,-.142,1.422),(-.048,-.153,1.422)],25)
    gear.tube(boom,.0029,"mic",0,10)
    gear.ellipsoid((-.046,-.154,1.421),(.010,.0045,.0048),"mic",1,20,10)
    gear.build("Headset · arch, cushions, cups and microphone",
               [mats["headset"],mats["pads"],mats["led"]],col["gear"],rig)

    collar = Surface()
    center = Vector((0,-.035,1.359))
    profile = [(-.010,.0010),(-.009,.0038),(.008,.0038),(.010,.0010),(.008,-.0006),(-.009,-.0006)]
    rows=[]
    for a in np.linspace(0,2*pi,97):
        direction=Vector((sin(a),-cos(a),0))
        z0=-.007*cos(a)
        row=[]
        for dz,dd in profile:
            target=center+Vector((0,0,z0+dz))
            hit,_,_,_=bvh.ray_cast(target+direction*.14,-direction,.145)
            radius=max(.028,min(.070,(hit-target).length if hit is not None else .042))
            row.append(target+direction*(radius+.0042+dd))
        rows.append(row)
    def neck_weights(p,_=0):
        _,_,idx,_=bvh.find_nearest(Vector(p))
        return from_body(idx,{"neck":.55,"upper_chest":.45})
    collar.rings(rows,neck_weights,caps=False)
    for k in (1,2):
        collar.tube([row[k] for row in rows],.00058,neck_weights,sides=5,axis=(0,0,1))
    z0=1.3515
    for off in (-1,1):
        collar.tube(catmull([(-.018,-.091,z0+off*.008),(-.006,-.096,z0+off*.009),
                             (.004,-.097,z0+off*.008)],16),.00125,{"neck":.44,"upper_chest":.56},1,sides=7)
    buckle=[(-.022,-.092,z0-.007),(-.023,-.093,z0+.006),(-.019,-.094,z0+.009),
            (.006,-.099,z0+.009),(.009,-.099,z0+.005),(.009,-.099,z0-.007),
            (.006,-.099,z0-.009),(-.019,-.094,z0-.009),(-.022,-.092,z0-.007)]
    collar.tube(catmull(buckle,42),.0015,{"neck":.44,"upper_chest":.56},1,sides=8)
    collar.tube([(.008,-.101,z0),(-.006,-.101,z0)],.00095,{"neck":.44,"upper_chest":.56},1,sides=8)
    collar.build("Collar · coated leather and satin nickel buckle",[mats["collar"],mats["chrome"]],col["gear"],rig)

    heart=Surface()
    cx,cz=.029,1.051
    p,index=front(cx,cz,.0017)
    center_id=heart.point(p,from_body(index,"spine"))
    contour=[]
    for a in np.linspace(0,2*pi,60,endpoint=False):
        dx=16*sin(a)**3
        dz=13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a)
        p,index=front(cx+dx*.00069,cz+dz*.00069,.0017)
        contour.append(heart.point(p,from_body(index,"spine")))
    for i,j in zip(contour,contour[1:]+contour[:1]):
        heart.quad([center_id,j,i],[(.5,.5),(0,0),(1,0)])
    heart.build("casual__Tattoo · skin-weighted red heart",[mats["tattoo"]],col["casual"],rig)

    brows=Surface()
    lashes=Surface()
    def nearest(p):
        _,_,idx,_ = bvh.find_nearest(Vector(p))
        return min(body_faces[idx],key=lambda i:(Vector(verts[i])-Vector(p)).length)
    for sign,side in ((1,"left"),(-1,"right")):
        ex,ey,ez=joints[side[0]+"-eye"]
        top,bottom=[],[]
        for t in np.linspace(0,1,24):
            px=sign*(.011+.050*t)
            pz=ez+.019+.010*sin(pi*t*.93)-.006*t
            w=(.0004+.00275*sin(pi*t)**.55)*(1-.43*t)
            top.append(brows.point(front(px,pz+w,.00091)[0],"head"))
            bottom.append(brows.point(front(px,pz-w,.00091)[0],"head"))
        for k in range(len(top)-1):
            poly=[bottom[k],bottom[k+1],top[k+1],top[k]]
            if sign<0: poly=poly[::-1]
            brows.quad(poly,[(0,0),(1,0),(1,1),(0,1)])
        for i in range(48):
            t=(i+.3)/48
            px=sign*(.011+.050*t)
            pz=ez+.019+.010*sin(pi*t*.93)-.006*t
            length=.002+.003*(1-t)
            path=[front(px+sign*length*f, pz+(f-.3)*(.0040-.0028*t)
                        +rng.uniform(-.0005,.0005),.00052)[0] for f in (0,.44,1)]
            brows.tube(path,[.00016,.00028,.000035],"head",sides=4)
        upper=[]
        for i in range(29):
            t=i/28
            x0=ex+sign*(t-.5)*.034
            z0=ez+.0020+.0050*sin(pi*t)+.0034*(t-.5)
            p=front(x0,z0,.00065)[0]
            p.y = min(p.y,ey-.015+abs(t-.5)*.010)
            upper.append(p)
        lashes.tube(upper,[.00029+.00062*sin(pi*i/28)**.62 for i in range(29)],"head",sides=6)
        for i in range(6,28):
            t=i/28
            p=upper[i]
            end=p+Vector((sign*(.0007+.0022*t),-.0005,.0010+.0030*sin(pi*t*.74)))
            middle=p.lerp(end,.52)+Vector((0,-.0012,-.0005))
            lashes.tube([p,middle,end],[.00021,.00014,.000018],"head",sides=4)
    brow_obj=brows.build("Brows · individually tapered hairs",[mats["brow"]],col["body"],rig)
    lash_obj=lashes.build("Lashes · lash line and upper lashes",[mats["brow"]],col["body"],rig)

    nails=Surface()
    for side in ("left","right"):
        for finger in ("thumb","index","middle","ring","pinky"):
            bone=f"{finger}_distal_{side}"
            start,end,_=info[bone]
            v=Vector(end-start).normalized()
            if finger=="thumb":
                normal=Vector((.56 if side=="left" else -.56,.7,.43)).normalized()
            else:
                normal=Vector((.14 if side=="left" else -.14,-.29,.95)).normalized()
            width=v.cross(normal).normalized()
            normal=width.cross(v).normalized()
            rows=[]
            for j in range(8):
                f=.34+.59*j/7
                base=Vector(start).lerp(Vector(end),f)
                hit,_,_,_=bvh.ray_cast(base+normal*.019,-normal,.022)
                if hit is None:
                    hit=base+normal*.0044
                point=hit+normal*.0007
                r=(.0038 if finger not in ("thumb","pinky") else .0031)*(.55+.45*sin(pi*j/7))
                rows.append([point+width*r*cos(a)+normal*.0008*sin(a)
                             for a in np.linspace(0,2*pi,12,endpoint=False)])
            nails.rings(rows,bone)
    nails.build("Hands · ten skinned nail plates",[mats["nails"]],col["body"],rig)

    extras=[]
    for obj,names in ((brow_obj,("brows_raised","brows_lowered","brows_worried","brows_angry")),
                      (lash_obj,("blink_left","blink_right","eyes_wide","eyes_happy","wink_left","wink_right","laugh"))):
        indices=np.array([nearest(v.co) for v in obj.data.vertices])
        extras.append((obj,names,(indices,indices,np.zeros((len(indices),1)))))
    return extras
