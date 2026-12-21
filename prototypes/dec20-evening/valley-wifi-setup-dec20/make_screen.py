#!/usr/bin/env python3
from PIL import Image, ImageDraw, ImageFont
import os
W,H=1366,768; WS=os.path.expanduser('~/workspace')
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def f(s,b=True): return ImageFont.truetype(FB if b else FR,s)
def paste(img,path,x,y,h):
    v=Image.open(path).convert('RGBA'); w=int(v.width*h/v.height); v=v.resize((w,h)); img.paste(v,(x,y),v); return w
def logo(img,cx,cy,h):
    v=Image.open(f'{WS}/valley-actual-logo-dec20/assets/valley-forever-logo.webp').convert('RGBA')
    v=v.crop(v.getbbox()); w=int(v.width*h/v.height); v=v.resize((w,h)); img.paste(v,(cx-w//2,cy-h//2),v)

def screen(outfit,sprite,out):
    im=Image.new('RGB',(W,H),(4,9,21)); _d=ImageDraw.Draw(im,'RGBA')
    import math
    for x in range(0,W,68): _d.line([(x,0),(x,H)],fill=(70,110,200,26))
    for y in range(0,H,68): _d.line([(0,y),(W,y)],fill=(70,110,200,26))
    for k in range(5):
        pts=[(x,560+k*36+42*math.sin(x/210+k)) for x in range(0,W,8)]
        _d.line(pts,fill=(40,150,220,90-k*14),width=2)
    paste(im,sprite,880,120,648)
    ov=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(ov)
    d.rounded_rectangle([48,56,800,712],30,fill=(5,10,28,222),outline=(255,255,255,80),width=2)
    im=Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB'); d=ImageDraw.Draw(im,'RGBA')
    # pill
    d.rounded_rectangle([84,88,470,132],22,fill=(200,16,46)); d.text((106,99),'CONNECT WI-FI',font=f(20),fill='white')
    d.text((84,152),'Connect to the internet',font=f(40),fill='white')
    d.text((84,206),'Optional. Valley works offline too.',font=f(21,False),fill=(205,216,245))
    # ethernet row (auto)
    d.rounded_rectangle([84,248,764,306],16,fill=(16,90,60,235),outline=(90,220,160,255),width=2)
    d.text((108,264),'Ethernet cable',font=f(22),fill='white')
    d.text((470,267),'plug in - connects by itself',font=f(18,False),fill=(190,245,215))
    # wifi list
    nets=[('HomeWiFi-5G','strong',4,True),('HomeWiFi','strong',3,True),('CoffeeShop Guest','open',2,False)]
    y=322
    for name,sig,bars,locked in nets:
        sel = name=='HomeWiFi-5G'
        d.rounded_rectangle([84,y,764,y+56],16,fill=(28,48,105,235) if sel else (12,22,52,220),
                            outline=(230,20,55,255) if sel else (255,255,255,60),width=2)
        d.text((108,y+14),name,font=f(22),fill='white')
        d.text((108+ d.textlength(name,font=f(22))+18,y+17),('locked' if locked else 'open'),font=f(16,False),fill=(190,200,230))
        for i in range(4):
            bx=660+i*22; bh=8+i*7
            d.rounded_rectangle([bx,y+42-bh,bx+14,y+42],3,fill=(255,255,255,255) if i<bars else (255,255,255,70))
        y+=68
    # password field
    d.rounded_rectangle([84,y+2,764,y+60],16,fill=(255,255,255,245))
    d.text((108,y+17),'Wi-Fi password  ••••••••',font=f(20,False),fill=(40,50,80))
    y+=76
    # buttons Connect / Skip equal
    d.rounded_rectangle([84,y,414,y+62],31,fill=(200,16,46))
    d.text((84+165-d.textlength('Connect',font=f(24))/2,y+16),'Connect',font=f(24),fill='white')
    d.rounded_rectangle([434,y,764,y+62],31,outline='white',width=2)
    t='Skip - offline'; d.text((434+165-d.textlength(t,font=f(24))/2,y+16),t,font=f(24),fill='white')
    d.text((84,y+76),'Firmware is built in. No network? Valley still talks, dances, and helps.',
           font=f(16,False),fill=(190,200,230))
    logo(im,1300,62,104)
    im.save(out); print(out,outfit)

screen('casual',f'{WS}/valley-installer-beautiful-dec20/assets/new-07-listening.webp',
       f'{WS}/valley-wifi-setup-dec20/screens/connect-wifi-casual.png')
screen('business',f'{WS}/valley-outfit-choice-dec20/assets/new-07-listening-business.webp',
       f'{WS}/valley-wifi-setup-dec20/screens/connect-wifi-business.png')
# installer sequence copy (casual default; business shown when chosen at start)
import shutil
shutil.copy(f'{WS}/valley-wifi-setup-dec20/screens/connect-wifi-casual.png',
            f'{WS}/valley-installer-beautiful-dec20/screens/05-wifi.png')
os.rename(f'{WS}/valley-installer-beautiful-dec20/screens/05-installing.png',
          f'{WS}/valley-installer-beautiful-dec20/screens/06-installing.png') if os.path.exists(f'{WS}/valley-installer-beautiful-dec20/screens/05-installing.png') else None
os.rename(f'{WS}/valley-installer-beautiful-dec20/screens/06-done.png',
          f'{WS}/valley-installer-beautiful-dec20/screens/07-done.png') if os.path.exists(f'{WS}/valley-installer-beautiful-dec20/screens/06-done.png') else None
# contact sheet installer
d=f'{WS}/valley-installer-beautiful-dec20/screens'
paths=[f'{d}/{fn}' for fn in sorted(os.listdir(d)) if fn.endswith('.png')]
ims=[Image.open(p) for p in paths]; tw,th=W//2,H//2; rows=(len(ims)+1)//2
s=Image.new('RGB',(tw*2,th*rows),(4,9,21))
for i,im in enumerate(ims): s.paste(im.resize((tw,th)),((i%2)*tw,(i//2)*th))
s.save(f'{WS}/valley-installer-beautiful-dec20/contact-sheet.jpg',quality=88)
print('installer screens',len(paths))
