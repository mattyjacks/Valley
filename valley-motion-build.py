"""Build game PNG-derived WebP sprite clips and the offline viewer's data table."""
from pathlib import Path
from PIL import Image, ImageOps, ImageDraw
import json, re
from zipfile import ZipFile, ZIP_DEFLATED

here=Path(__file__).resolve().parent
out=here/"valley-game-motion"
asset=out/"assets"
asset.mkdir(exist_ok=True)
gen=Path(r"C:/Users/ventu/.codex/generated_images/01a29217-fb08-7192-8b35-5823e0ad9d7a")
data=json.loads((here/"valley-motion-sources.json").read_text(encoding="utf-8-sig"))
queue_data=json.loads((here/"valley-v2-sources.json").read_text(encoding="utf-8-sig"))
queue=here/"valley-separate-layers-v2"
sz=(512,768)
floor=740
lanczos=Image.Resampling.LANCZOS
def open_png(uid):
 return Image.open(gen/f"exec-{uid}.png").convert("RGBA")
def bounds(im):
 return im.getchannel("A").point(lambda q:255 if q>=135 else 0).getbbox()
def trim(im):
 l,t,r,b=bounds(im) or (0,0,im.width,im.height)
 return im.crop((max(0,l-2),max(0,t-2),min(im.width,r+2),min(im.height,b+2)))
