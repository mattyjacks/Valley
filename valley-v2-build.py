from PIL import Image,ImageOps,ImageDraw
from pathlib import Path
import json, math
from zipfile import ZipFile,ZIP_DEFLATED

ROOT=Path("valley-separate-layers-v2")
GEN=Path(r"C:/Users/ventu/.codex/generated_images/01a29217-fb08-7192-8b35-5823e0ad9d7a")
P=Path("valley-prop-standard")
SZ=(1024,1536)
W,H=SZ
G=Image.Resampling.LANCZOS
names={
"A":["chair-spin-3q-left","chair-spin-left-profile","chair-spin-back","chair-spin-right-profile","chair-spin-3q-right","chair-front-3q"],
"B1":["valley-spin-front","valley-spin-3q-left","valley-spin-left-profile","valley-spin-back"],
"B2":["valley-spin-right-profile","valley-spin-3q-right","valley-spin-push","valley-spin-catch"],
"C1":["valley-sit-01-stand","valley-sit-02-reach","valley-sit-03-lower","valley-sit-04-contact","valley-sit-05-settle","valley-sit-06-seated"],
"C2":["valley-getup-01-lean","valley-getup-02-press","valley-getup-03-halfstand","valley-getup-04-standing"],
"D":["valley-vape-inhale","valley-vape-hold","valley-vape-exhale","valley-vape-thumbsup"],
"F1":["full-casual-pointing-viewer","full-casual-thumbs-up","full-casual-waving-hello","full-casual-thinking","full-casual-presenting","full-casual-clapping"],
"F2":["full-casual-listening","full-casual-celebrating","full-casual-pointing-own-mouth","full-casual-peace-overhead","full-casual-side-lean-peace","full-casual-wink-peace-cheek"],
"F3":["full-casual-double-peace","full-casual-chin-hands-dreamy","full-casual-heart-hands"],
"F4":["full-business-waving-hello","full-business-presenting","full-business-thumbs-up","full-business-heart-hands","full-business-celebrating"],
}
sources=json.loads(Path("valley-v2-sources.json").read_text(encoding="utf-8-sig"))
def load(key):
 return Image.open(GEN/("exec-"+sources[key]+".png")).convert("RGBA")
def bounds(im):
 return im.getchannel("A").point(lambda a:255 if a>=105 else 0).getbbox()
def trim(im):
 box=bounds(im)
 if box is None: raise ValueError("empty image")
 l,t,r,b=box
 return im.crop((max(0,l-3),max(0,t-3),min(im.width,r+3),min(im.height,b+3)))
def cells(key,nx=2,ny=2):
 im=load(key);w,h=im.size
 inset=12 if key=="Bfix2" else 0
 return [trim(im.crop((x*w//nx+(inset if x else 0),y*h//ny+(inset if y else 0),(x+1)*w//nx-(inset if x+1<nx else 0),(y+1)*h//ny-(inset if y+1<ny else 0)))) for y in range(ny) for x in range(nx)]
def save(im,key):
 im.save(ROOT/(key+".webp"),lossless=True,quality=100,method=3,exact=True)
def place(sprite,key,h,base=1475,cx=512):
 w=round(sprite.width*h/sprite.height)
 if w>970:
  h=round(h*970/w);w=970
 c=Image.new("RGBA",SZ)
 c.alpha_composite(sprite.resize((w,h),G),(round(cx-w/2),round(base-h)))
 save(c,key)
 return c
def path(k):
 return ROOT/(k+".webp")
hero=Image.open(path("A1-chair-spin-front")).convert("RGBA")
bx=bounds(hero); chair_height=bx[3]-bx[1]+6; floor=bx[3]+3; center=(bx[0]+bx[2])/2
counts={"A":2,"B":1,"C":1,"D":1,"F":1}
for key,labels in names.items():
 group=key[0]
 src=sources.get(key+"-use",key)
 rows=3 if len(labels)>4 else 2
 sprites=cells(src,2,rows)
 for i,(label,sprite) in enumerate(zip(labels,sprites)):
  code=group+str(counts[group]); counts[group]+=1
  if (key=="A" and i in (4,5)): sprite=ImageOps.mirror(sprite)
  if code=="C10" and code in sources: sprite=trim(load(code))
  if group=="A": h=chair_height;base=floor
  elif group=="B" and code not in ("B7","B8"):
   h=1060;base=floor-75
  elif group=="D" or code in ("C4","C5","C6","C7"): h=1090;base=floor
  elif code in ("C3","C8","C9"): h=1180;base=floor
  else: h=1350;base=floor
  place(sprite,code+"-"+label,h,base,center)
# Use one canonical device for every hold; translate and rotate the same sprite.
device=trim(Image.open(P/"vape-reference.webp").convert("RGBA"))
# Coordinates from final grip QA, measured on the common canvas. Mouthpiece points up.
poses=json.loads(Path("valley-v2-grip.json").read_text()) if Path("valley-v2-grip.json").exists() else {}
for k,label in enumerate(("spin-hold","sit-raised","inhale","hold","exhale","down"),1):
 x,y,angle=poses.get("E"+str(k),[340,540,12])
 spr=device.copy();spr.thumbnail((110,110),G);spr=spr.rotate(angle,resample=Image.Resampling.BICUBIC,expand=True)
 lay=Image.new("RGBA",SZ);lay.alpha_composite(spr,(int(x-spr.width/2),int(y-spr.height/2)))
 save(lay,f"E{k}-vape-{label}")
for k,label,spr in zip((7,8),("exhale","wisp"),cells("E-vapor",2,1)):
 spr.thumbnail((240,120),G);lay=Image.new("RGBA",SZ)
 x,y=poses.get("vapor-origin",[550,380]);lay.alpha_composite(spr,(int(x),int(y-spr.height/2)))
 save(lay,f"E{k}-vapor-{label}")
for code,label,seq in [
 ("G1","preview-spin-front",("A1","B1","E1")),
 ("G2","preview-seated",("A7","C6","E2")),
 ("G3","preview-exhale",("A7","D3","E5","E7"))]:
 work=Image.new("RGBA",SZ)
 for k in seq:
  val=next(ROOT.glob(k+"-*.webp"))
  work.alpha_composite(Image.open(val).convert("RGBA"))
 save(work,code+"-"+label)
assets=sorted(p for p in ROOT.glob("*.webp") if p.stem[0] in "ABCDEFG" and p.stem[1].isdigit())
assert len(assets)==60,len(assets)
for f in assets:
 with Image.open(f) as im: assert im.mode=="RGBA" and im.size==SZ and im.getchannel("A").getextrema()[0]==0,f
sheet=Image.new("RGB",(1200,1536),"#62656c");d=ImageDraw.Draw(sheet)
for i,f in enumerate(sorted(assets,key=lambda x:(x.stem[0],int(x.stem.split("-")[0][1:])))):
 im=Image.open(f);im.thumbnail((113,138),G); x=i%10*120;y=i//10*256
 sheet.paste(im,(x+(120-im.width)//2,y),im);d.text((x+8,y+142),f.stem.split("-")[0],fill="white")
sheet.save(ROOT/"queue-preview.webp",quality=90)
with ZipFile("valley-separate-layers-v2.zip","w",ZIP_DEFLATED,compresslevel=3) as z:
 for f in [*assets,ROOT/"queue-preview.webp",ROOT/"README.md"]:
  if f.exists():z.write(f,f.name)
with ZipFile("valley-separate-layers-v2.zip") as z: assert z.testzip() is None


