from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageEnhance
import os
W,H=1366,768
A=os.path.expanduser('~/workspace/valley-installer-beautiful-dec20/assets')
OUT=os.path.expanduser('~/workspace/valley-boot-aesthetics-dec20/frames')

import math
bg=Image.new('RGB',(W,H),(4,9,21)); _d=ImageDraw.Draw(bg,'RGBA')
for x in range(0,W,68): _d.line([(x,0),(x,H)],fill=(70,110,200,26))
for y in range(0,H,68): _d.line([(0,y),(W,y)],fill=(70,110,200,26))
for k in range(5):
    pts=[(x,560+k*36+42*math.sin(x/210+k)) for x in range(0,W,8)]
    _d.line(pts,fill=(40,150,220,90-k*14),width=2)
for r,a in [(520,16),(380,22),(250,30)]:
    _d.ellipse([W-430-r,430-r,W-430+r,430+r],fill=(200,16,46,a))

FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def f(s,b=True): return ImageFont.truetype(FB if b else FR,s)
LOGO=os.path.expanduser('~/workspace/valley-actual-logo-dec20/assets/valley-forever-logo.webp')
BIZ=os.path.expanduser('~/workspace/valley-outfit-choice-dec20/assets')
def logo(img,cx,y,h):
    v=Image.open(LOGO).convert('RGBA'); v=v.crop(v.getbbox()); w=int(v.width*h/v.height); v=v.resize((w,h))
    img.paste(v,(cx-w//2,y),v); return w
def valley(img,name,x,y,h,alpha=255):
    p=name if '/' in name else f'{A}/{name}'
    v=Image.open(p).convert('RGBA'); w=int(v.width*h/v.height); v=v.resize((w,h))
    if alpha<255: v.putalpha(v.split()[3].point(lambda p:p*alpha//255))
    img.paste(v,(x,y),v); return w
def pill(d,x,y,text,fill=(200,16,46),size=20):
    tw=d.textlength(text,font=f(size)); d.rounded_rectangle([x,y,x+tw+36,y+40],20,fill=fill)
    d.text((x+18,y+8),text,font=f(size),fill='white'); return tw+36
def glass(img,x,y,w,h):
    ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
    d.rounded_rectangle([x,y,x+w,y+h],28,fill=(8,18,48,205),outline=(255,255,255,70),width=2)
    return Image.alpha_composite(img.convert('RGBA'),ov).convert('RGB')
def center(d,y,text,size,color='white',b=True):
    d.text(((W-d.textlength(text,font=f(size,b)))/2,y),text,font=f(size,b),fill=color)
frames=[]
#0 Valley Forever logo + first setup choice
im=bg.copy(); d=ImageDraw.Draw(im,'RGBA')
# actual Valley Forever logo: pink/blue neon hexagon portrait (Dec 18, 2026)
logo(im,W//2,28,205); d=ImageDraw.Draw(im,'RGBA')
center(d,242,'VALLEY FOREVER',42)
d.text(((W-d.textlength('signed Valley from GiveGigs',font=f(19,False)))/2,298),'signed Valley from GiveGigs',font=f(19,False),fill=(190,200,230))
pill(d,W//2-118,332,'Valley Linux 2026 AD v2.1',size=17)
# two choice cards: casual sprite vs business outfit sprite (white suit, legless hover)
for i,(lab,sub,sprite) in enumerate([('Casual Valley','friendly - dances','new-03-waving-hello.webp'),('Business Valley','professional - hovers',f'{BIZ}/new-05-presenting-business.webp')]):
    x=213+i*480; ov=Image.new('RGBA',(W,H),(0,0,0,0)); od=ImageDraw.Draw(ov)
    od.rounded_rectangle([x,405,x+440,735],26,fill=(8,18,48,215),outline=(255,255,255,80),width=2)
    im=Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB'); d=ImageDraw.Draw(im,'RGBA')
    valley(im,sprite,x+235,420,315); d=ImageDraw.Draw(im,'RGBA')
    d.text((x+28,478),lab,font=f(27),fill='white'); d.text((x+28,522),sub,font=f(17,False),fill=(200,212,240))
    d.rounded_rectangle([x+28,648,x+190,700],26,fill=(200,16,46)); d.text((x+62,661),'Choose',font=f(20),fill='white')
frames.append(('00-logo-choice.png',im))
#1 first light
im=ImageEnhance.Brightness(bg).enhance(0.12); d=ImageDraw.Draw(im,'RGBA')
for r,a in [(90,28),(55,55),(28,110)]:
    d.ellipse([W//2-r,330-r,W//2+r,330+r],fill=(255,30,60,a))
d.ellipse([W//2-7,323,W//2+7,337],fill=(255,80,100,255))
logo(im,W//2,150,300); d=ImageDraw.Draw(im,'RGBA')
center(d,478,'VALLEY',54); center(d,552,'Valley Linux 2026 AD v2.1',20,(190,200,230),False)
frames.append(('01-first-light.png',im))
#2 splash
im=bg.copy(); valley(im,'new-03-waving-hello.webp',W-560,120,648)
d=ImageDraw.Draw(im,'RGBA'); pill(d,60,54,'Valley Linux 2026 AD v2.1')
d.text((64,250),'Good to see you.',font=f(58),fill='white')
d.text((66,330),'Valley-Pink-7K3Q9AX4M2',font=f(24,False),fill=(200,212,240))
d.rounded_rectangle([66,470,566,478],4,fill=(255,255,255,60)); d.rounded_rectangle([66,470,386,478],4,fill=(230,20,55,255))
d.text((66,500),'Waking up your ValleyBook...',font=f(20,False),fill=(220,228,250))
frames.append(('02-splash.png',im))
#3 terms
im=bg.copy(); valley(im,'new-04-thinking.webp',W-500,170,598); im=glass(im,70,110,700,548); d=ImageDraw.Draw(im,'RGBA')
pill(d,110,150,'Terms of Service'); d.text((110,230),'Before we begin',font=f(44),fill='white')
for i,t in enumerate(['Valley shows the terms every startup.','Same version: one tap to continue.','New version: read what changed.','Declining changes nothing.']):
    d.text((110,310+i*44),t,font=f(22,False),fill=(225,232,252))
d.rounded_rectangle([110,540,380,604],32,fill=(200,16,46)); center_x=110+135-d.textlength('Accept',font=f(24))/2; d.text((center_x,558),'Accept',font=f(24),fill='white')
d.rounded_rectangle([410,540,680,604],32,outline='white',width=2); d.text((410+135-d.textlength('Dismiss',font=f(24))/2,558),'Dismiss',font=f(24),fill='white')
frames.append(('03-terms.png',im))
#4 guest default
im=bg.copy(); valley(im,'new-05-presenting.webp',W-560,120,648); im=glass(im,70,130,680,508); d=ImageDraw.Draw(im,'RGBA')
pill(d,110,170,'PUBLIC - Guest'); d.text((110,250),'You are in Guest mode',font=f(42),fill='white')
d.text((110,320),'No password. Wipes on logout.',font=f(23,False),fill=(225,232,252))
d.text((110,356),'Your private shard stays locked.',font=f(23,False),fill=(225,232,252))
d.rounded_rectangle([110,440,450,516],38,fill=(200,16,46)); d.text((110+170-d.textlength('Sign in',font=f(28))/2,460),'Sign in',font=f(28),fill='white')
d.text((110,550),'Master  /  Subadmins  /  Users',font=f(20,False),fill=(190,200,230))
frames.append(('04-guest-default.png',im))
#5 unlocking dance
im=bg.copy(); valley(im,'new-08-celebrating.webp',W//2-300,90,678); d=ImageDraw.Draw(im,'RGBA')
pill(d,60,54,'Safe to pull',fill=(18,140,80))
center(d,60,'Opening your private shard',40)
for i in range(12):
    x=383+i*50; d.ellipse([x,690,x+16,706],fill=(230,20,55) if i<8 else (255,255,255,90))
frames.append(('05-unlocking.png',im))
#6 desktop seamless
im=bg.copy(); valley(im,'new-02-thumbs-up.webp',W-500,170,598); d=ImageDraw.Draw(im,'RGBA')
d.rounded_rectangle([0,0,W,44],0,fill=(4,9,21,210)); d.text((18,10),'Valley Linux 2026 AD v2.1',font=f(17),fill='white')
d.text((W-330,10),'PUBLIC - Guest   Wi-Fi   8:10 PM',font=f(17,False),fill=(220,228,250))
for i,(lab,col) in enumerate([('Valley',(200,16,46)),('Files',(30,90,200)),('Web',(20,150,140)),('Music',(140,60,200))]):
    y=80+i*118; d.rounded_rectangle([36,y,116,y+80],20,fill=col); d.text((76-d.textlength(lab,font=f(16))/2,y+88),lab,font=f(16),fill='white')
pill(d,180,660,'Offline - Valley local',fill=(40,60,120),size=18)
frames.append(('06-desktop.png',im))
# actual logo badge top-right on every later stage (desktop: below top bar)
for name,im in frames[2:]:
    logo(im,W-58,58 if name!='06-desktop.png' else 102,86)
for name,im in frames: im.save(f'{OUT}/{name}')
sheet=Image.new('RGB',(W, H*2),(4,9,21))
for i,(name,im) in enumerate(frames):
    t=im.resize((W//2,H//2)); sheet.paste(t,((i%2)*W//2,(i//2)*H//2))
sheet.save(os.path.expanduser('~/workspace/valley-boot-aesthetics-dec20/contact-sheet.jpg'),quality=88)
print('frames',len(frames))
