"""Baked gesture clips. The arm solve uses an elbow pole and measured bone lengths."""
from math import cos, pi, sin

import bpy
from mathutils import Matrix, Quaternion, Vector


CLIPS = {
    "idle": (4.0,True), "talking": (3.2,True), "wave": (2.4,False),
    "point-viewer": (1.75,False), "point-right": (1.75,False),
    "thumbs-up": (1.9,False), "peace": (1.9,False), "double-peace": (2.0,False),
    "heart-hands": (2.5,False), "presenting": (2.4,False), "hands-clasped": (2.3,False),
    "hand-on-hip": (2.15,False), "arms-crossed": (2.5,False), "thinking": (2.5,False),
    "surprised": (1.8,False), "laugh": (2.4,False), "blink-gaze": (3.2,False),
    "viseme-test": (4.4,False), "head-rom": (4.0,False), "arm-rom": (4.0,False),
    "point-mouth": (1.95,False), "shrug": (2.0,False),
}

OPEN=(0,.05,.074,.10,.14)
RELAX=(.18,.32,.42,.48,.56)
FIST=(.49,1.38,1.44,1.49,1.53)
POINT=(.41,.02,1.52,1.52,1.53)
PEACE=(.51,.025,.035,1.45,1.53)
THUMB=(.017,1.41,1.48,1.54,1.52)


def ease(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)


def gesture(name,s,t):
    """Position, hand longitudinal axis, palm direction and five curl amounts."""
    idle=((s*.237,-.073,.925),(s*.10,-.17,-1),(s*.78,-.63,.02),RELAX)
    if name=="talking" and s==1:
        return ((.252+.026*sin(t*2*pi),-.20-.024*sin(t*4*pi),1.125+.062*cos(t*2*pi)),
                (.40,-.62,.45),(.14,-.64,.77),OPEN)
    if name=="wave" and s==-1:
        a=sin(t*6*pi)
        return ((-.300+.034*a,-.195,1.354+.019*cos(t*6*pi)),
                (.17+.20*a,-.05,1),(.02,1,.01),OPEN)
    if name=="point-viewer" and s==-1:
        return ((-.181,-.349,1.236),(.05,-1,.09),(.05,-.1,.96),POINT)
    if name=="point-right" and s==1:
        return ((.422,-.193,1.217),(1,-.30,.05),(0,-.12,.97),POINT)
    if name=="point-mouth" and s==-1:
        return ((-.145,-.184,1.361),(.86,-.0,.43),(0,-.89,.19),POINT)
    if name=="thumbs-up" and s==-1:
        return ((-.241,-.241,1.245),(.22,-.62,.53),(-.60,-.35,.26),THUMB)
    if (name=="peace" and s==-1) or name=="double-peace":
        return ((s*.147,-.159,1.387),(s*.12,.06,1),(0,-1,0),PEACE)
    if name=="heart-hands":
        return ((s*.103,-.229,1.187),(-s*.65,.02,.76),(0,1,-.18),(.19,.36,.83,.94,1.09))
    if name=="presenting" and s==1:
        return ((.303,-.207,1.085),(.77,-.61,-.06),(0,-.12,1),OPEN)
    if name=="hands-clasped":
        return ((s*.037,-.194,1.061),(-s*.60,-.17,.71),(-s*.85,-.17,.00),(.39,.48,.67,.73,.82))
    if name=="hand-on-hip" and s==-1:
        return ((-.152,-.073,1.012),(.31,-.66,-.41),(.75,.52,-.16),RELAX)
    if name=="arms-crossed":
        return ((-s*.095,-.19-(.024 if s>0 else 0),1.120+.037*s),(-s*.86,.02,.35),(0,.95,.02),RELAX)
    if name=="thinking" and s==-1:
        return ((-.094,-.201,1.347),(.41,.13,.89),(.2,.55,.12),(.42,.48,1.3,1.37,1.43))
    if name=="surprised" or name=="shrug":
        height=1.296 if name=="surprised" else 1.190
        return ((s*.268,-.169,height),(s*.57,.01,.74),(.15*s,-.81,.35),OPEN)
    if name=="laugh" and s==1:
        return ((.113,-.192,1.312+.017*sin(t*8*pi)),(-.69,-.08,.44),(.16,-.4,.57),RELAX)
    if name=="arm-rom":
        angle=t*2*pi
        return ((s*(.246+.10*sin(angle)),-.21+.09*cos(angle),1.27+.23*sin(angle)),
                (s*.13,-.12,1),(.06,-1,.22),RELAX)
    return idle


