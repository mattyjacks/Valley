"""Build Valley with Blender 5.1. Run with stock Blender or its bpy wheel."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from collections import Counter, defaultdict
from math import atan2, cos, pi, sin
import argparse
import json

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from meshkit import BASE, DIST, Surface, catmull, delta, load_obj, polygon_normals
import textures


def collection(name):
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    return group


def material(name, color, rough, metal=0, maps=None, normal_strength=1, emission=None, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color,1)
    mat.use_nodes = True
    mat.use_backface_culling = not alpha
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color,1)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    if emission:
        shader.inputs["Emission Color"].default_value = (*emission[0],1)
        shader.inputs["Emission Strength"].default_value = emission[1]
    if maps:
        def image(suffix, data=False):
            node = nodes.new("ShaderNodeTexImage")
            node.label = maps + " " + suffix
            node.image = bpy.data.images.load(str(textures.OUT / f"{maps}-{suffix}.png"), check_existing=True)
            node.image.colorspace_settings.name = "Non-Color" if data else "sRGB"
            return node
        base = image("base")
        base.location = (-650, 240)
        links.new(base.outputs["Color"], shader.inputs["Base Color"])
        if alpha:
            # glTF exporter recognizes the binary Math comparison as MASK.
            clip = nodes.new("ShaderNodeMath")
            clip.operation = "GREATER_THAN"
            clip.inputs[1].default_value = .46
            links.new(base.outputs["Alpha"], clip.inputs[0])
            links.new(clip.outputs[0], shader.inputs["Alpha"])
        normal = image("normal", True)
        normal.location = (-650,-45)
        transform = nodes.new("ShaderNodeNormalMap")
        transform.inputs["Strength"].default_value = normal_strength
        links.new(normal.outputs["Color"],transform.inputs["Color"])
        links.new(transform.outputs[0],shader.inputs["Normal"])
        packed = image("orm", True)
        packed.location = (-650,-338)
        split = nodes.new("ShaderNodeSeparateColor")
        links.new(packed.outputs[0],split.inputs[0])
        links.new(split.outputs["Green"],shader.inputs["Roughness"])
        if metal:
            links.new(split.outputs["Blue"],shader.inputs["Metallic"])
        settings = bpy.data.node_groups.get("glTF Material Output")
        if not settings:
            settings = bpy.data.node_groups.new("glTF Material Output","ShaderNodeTree")
            settings.interface.new_socket(name="Occlusion",in_out="INPUT",socket_type="NodeSocketFloat")
        output = nodes.new("ShaderNodeGroup")
        output.node_tree = settings
        output.location = (285,-260)
        links.new(split.outputs["Red"],output.inputs["Occlusion"])
    return mat


TORSO = {"root":"root","spine05":"hips","spine04":"spine","spine03":"chest",
         "spine02":"upper_chest","spine01":"upper_chest","neck01":"neck",
         "neck02":"neck","neck03":"neck","head":"head","jaw":"jaw",
         "tongue00":"jaw","tongue01":"jaw","tongue02":"jaw","tongue03":"jaw","tongue04":"jaw"}
CHAINS = ("thumb","index","middle","ring","pinky")


def skeleton(verts, rig_collection, joints):
    src = json.loads((BASE/"rigs/default.mhskel").read_text())
    bones = src["bones"]

    def endpoints(name):
        return tuple(verts[src["joints"][bones[name][key]]].mean(axis=0) for key in ("head","tail"))

    info = {}
    def entry(name, start, end, parent):
        info[name] = (start,end,parent)

    ground = (0,0,0)
    hip = joints["pelvis"]
    spine = endpoints("spine04")[0]
    chest = endpoints("spine03")[0]
    upper = endpoints("spine02")[0]
    neck = joints["neck"]
    head = endpoints("head")[0]
    entry("root",ground,(0,0,.18),None)
    for name,start,end,parent in [
        ("hips",hip,spine,"root"),("spine",spine,chest,"hips"),("chest",chest,upper,"spine"),
        ("upper_chest",upper,neck,"chest"),("neck",neck,head,"upper_chest"),
        ("head",head,head+[0,0,.13],"neck"),("jaw",*endpoints("jaw"),"head"),
    ]:
        entry(name,start,end,parent)

    mapping = TORSO.copy()
    for short, suffix in (("L","left"),("R","right")):
        side = short.lower()
        def hand_entry(label, start, end, parent):
            entry(label+"_"+suffix,start,end,parent)
        clavicle = joints[side+"-clavicle"]
        shoulder = joints[side+"-shoulder"]
        elbow = joints[side+"-elbow"]
        wrist = joints[side+"-hand"]
        hand_entry("clavicle",clavicle,shoulder,"upper_chest")
        hand_entry("upper_arm",shoulder,elbow,"clavicle_"+suffix)
        hand_entry("forearm",elbow,wrist,"upper_arm_"+suffix)
        hand_entry("hand",wrist,endpoints("wrist."+short)[1],"forearm_"+suffix)
        eye = joints[side+"-eye"]
        hand_entry("eye",eye,eye+[0,-.04,0],"head")
        thigh = joints[side+"-upper-leg"]
        hand_entry("thigh",thigh,thigh+[0,0,-.13],"hips")
        conversion = {"clavicle":"clavicle","shoulder01":"clavicle",
                      "upperarm01":"upper_arm","upperarm02":"upper_arm","lowerarm01":"forearm",
                      "lowerarm02":"forearm","wrist":"hand","eye":"eye",
                      "pelvis":"hips","upperleg01":"thigh","upperleg02":"thigh",
                      "breast":"upper_chest"}
        for i in range(1,5):
            conversion[f"metacarpal{i}"] = "hand"
        for finger_index,finger in enumerate(CHAINS,1):
            parent = "hand_"+suffix
            segments = ("metacarpal","proximal","distal") if finger == "thumb" else ("proximal","middle","distal")
            for i,segment in enumerate(segments,1):
                label = finger+"_"+segment
                key = f"finger{finger_index}-{i}"
                hand_entry(label,*endpoints(key+"."+short),parent)
                parent = label+"_"+suffix
                conversion[key] = label
        for original, replacement in conversion.items():
            mapping[original+"."+short] = replacement if replacement in ("hips","upper_chest") else replacement+"_"+suffix
        s = 1 if short == "L" else -1
        for lock,y in (("front",-.12),("side",-.012)):
            start = (s*.088,y,1.41)
            middle = (s*.113,y+.014,1.26)
            end = (s*.115,y+.023,1.10)
            hand_entry("hair_"+lock+"_1",start,middle,"head")
            hand_entry("hair_"+lock+"_2",middle,end,f"hair_{lock}_1_{suffix}")
    entry("hair_back_1",(0,.056,1.44),(0,.09,1.27),"head")
    entry("hair_back_2",(0,.09,1.27),(0,.099,1.10),"hair_back_1")
    entry("mic",(-.092,-.047,1.473),(-.053,-.143,1.425),"head")
    data = bpy.data.armatures.new("Valley Skeleton")
    rig = bpy.data.objects.new("Valley Rig",data)
    rig_collection.objects.link(rig)
    rig.show_in_front = True
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for name,(start,end,parent) in info.items():
        bone = data.edit_bones.new(name)
        bone.head, bone.tail = start,end
        if parent:
            bone.parent = data.edit_bones[parent]
        if any(name.startswith(finger+"_") for finger in CHAINS):
            bone.align_roll(Vector((0,0,1)))
    bpy.ops.object.mode_set(mode="OBJECT")
    rig.select_set(False)
    weights = [defaultdict(float) for _ in verts]
    src_weights = json.loads((BASE/"rigs/default_weights.mhw").read_text())["weights"]
    for old,pairs in src_weights.items():
        name = mapping.get(old,"head" if any(old.startswith(prefix) for prefix in
                           ("risorius","temporalis","oris","orbicularis","oculi","levator","special")) else None)
        if name:
            for vertex,value in pairs:
                weights[vertex][name] += value
    return rig, info, weights


def blend(a,b,t):
    return {key:a.get(key,0)*(1-t)+b.get(key,0)*t for key in a.keys()|b.keys()}


def build_shell(vertices, face_list, weights, normals, mask, uv_func, offset=0, thick=0):
    """Clip shared edges once and keep identical positions, weights and UVs on both sides."""
    output, indices, sources, border = Surface(), {}, [], Counter()
    def point(a,b,t):
        pair = tuple(sorted((a,b)))
        if pair not in indices:
            p = vertices[a]*(1-t)+vertices[b]*t
            n = normals[a]*(1-t)+normals[b]*t
            d = offset(p,n) if callable(offset) else offset
            indices[pair] = output.point(p+n*d, blend(weights[a],weights[b],t))
            sources.append((a,b,t,n))
        return indices[pair]

    for face in face_list:
        poly, tex = [], []
        for (a,ta),(b,tb) in zip(face[-1:]+face[:-1],face):
            if (mask[a]>=0) != (mask[b]>=0):
                t = mask[a]/(mask[a]-mask[b])
                poly.append(point(a,b,t))
                tex.append((a,b,t,ta,tb))
            if mask[b]>=0:
                poly.append(point(b,b,0))
                tex.append((b,b,0,tb,tb))
        if len(poly)<3 or len(set(poly))!=len(poly):
            continue
        coords = uv_func(tex,np.asarray([output.points[i] for i in poly]))
        output.quad(poly,coords)
        for a,b,ua,ub in zip(poly,poly[1:]+poly[:1],coords,coords[1:]+coords[:1]):
            key = tuple(sorted((a,b)))
            if key not in border:
                border[key] = (a,b,ua,ub)
            else:
                border[key] = None
    if thick:
        count = len(output.points)
        for j,(_,_,_,n) in enumerate(sources):
            output.point(np.array(output.points[j])-n*thick,output.weights[j])
        for f, coords in list(zip(output.faces,output.uvs)):
            output.quad([j+count for j in f[::-1]],coords[::-1])
        for edge in border.values():
            if edge:
                a,b,ua,ub = edge
                output.quad([a+count,b+count,b,a],[ua,ub,ub,ua])
    return output,sources,[e for e in border.values() if e]


def closed_crop(surface, edges):
    remaining = {a:(b,ua,ub) for a,b,ua,ub in edges
                 if abs(surface.points[a][2]-.827)<1e-6 and abs(surface.points[b][2]-.827)<1e-6}
    while remaining:
        first = next(iter(remaining))
        indices, uv, current = [],[],first
        while current in remaining:
            next_vertex,xy,_ = remaining.pop(current)
            indices.append(current)
            uv.append(tuple(xy))
            current = next_vertex
        if current == first and len(indices)>2:
            surface.quad(indices[::-1], uv[::-1])


def anatomy(verts,uv,groups,normals,weights,rig,collections, mats, joints):
    def from_uv(refs,_):
        return [tuple(uv[ta]*(1-t)+uv[tb]*t) for _,_,t,ta,tb in refs]

    def helper(name, bone, mat, label, y_offset=0):
        faces = groups[name]
        local = Surface()
        remap = {}
        for face in faces:
            for vid,_ in face:
                if vid not in remap:
                    remap[vid] = local.point(verts[vid]+[0,y_offset,0],bone)
            local.quad([remap[v] for v,_ in face],[tuple(uv[u]) for _,u in face])
        return local.build(label,[mat],collections["body"],rig),remap

    body,sources,borders = build_shell(verts,groups["body"],weights,normals,verts[:,2]-.827,from_uv)
    closed_crop(body,borders)
    obj = body.build("Skin · continuous face, hands and torso",[mats["skin"]],collections["body"],rig)
    eye = joints["l-eye"]
    # Center of the two closed lips, calibrated against the morphed source rings.
    lip = np.array([0,-.144,1.4375])
    eye_mesh = Surface()
    for sign,side in ((1,"left"),(-1,"right")):
        x,y,z = joints[side[0]+"-eye"]
        r = .0148
        eye_mesh.ellipsoid((x,y+.0012,z),(r,r,r),"eye_"+side,0,32,20)
        rows = []
        # Spherical cap, concentric rings for pupil, emissive stroma and dark limbus.
        radii = [.00012,.0014,.00235,.00315,.0040,.0048,.0055,.0060,.00628]
        table = []
        for i,rr in enumerate(radii):
            table.append([eye_mesh.point((x+rr*cos(a),y+.0012-(r*r-rr*rr)**.5-.00055,z+rr*sin(a)),
                                         "eye_"+side)
                          for a in np.linspace(0,2*pi,64,endpoint=False)])
        for k,(inner,outer) in enumerate(zip(table,table[1:])):
            for i in range(64):
                j=(i+1)%64
                slot = 1 if k<2 else 4 if k>5 else (2 if sin(i*17.19+k*3.8)>.19 else 3)
                eye_mesh.quad([inner[j],inner[i],outer[i],outer[j]],[(0,0),(0,1),(1,1),(1,0)],slot)
        eye_mesh.quad(table[0],[(.5,.5)]*64,1)
    eye_mesh.build("Eyes · sclera, cornea and radial irises",
                   [mats[key] for key in ("sclera","pupil","iris","iris_dark","limbus")],collections["body"],rig)

    upper,upper_map = helper("helper-upper-teeth","head",mats["teeth"],"Oral · upper teeth",.0035)
    lower,lower_map = helper("helper-lower-teeth","head",mats["teeth"],"Oral · lower teeth",.0015)
    tongue,tongue_map = helper("helper-tongue","head",mats["tongue"],"Oral · tongue",.003)
    inner = Surface()
    inner.ellipsoid((0,-.094,1.435),(.029,.023,.019),"head",sides=28)
    inner.build("Oral · cavity",[mats["mouth"]],collections["body"],rig)
    return obj,sources,((lower,lower_map),(tongue,tongue_map)),lip


def clothing(verts,uv,groups,normals,weights,rig,col,mats,joints):
    x,y,z = verts.T
    ax = abs(x)
    front = np.clip((.012-y)/.10,0,1)
    wrist_limit = np.full(len(verts),.17)
    for side,sign in (("l",1),("r",-1)):
        elbow,wrist=joints[side+"-elbow"],joints[side+"-hand"]
        direction=wrist-elbow
        direction/=np.linalg.norm(direction)
        # The wrist section is oblique in bind pose. Cut against its anatomical
        # plane so lifting a hand never pulls a skinned sleeve onto the thumb.
        arm=(sign*x>.18)
        wrist_limit[arm]=-(verts[arm]-wrist)@direction-.014
    def garment_uv(_, p, tile=.10):
        xx,yy,zz = p.T
        angle = np.arctan2(xx,-(yy+.021))
        if np.ptp(angle)>pi:
            angle = np.where(angle<0, angle+2*pi, angle)
        u = (.104*angle)/tile
        v = zz/tile
        if np.min(abs(xx))>.147 and abs(xx.mean())>.173:
            side = 1 if xx.mean()>0 else -1
            along = (abs(xx)-.155)*.66 + (1.275-zz)*.75
            rim = np.arctan2(yy+.020,np.abs(xx)-.155-(1.275-zz)*.82)
            if np.ptp(rim)>pi:
                rim = np.where(rim<0,rim+2*pi,rim)
            u,v = .043*rim/tile, along/tile
        return list(zip(u,v))

    def coat(label, mask, key, coll, gap, thickness, tile=.10, source_uv=False):
        def project(ref,p):
            if source_uv:
                return [tuple(66*(uv[ta]*(1-t)+uv[tb]*t)) for _,_,t,ta,tb in ref]
            return garment_uv(ref,p,tile)
        shell,_,edges = build_shell(verts,groups["body"],weights,normals,mask,
                                     project,gap,thickness)
        shell.build(label,[mats[key]],col[coll],rig)
        return shell,edges

    torso = np.minimum(.166-ax,.187-ax-(z-1.20)*.12)
    neck_line = 1.310 - front*(.114*np.maximum(0,1-(ax/.100)**3)) - (1-front)*.026*np.maximum(0,1-(ax/.100)**2)
    bottom = 1.091+.009*front
    armhole = .137 + .024*np.clip((z-1.16)/.12,0,1)-ax
    tank = np.minimum.reduce((z-bottom,neck_line-z,armhole,torso))
    coat("casual__Tank · rib knit",tank,"tank","casual",.0090,.0030)
    coat("business__Tank · smooth knit",tank,"tank_business","business",.0085,.0030)

    net_neck=1.321-.055*front*np.maximum(0,1-(ax/.083)**2)
    net_low=1.096+0*ax
    net = np.minimum(wrist_limit, net_neck-z)
    net = np.minimum(net,np.maximum(z-net_low,ax-.172))
    net = np.minimum(net,z-.927)
    # Give the tank top priority as the uppermost layer in the overlap.
    net_gap = lambda p,n: .0057 if p[2]>1.105 else .0050
    net_geometry,net_edges=coat("casual__Fishnet · alpha-cut threads",net,"fishnet","casual",net_gap,0,.010,True)
    # Reinforce exposed boundaries. Use the same skin weights as the cut shell.
    trim_net=Surface()
    edge_paths={a:b for a,b,_,_ in net_edges}
    while edge_paths:
        start=next(iter(edge_paths))
        path=[start]
        while path[-1] in edge_paths:
            nxt=edge_paths.pop(path[-1])
            path.append(nxt)
            if nxt==start:
                break
        if len(path)>2:
            trim_net.tube([net_geometry.points[i] for i in path],.0018,
                          lambda _,index:net_geometry.weights[path[index]],sides=5)
    trim_net.build("casual__Fishnet · bound edges",[mats["pads"]],col["casual"],rig)

    waist = 1.006 + .006*np.cos(ax*12)
    shorts = np.minimum(waist-z,z-.829)
    shorts = np.minimum(shorts, .291-ax)
    coat("Shorts · woven ivory",shorts,"shorts","body",.0065,.002)
    band = np.minimum.reduce((waist+.001-z,z-(waist-.032),.181-ax))
    coat("Shorts · reinforced waistband",band,"suiting","body",.008,.0025)

    collar_z=1.337-.023*front+.073*np.clip((ax-.074)/.07,0,1)
    open_front = np.where(y<-.030,ax-(.008+.43*np.maximum(0,z-1.135)),.11)
    jacket = np.minimum.reduce((np.maximum(z-.997,ax-.162),wrist_limit+.004,collar_z-z,open_front,z-.945))
    def ease(p,n):
        x1,y1,z1 = p
        fold = .0031*sin(z1*94+x1*26)*np.exp(-((abs(x1)-.312)/.077)**2)
        return .012+fold+.003*np.exp(-((z1-1.10)/.11)**2)
    jacket_shell,_=coat("business__Jacket · fitted body and sleeves",jacket,"suiting","business",ease,.006)
    tailoring = BVHTree.FromPolygons(jacket_shell.points,jacket_shell.faces)
    skin = BVHTree.FromPolygons(verts.tolist(),[[i for i,_ in f] for f in groups["body"]])
    def jacket_front(x,z,fallback,gap):
        hit,_,_,_=tailoring.ray_cast((x,-.42,z),(0,1,0),.32)
        if hit is None:
            hit,_,_,_=skin.ray_cast((x,-.42,z),(0,1,0),.36)
            return min(fallback,hit.y-.013 if hit is not None else fallback)-gap
        return min(fallback,hit.y)-gap

    detail = Surface()
    for sign,side in ((1,"left"),(-1,"right")):
        # Tailored notch. The folded panel has a separate closed underside.
        corners = np.array([[.058,-.068,1.296],[.093,-.084,1.264],[.099,-.112,1.217],
                            [.083,-.132,1.214],[.100,-.133,1.198],[.024,-.139,1.131],
                            [.041,-.113,1.235]])
        corners[:,0] *= sign
        for p in corners:
            p[1]=jacket_front(p[0],p[2],p[1],.004)
        c = corners.mean(axis=0)+[0,-.010,.004]
        def transfer(p):
            return {"upper_chest":float(np.clip((p[2]-1.16)/.12,.08,.94)),
                    "chest":float(1-np.clip((p[2]-1.16)/.12,.08,.94))}
        face = [detail.point(p,transfer(p)) for p in corners]
        underside = [detail.point(p+[0,.006,0],transfer(p)) for p in corners]
        middle = detail.point(c,transfer(c))
        for i,j in zip(range(len(face)),list(range(1,len(face)))+[0]):
            polys = ([middle,face[i],face[j]],[face[i],underside[i],underside[j],face[j]])
            for poly in polys:
                if sign<0: poly=poly[::-1]
                detail.quad(poly,[(detail.points[k][0]*7,detail.points[k][2]*7) for k in poly])
        detail.quad(underside[::-1] if sign>0 else underside,[(.1,.1)]*len(underside))
    detail.build("business__Lapel panels · rolled notch",[mats["suiting"]],col["business"],rig)

    trim = Surface()
    for z0 in (1.112,1.063,1.014):
        trim.ellipsoid((.020,jacket_front(.020,z0,-.100,.004),z0),(.0057,.0025,.0057),"chest" if z0>1.09 else "spine",
                       sides=14,levels=7)
    trim.build("business__Buttons · pearl",[mats["collar"]],col["business"],rig)

def attach_shapes(obj,sources,base,accessories,extras):
    folder = BASE/"targets/expression/units/caucasian"
    units = {p.stem:delta(p,len(base)) for p in folder.glob("*.target")}
    blink_l,blink_r = "eye-left-closure","eye-right-closure"
    smile,pull,open_m = "mouth-upward-retraction","mouth-corner-puller","mouth-open"
    purse,press,depress = "mouth-pursing","mouth-compression","mouth-depression"
    eye_l,eye_r = "eye-left-opened-up","eye-right-opened-up"
    def sym(action):
        return {f"eyebrows-{side}-{action}":1 for side in ("left","right")}
    recipes = {
        "blink_left":{blink_l:1.28},"blink_right":{blink_r:1.28},
        "eyes_wide":{eye_l:.52,eye_r:.52},"eyes_happy":{blink_l:.40,blink_r:.40},
        "wink_left":{blink_l:1.29,smile:.15},"wink_right":{blink_r:1.29,smile:.15},
        "brows_raised":sym("up"),"brows_lowered":sym("down"),
        "brows_worried":sym("inner-up"),"brows_angry":{"eyebrows-left-down":.85,"eyebrows-right-down":.85},
        "nose_scrunch":{"nose-left-elevation":.72,"nose-right-elevation":.72,"nose-compression":.20},
        "smile":{smile:.55,pull:.39},"big_smile":{smile:.82,pull:.53,open_m:.29},
        "laugh":{smile:.76,pull:.49,open_m:.69,blink_l:.21,blink_r:.21},
        "smirk_left":{smile:.79,pull:.44},"smirk_right":{smile:.79,pull:.44},
        "sad_mouth":{depress:.61,"mouth-depression-retraction":.4},
        "pout":{purse:.48,"mouth-protusion":.39,depress:.23},
        "lips_pursed":{purse:.82,"mouth-protusion":.32},
        "jaw_open":{open_m:.88},"jaw_left":{},"jaw_right":{},"jaw_forward":{},
        "viseme_rest":{},"viseme_closed":{press:.58},"viseme_fv":{open_m:.23,"mouth-retraction":.29},
        "viseme_sz":{open_m:.15,pull:.33},"viseme_slight":{open_m:.23},
        "viseme_eh":{open_m:.37,pull:.33},"viseme_ah":{open_m:.82},
        "viseme_ee":{open_m:.32,pull:.60,smile:.38},
        "viseme_oh":{open_m:.51,purse:.39},"viseme_oo":{purse:.68,open_m:.26,"mouth-protusion":.26},
        "viseme_tongue":{open_m:.42,"mouth-parling":.15},
        "cheek_raise":{pull:.32,smile:.54},"cheek_puff":{},
        "chin_raise":{press:.45,"mouth-elevation":.41},
    }
    x,y,z = base.T
    front = np.clip((-.058-y)/.048,0,1)
    jaw = np.exp(-((z-1.422)/.035)**2-(x/.061)**4)*front
    opening = {"jaw_open":1,"big_smile":.31,"laugh":.78,"viseme_fv":.20,"viseme_sz":.13,
               "viseme_slight":.24,"viseme_eh":.42,"viseme_ah":.94,"viseme_ee":.34,
               "viseme_oh":.58,"viseme_oo":.29,"viseme_tongue":.48}
    targets = []
    for name, recipe in recipes.items():
        d = sum((units[unit]*weight for unit,weight in recipe.items()), np.zeros_like(base))
        if name.startswith("smirk"):
            d *= np.clip(.5 + x*(26 if name.endswith("left") else -26),0,1)[:,None]
        if name in ("jaw_left","jaw_right"):
            d[:,0] = jaw*(.005 if name.endswith("left") else -.005)
        if name == "jaw_forward":
            d[:,1] = -.006*jaw
        if name == "cheek_puff":
            d[:,1] = -.006*front*np.exp(-((z-1.453)/.024)**2-((abs(x)-.039)/.014)**2)
        targets.append((name,d))
    def add_to(object_,targets_,references):
        coords = np.asarray([tuple(vertex.co) for vertex in object_.data.vertices])
        object_.shape_key_add(name="Basis")
        for name,d in targets_:
            if d is None:
                d = np.zeros_like(coords)
            elif references is not None:
                a,b,t=references
                d = d[a]*(1-t)+d[b]*t
            sh = object_.shape_key_add(name=name)
            sh.data.foreach_set("co",(coords+d).astype(np.float32).ravel())
    a,b,t,_ = zip(*sources)
    add_to(obj,targets,(np.array(a),np.array(b),np.array(t)[:,None]))
    for object_,mapping in accessories:
        mouth = []
        for name,amount in opening.items():
            d = np.repeat([[0,.0031*amount,-.016*amount]],len(mapping),axis=0)
            if name=="viseme_tongue" and "tongue" in object_.name:
                d[:,1] -= .011
            mouth.append((name,d))
        add_to(object_,mouth,None)
    for object_,targets_,refs in extras:
        named = [(name,dict(targets)[name]) for name in targets_]
        add_to(object_,named,refs)
    return recipes


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reuse-textures",action="store_true")
    parser.add_argument("--no-unpacked",action="store_true")
    cli = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else sys.argv[1:]
    args = parser.parse_args(cli)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.render.fps = 30
    verts,uv,groups = load_obj(BASE/"3dobjs/base.obj")
    for name,weight in [
        ("macrodetails/caucasian-female-young",1),("macrodetails/universal-female-young-averagemuscle-averageweight",1),
        ("head/head-scale-horiz-incr",.17),("chin/chin-width-decr",.31),
        ("nose/nose-width2-decr",.26),("mouth/mouth-lowerlip-height-incr",.30),
        ("mouth/mouth-upperlip-height-incr",.28),
        ("breast/female-young-averagemuscle-averageweight-mincup-averagefirmness",.56),
        ("breast/nipple-point-decr",1),
    ]:
        verts += weight*delta(BASE/f"targets/{name}.target",len(verts))
    verts[:,2] -= verts[:13380,2].min()
    # Relax the central chest rings into one smooth contour, including under the knit.
    neighbors=defaultdict(set)
    for face in groups["body"]:
        ids=[i for i,_ in face]
        for i,j in zip(ids,ids[1:]+ids[:1]):
            neighbors[i].add(j)
            neighbors[j].add(i)
    xx,yy,zz=verts.T
    chest=(zz>1.132)&(zz<1.255)&(yy<-.067)&(abs(xx)<.121)
    active=np.flatnonzero(chest[:13380])
    influence=np.clip((zz[active]-1.132)/.033,0,1)*np.clip((1.255-zz[active])/.035,0,1)
    influence*=np.clip((.121-abs(xx[active]))/.044,0,1)
    for _ in range(13):
        updated=np.array([verts[list(neighbors[i]),1].mean() for i in active])
        verts[active,1] += (updated-verts[active,1])*influence*.73
    joints = {name[6:]: verts[sorted({i for f in faces for i,_ in f})].mean(axis=0)
              for name,faces in groups.items() if name.startswith("joint-")}
    normals = polygon_normals(verts,groups["body"])
    hero_eye = joints["l-eye"]
    lip = (0,-.144,1.4375)
    if not args.reuse_textures:
        textures.tiles()
        textures.skin(verts,uv,groups["body"],hero_eye,lip)
    cols = {key:collection(label) for key,label in (
        ("rig","00 · Skeleton"),("body","01 · Anatomy and shorts"),("hair","02 · Hair"),
        ("gear","03 · Headset and collar"),("casual","04 · Casual"),("business","05 · Business")
    )}
    mats = {
        "skin":material("Skin · warm matte epidermis",(.50,.30,.22),.51,maps="skin",normal_strength=.19),
        "brow":material("Brow and lash · espresso",(.030,.012,.009),.72),
        "sclera":material("Eye · ivory sclera",(.81,.73,.68),.23),
        "iris":material("Eye · vermilion stroma",(.51,.008,.016),.22,emission=((.91,.014,.028),.70)),
        "iris_dark":material("Eye · crimson radial fibers",(.24,.002,.012),.26,emission=((.65,.007,.018),.23)),
        "limbus":material("Eye · dark limbus",(.060,.004,.006),.29),
        "pupil":material("Eye · pupil",(.008,.001,.002),.17),
        "teeth":material("Enamel · off white",(.82,.726,.60),.30),
        "mouth":material("Oral · interior",(.059,.006,.010),.74),
        "tongue":material("Tongue · moist papillae",(.39,.10,.12),.43,maps="tongue",normal_strength=.35),
        "hair":material("Hair · champagne blonde",(.67,.47,.23),.44,maps="hair",normal_strength=.45),
        "root":material("Hair · shadow roots",(.205,.110,.051),.63,maps="hair",normal_strength=.36),
        "tank":material("Tank · ivory rib knit",(.86,.84,.78),.71,maps="tank",normal_strength=.56),
        "tank_business":material("Tank · smooth ivory knit",(.88,.86,.81),.67,maps="tank",normal_strength=.24),
        "fishnet":material("Fishnet · masked diamond nylon",(.017,.012,.011),.63,maps="fishnet",alpha=True),
        "shorts":material("Shorts · ivory woven cotton",(.81,.79,.74),.74,maps="shorts",normal_strength=.6),
        "suiting":material("Jacket · pearl twill",(.89,.87,.83),.66,maps="suiting",normal_strength=.37),
        "collar":material("Collar · ivory coated leather",(.90,.87,.78),.55,maps="collar",normal_strength=.3),
        "chrome":material("Hardware · satin nickel",(.54,.50,.43),.33,.84),
        "headset":material("Headset · graphite polymer",(.024,.030,.041),.54,maps="headset",normal_strength=.34),
        "pads":material("Headset · leatherette and foam",(.023,.025,.029),.70),
        "led":material("Headset · crimson indicator",(.25,.011,.020),.45,emission=((.65,.010,.025),.34)),
        "tattoo":material("Tattoo · carmine ink",(.42,.015,.031),.52),
        "nails":material("Hands · satin natural nails",(.59,.32,.27),.39),
    }
    rig,info,weights = skeleton(verts,cols["rig"],joints)
    for i,p in enumerate(verts):
        if not weights[i]:
            weights[i] = {"head" if p[2]>1.39 else "hips":1}
    body,sources,oral,lip = anatomy(verts,uv,groups,normals,weights,rig,cols,mats,joints)
    clothing(verts,uv,groups,normals,weights,rig,cols,mats,joints)
    from details import build_details
    extras = build_details(verts,groups,weights,rig,info,joints,cols,mats,lip)
    morphs = attach_shapes(body,sources,verts,oral,extras)
    from motion import animate
    clips = animate(rig,info)
    report = {
        "rig":list(info),"morphs":list(morphs),"clips":clips,"fps":30,
        "dimensionsMeters":{"sourceAnatomicalHeight":round(float(verts[:13380,2].max()),4),
            "shoulderJointWidth":round(float(2*joints["l-shoulder"][0]),4),
            "headChinToCrown":.207,"cropBaseAboveOrigin":.827},
        "basis":{"up":"+Y in glTF","front":"+Z in glTF","origin":"virtual ground"},
    }
    (DIST/"source"/"build-info.json").write_text(json.dumps(report,indent=2)+"\n")
    scene.world = bpy.data.worlds.new("Neutral world")
    scene.world.color = (.21,.21,.21)
    bpy.context.view_layer.objects.active = rig
    for obj in bpy.context.selected_objects:
        obj.select_set(False)
    body.select_set(True)
    # Pack file images so the Blender file opens without external texture paths.
    animation_targets=[rig]+[o.data.shape_keys for o in scene.objects if o.type=="MESH" and o.data.shape_keys]
    for target in animation_targets:
        if target.animation_data:
            for track in target.animation_data.nla_tracks:
                track.mute=track.name!="idle"
    scene.frame_set(21)
    bpy.ops.file.pack_all()
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(DIST/"valley.blend"),compress=True)
    for target in animation_targets:
        if target.animation_data:
            for track in target.animation_data.nla_tracks:
                track.mute=False
    scene.frame_set(1)
    common = dict(export_animations=True,export_animation_mode="NLA_TRACKS",
                  export_morph=True,export_morph_normal=False,export_yup=True,
                  export_all_influences=False,export_def_bones=False,export_tangents=True)
    bpy.ops.export_scene.gltf(filepath=str(DIST/"valley-3d.glb"),export_format="GLB",**common)
    if not args.no_unpacked:
        bpy.ops.export_scene.gltf(filepath=str(DIST/"valley-3d.gltf"),export_format="GLTF_SEPARATE",
                                  export_texture_dir="textures/exported",**common)


if __name__ == "__main__":
    main()