def grid(im,nx,ny):
 w,h=im.size
 return [trim(im.crop((x*w//nx,y*h//ny,(x+1)*w//nx,(y+1)*h//ny))) for y in range(ny) for x in range(nx)]
def pngcells(key,nx,ny):
 return grid(open_png(data[key]),nx,ny)
def fit(im,height,width=488,base=floor):
 target_w=max(1,round(im.width*height/im.height))
 if target_w>width:
  height=round(height*width/target_w); target_w=width
 sprite=im.resize((target_w,height),lanczos)
 c=Image.new("RGBA",sz);c.alpha_composite(sprite,((sz[0]-target_w)//2,base-height))
 return c
def save(im,rel):
 name=asset/(rel+".webp")
 name.parent.mkdir(exist_ok=True,parents=True)
 im.save(name,lossless=True,quality=95,method=1,exact=True)
 return name.relative_to(out).as_posix()
def queue_copy(code):
 f=next(queue.glob(code+"-*.webp"))
 return save(Image.open(f).convert("RGBA").resize(sz,lanczos),"queue/"+f.stem)
def gif(frames,n,durations):
 f=asset/(n+".webp"); f.parent.mkdir(exist_ok=True,parents=True)
 frames[0].save(f,save_all=True,append_images=frames[1:],duration=durations,loop=0,lossless=True,quality=90,method=1)
 with Image.open(f) as im: assert im.n_frames>=2,n
def clip(name,frames,duration=100,mirror=False):
 if mirror: frames=[ImageOps.mirror(im) for im in frames]
 paths=[save(im,f"{name}/{i+1:02}") for i,im in enumerate(frames)]
 gif(frames,name+"/loop",duration)
 return paths
def red_center(im):
 # Heart mark locates the waist without tying the crop to the hands or hair.
 x0,x1=round(im.width*.34),round(im.width*.66)
 y0,y1=round(im.height*.36),round(im.height*.53)
 scores=[]
 for y in range(y0,y1):
  hits=0
  for x in range(x0,x1):
   r,g,b,a=im.getpixel((x,y))
   hits+=a>160 and r>115 and r>g*1.62 and r>b*1.56
  scores.append((hits,y))
 hits,y=max(scores,default=(0,int(im.height*.46)))
 return y if hits>=2 else int(im.height*.45)
def body_walk(outfit,gait,upper):
 heart=red_center(upper)
 # The casual heart stays with Valley's torso. The business buckle stays with the trousers.
 seam=heart+(round(upper.height*.038) if outfit=="casual" else -round(upper.height*.012))
 up=upper.crop((0,0,upper.width,seam))
 upper_h=round(654*seam/upper.height)
 upper_w=round(upper.width*upper_h/up.height)
 up=up.resize((upper_w,upper_h),lanczos)
 waistline=up.getchannel("A").crop((0,upper_h-10,upper_w,upper_h-3)).point(lambda q:255 if q>150 else 0).getbbox()
 width=(waistline[2]-waistline[0]) if waistline else round(upper_w*.62)
 waist_x=(waistline[0]+waistline[2])/2 if waistline else upper_w/2
 legs_h=654-upper_h+8
 frames=[]
 for i,legs in enumerate(pngcells(f"{outfit}-{gait}",4,2)):
  wa=legs.getchannel("A").crop((0,3,legs.width,max(5,round(legs.height*.065)))).point(lambda q:255 if q>150 else 0).getbbox()
  leg_waist=(wa[2]-wa[0]) if wa else legs.width
  sx=min(2.7,max(.28,width/max(leg_waist,1)))
  leg_w=round(legs.width*sx)
  seat_x=(wa[0]+wa[2])*sx/2 if wa else leg_w/2
  base=Image.new("RGBA",sz)
  base.alpha_composite(legs.resize((leg_w,legs_h),lanczos),(round(sz[0]/2-seat_x),floor-legs_h))
  bob=round((-3 if gait=="brisk" else -1)*([0,1,2,1][i%4]))
  base.alpha_composite(up,(round(sz[0]/2-waist_x),floor-654+bob))
  frames.append(base)
 return frames

upcas=grid(open_png(queue_data["F3"]),2,2)[3]
upbus=grid(open_png(queue_data["Fwhite"]),2,3)[5]
ready=save(fit(upcas,654),"neutral/front")
d={"ready":ready,"chair":queue_copy("A7"),"seated":queue_copy("C6"),
   "sit":[queue_copy(f"C{i}") for i in range(1,7)],
   "rise":[queue_copy(f"C{i}") for i in range(7,11)],"poses":[],
   "walk":{},"moves":{},"actions":{},"directionalActions":{},"dance":{}}
for i in range(1,21):
 f=next(queue.glob(f"F{i}-*.webp"))
 label=re.sub(r"^F\d+-full-","",f.stem).replace("-"," ").capitalize()
 d["poses"].append({"label":label,"path":queue_copy(f"F{i}")})
for outfit,top in (("casual",upcas),("business",upbus)):
 for gait in ("relaxed","brisk"):
  whole_key=f"{outfit}-{gait}-whole"
  if whole_key in data:
   cells=pngcells(whole_key,4,2)
   ratio=654/max(im.height for im in cells)
   frames=[fit(im,round(im.height*ratio)) for im in cells]
   for i,frame in enumerate(frames):
    split=round(768*0.49)
    upper,lower=Image.new("RGBA",sz),Image.new("RGBA",sz)
    upper.paste(frame.crop((0,0,sz[0],split)),(0,0))
    lower.paste(frame.crop((0,split,sz[0],sz[1])),(0,split))
    save(upper,f"walk-{outfit}-{gait}-front/layers/{i+1:02}-upper")
    save(lower,f"walk-{outfit}-{gait}-front/layers/{i+1:02}-lower")
  else:
   frames=body_walk(outfit,gait,top)
  result=clip(f"walk-{outfit}-{gait}-front",frames,105 if gait=="relaxed" else 73)
  if outfit=="casual": d["walk"][gait]=result
d["moves"]["relaxed"]={"front":d["walk"]["relaxed"]}
d["moves"]["brisk"]={"front":d["walk"]["brisk"]}
for direction in ("right","back"):
 key="walk-"+direction
 if key not in data: continue
 frames=[fit(im,650) for im in pngcells(key,4,2)]
 for gait,delay in (("relaxed",108),("brisk",73)):
  d["moves"][gait][direction]=clip(f"walk-{gait}-{direction}",frames,delay)
  if direction=="right":d["moves"][gait]["left"]=clip(f"walk-{gait}-left",frames,delay,mirror=True)
for key,delay,h in (("run",73,635),("sneak",135,510)):
 if key not in data:continue
 parts=pngcells(key,4,3);d["moves"][key]={}
 for i,dir in enumerate(("front","right","back")):
  frames=[fit(im,h) for im in parts[i*4:i*4+4]]
  d["moves"][key][dir]=clip(f"{key}-{dir}",frames,delay)
  if dir=="right":d["moves"][key]["left"]=clip(f"{key}-left",frames,delay,mirror=True)
for k in ("punch","kick","jump","dodge","retch"):
 if k not in data:continue
 sprites=pngcells(k,2,2)
 # Preserve the relative scale between the pose keys instead of making crouches as tall as standing.
 ratio=650/max(im.height for im in sprites)
 d["actions"][k]=clip(k+"-front",[fit(im,round(im.height*ratio)) for im in sprites],100)
for key in ("right","back"):
 source="actions-"+key
 if source not in data:continue
 d["directionalActions"][key]={}
 if key=="right":d["directionalActions"]["left"]={}
 parts=pngcells(source,4,3)
 for i,action in enumerate(("punch","kick","jump")):
  sprites=parts[i*4:i*4+4]
  ratio=650/max(im.height for im in sprites)
  frames=[fit(im,round(im.height*ratio)) for im in sprites]
  d["directionalActions"][key][action]=clip(f"{action}-{key}",frames,100)
  if key=="right":d["directionalActions"]["left"][action]=clip(f"{action}-left",frames,100,mirror=True)
for k in ("dance-groove","dance-celebrate","dance-bridges"):
 if k not in data:continue
 sprites=pngcells(k,2,3) if k=="dance-bridges" else pngcells(k,4,2);ratio=650/max(im.height for im in sprites)
 d["dance"][k]=clip(k,[fit(im,round(im.height*ratio)) for im in sprites],122)
if "parkour" in data:
 parts=pngcells("parkour",4,3)
 for i,k in enumerate(("dive","vault","wall-hop")):
  sprites=parts[i*4:i*4+4]; ratio=650/max(im.height for im in sprites)
  d["actions"][k]=clip(k,[fit(im,round(im.height*ratio)) for im in sprites],105)
(out/"assets.js").write_text("window.valleyAssets="+json.dumps(d,separators=(",",":"))+";\n",encoding="utf8")
if (out/"README.md").exists():
 with ZipFile(here/"valley-game-motion.zip","w",ZIP_DEFLATED,compresslevel=2) as z:
  for f in sorted(out.rglob("*")):
   if f.is_file() and "-qc" not in f.stem:z.write(f,f.relative_to(out))
 with ZipFile(here/"valley-game-motion.zip") as z:assert z.testzip() is None
print(json.dumps({"moves":{k:list(v) for k,v in d["moves"].items()},"actions":list(d["actions"]),"dance":list(d["dance"]),"directionalActions":list(d["directionalActions"])},indent=2))