def transform_bone(rig,name,world_quat):
    p=rig.pose.bones[name]
    anchor = p.parent.matrix.to_quaternion() @ p.parent.bone.matrix_local.to_quaternion().inverted()
    local = (anchor @ p.bone.matrix_local.to_quaternion()).inverted() @ world_quat
    p.rotation_quaternion = local
    bpy.context.view_layer.update()


def aligned(rig,name,direction,sideways=None):
    p=rig.pose.bones[name]
    q=p.bone.matrix_local.to_quaternion()
    along=q@Vector((0,1,0))
    target=Vector(direction).normalized()
    q=along.rotation_difference(target)@q
    if sideways is not None:
        normal=Vector(sideways)
        normal=(normal-target*normal.dot(target)).normalized()
        z=q@Vector((0,0,1))
        if normal.length>0 and z.length>0:
            from math import atan2
            q=Quaternion(target,atan2(target.dot(z.cross(normal)),z.dot(normal)))@q
    transform_bone(rig,name,q)


def arm(rig,side,s,wrist,direction,palm,curls):
    upper,lower,hand=(f"{part}_{side}" for part in ("upper_arm","forearm","hand"))
    bone=rig.pose.bones[upper]
    a=bone.head.copy()
    ac=Vector(wrist)-a
    d=ac.normalized()
    l1=bone.length
    l2=rig.pose.bones[lower].length
    length=max(.084,min(ac.length,(l1+l2)*.985))
    pole=Vector((s*.52,.05,-1.0))
    if wrist[2] > 1.33:
        pole=Vector((s*.73,.36,-.74))
    pole=(pole-d*d.dot(pole)).normalized()
    x=(l1*l1-l2*l2+length*length)/(2*length)
    elbow=a+d*x+pole*max(0,l1*l1-x*x)**.5
    solved_wrist=a+d*length
    aligned(rig,upper,elbow-a)
    aligned(rig,lower,solved_wrist-elbow)
    # Resolve palm roll relative to the actual rest knuckle plane.
    rest=rig.data.bones
    normal=(rest[f"index_proximal_{side}"].head_local-rest[f"pinky_proximal_{side}"].head_local)
    along=rest[hand].tail_local-rest[hand].head_local
    normal=normal.cross(along).normalized()*s
    q=rest[hand].matrix_local.to_quaternion()
    target=Vector(direction).normalized()
    q=along.rotation_difference(target)@q
    current=q@rest[hand].matrix_local.to_quaternion().inverted()@normal
    current=(current-target*target.dot(current)).normalized()
    desired=Vector(palm)
    desired=(desired-target*target.dot(desired)).normalized()
    from math import atan2
    q=Quaternion(target,atan2(target.dot(current.cross(desired)),current.dot(desired)))@q
    transform_bone(rig,hand,q)
    for finger,curl in zip(("thumb","index","middle","ring","pinky"),curls):
        segments=("metacarpal","proximal","distal") if finger=="thumb" else ("proximal","middle","distal")
        for j,segment in enumerate(segments):
            part=rig.pose.bones[f"{finger}_{segment}_{side}"]
            basis=part.bone.matrix_local.to_quaternion()
            axis=(basis@Vector((0,1,0))).cross(normal)
            if axis.length>.01:
                part.rotation_quaternion=Quaternion(basis.inverted()@axis.normalized(),curl*(.81,.90,.69)[j])
    bpy.context.view_layer.update()


def stage_pose(rig,name,t):
    p=rig.pose.bones
    neutral_t = t*2*pi
    for bone in p:
        bone.rotation_mode="QUATERNION"
        bone.rotation_quaternion=Quaternion()
    strength = ease(t/.24)*ease((1-t)/.25)
    if name=="talking":
        strength=.54+.34*sin(pi*t)**2
    if name in ("idle","blink-gaze","viseme-test","head-rom"):
        strength=0
    sway=.019*sin(neutral_t)
    p["spine"].rotation_quaternion=Quaternion((0,0,1),sway)
    p["upper_chest"].rotation_quaternion=Quaternion((1,0,0),.014*sin(neutral_t-.35))
    yaw,tilt,nod=(.017*sin(neutral_t), .033*sin(neutral_t+.5), .013*cos(neutral_t))
    if name=="head-rom":
        yaw=.56*sin(neutral_t)
        nod=.25*sin(neutral_t*2)
    if name=="blink-gaze":
        yaw=.12*sin(neutral_t*2)
    if name in ("wave","peace","thinking","laugh"):
        tilt -= .13*strength
    if name in ("thinking","surprised"):
        nod+=.14*strength
    if name in ("laugh","talking"):
        nod+=.038*sin(t*14*pi)*strength
    p["head"].rotation_quaternion=Quaternion((0,1,0),yaw)@Quaternion((0,0,1),tilt)@Quaternion((1,0,0),nod)
    for b in p:
        if b.name.startswith("hair_"):
            b.rotation_quaternion=Quaternion((1,0,0),.04*sin(neutral_t-.55)+.22*nod)
        if b.name.startswith("eye_"):
            b.rotation_quaternion=Quaternion((0,0,1), .06*sin(neutral_t*2-.50))
    bpy.context.view_layer.update()
    for side,s in (("left",1),("right",-1)):
        base=gesture("idle",s,t)
        pose=gesture(name,s,t)
        result=[tuple(u+(v-u)*strength for u,v in zip(a,b)) for a,b in zip(base,pose)]
        wrist=Vector(result[0])
        if name not in ("idle","head-rom","viseme-test","blink-gaze"):
            wrist.y -= .033*sin(pi*strength)
            wrist.z += .021*sin(pi*strength)
        arm(rig,side,s,wrist,*result[1:])


def facial(name,t):
    strength = ease(t/.22)*ease((1-t)/.22)
    out={}
    if name in ("idle","blink-gaze","wave","talking","thinking"):
        k=.46 if name!="blink-gaze" else .31
        out["blink_left"]=out["blink_right"]=max(0,1-abs(t-k)*24)
    if name in ("wave","peace","double-peace","thumbs-up","presenting"):
        out["smile"]=strength*.73
    if name=="laugh":
        out["laugh"]=strength*(.62+.37*sin(t*10*pi)**2)
    if name=="surprised":
        out.update(eyes_wide=.7*strength,jaw_open=.61*strength,brows_raised=.82*strength)
    if name=="thinking":
        out.update(brows_worried=.36*strength,lips_pursed=.29*strength)
    if name=="talking":
        out["viseme_ah"]=(.03+.59*sin(t*12*pi)**4)*(.54+.34*sin(pi*t)**2)
        out["brows_raised"]=.12+.12*sin(t*4*pi)
    if name=="viseme-test":
        sequence=("rest","closed","fv","sz","slight","eh","ah","ee","oh","oo","tongue")
        i=min(10,int(t*11))
        out["viseme_"+sequence[i]]=sin(pi*(t*11-i))**2
    return out


def add_strip(target,name,end):
    data=target.animation_data
    action=data.action
    action.name=f"{name} · {target.name}"
    slot=data.action_slot
    track=data.nla_tracks.new()
    track.name=name
    strip=track.strips.new(name,1,action)
    strip.name=name
    if slot:
        strip.action_slot=slot
    strip.frame_end=end
    data.action=None
    track.mute=True


def animate(rig,info):
    scene=bpy.context.scene
    keys=[obj.data.shape_keys for obj in scene.objects
          if obj.type=="MESH" and obj.data.shape_keys]
    for name,(duration,loop) in CLIPS.items():
        end=round(duration*30)+1
        valid={m for step in range(end) for m in facial(name,step/(end-1))}
        for frame in sorted(set(range(1,end,4))|{end}):
            t=(frame-1)/(end-1)
            stage_pose(rig,name,t)
            for part in rig.pose.bones:
                if part.name not in ("root","hips","jaw","mic"):
                    part.keyframe_insert("rotation_quaternion",frame=frame,group=part.name)
        add_strip(rig,name,end)
        if valid:
            for target in keys:
                if not any(m in target.key_blocks for m in valid):
                    continue
                for frame in range(1,end+1):
                    values=facial(name,(frame-1)/(end-1))
                    for m in valid:
                        if m in target.key_blocks:
                            key=target.key_blocks[m]
                            key.value=values.get(m,0)
                            key.keyframe_insert("value",frame=frame)
                add_strip(target,name,end)
                for k in target.key_blocks:
                    k.value=0
    for obj in [rig,*keys]:
        if obj.animation_data:
            for track in obj.animation_data.nla_tracks:
                track.mute=False
                track.is_solo=False
    scene.frame_end=round(max(duration for duration,_ in CLIPS.values())*30)+1
    return [{"name":n,"seconds":d,"loop":loop,"fps":30,"rootMotion":False}
            for n,(d,loop) in CLIPS.items()]
