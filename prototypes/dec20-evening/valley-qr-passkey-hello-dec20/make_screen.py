from PIL import Image, ImageDraw, ImageFont
import os, math
W,H=1366,768; WS=os.path.expanduser('~/workspace')
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def f(s,b=True): return ImageFont.truetype(FB if b else FR,s)
def screen(sprite,out):
    im=Image.new('RGB',(W,H),(4,9,21)); d=ImageDraw.Draw(im,'RGBA')
    for x in range(0,W,68): d.line([(x,0),(x,H)],fill=(70,110,200,26))
    for y in range(0,H,68): d.line([(0,y),(W,y)],fill=(70,110,200,26))
    for k in range(5):
        pts=[(x,560+k*36+42*math.sin(x/210+k)) for x in range(0,W,8)]
        d.line(pts,fill=(40,150,220,90-k*14),width=2)
    v=Image.open(sprite).convert('RGBA'); v=v.resize((int(v.width*648/v.height),648)); im.paste(v,(900,120),v)
    ov=Image.new('RGBA',(W,H),(0,0,0,0)); od=ImageDraw.Draw(ov)
    od.rounded_rectangle([48,56,820,712],30,fill=(5,10,28,222),outline=(255,255,255,80),width=2)
    im=Image.alpha_composite(im.convert('RGBA'),ov).convert('RGB'); d=ImageDraw.Draw(im,'RGBA')
    d.rounded_rectangle([84,88,500,132],22,fill=(200,16,46)); d.text((106,99),'SIGN IN WITH PHONE',font=f(20),fill='white')
    d.text((84,152),'Scan. Approve. Done.',font=f(40),fill='white')
    d.text((84,206),'No password to type. Passkey on your phone approves.',font=f(20,False),fill=(205,216,245))
    # QR placeholder - real code generated at runtime, never invented art
    d.rounded_rectangle([84,252,364,532],20,fill='white')
    d.rounded_rectangle([104,272,344,492],12,outline=(20,30,60),width=3)
    for i,t in enumerate(['QR CODE','appears here','real code made','on this machine','expires 2:00']):
        tw=d.textlength(t,font=f(20)); d.text((224-tw/2,318+i*34),t,font=f(20),fill=(20,30,60))
    d.text((396,272),'Or use Valley Hello:',font=f(24),fill='white')
    for i,t in enumerate(['Fingerprint','Face (IR camera)','PIN','Security key tap','Master password']):
        y=318+i*46
        d.rounded_rectangle([396,y,784,y+42],21,fill=(16,32,72,235),outline=(255,255,255,60),width=1)
        d.text((424,y+9),t,font=f(19),fill='white')
    d.rounded_rectangle([84,560,414,622],31,fill=(200,16,46))
    d.text((84+165-d.textlength('Waiting for phone...',font=f(21))/2,578),'Waiting for phone...',font=f(21),fill='white')
    d.rounded_rectangle([434,560,764,622],31,outline='white',width=2)
    t='Skip - Guest'; d.text((434+165-d.textlength(t,font=f(24))/2,576),t,font=f(24),fill='white')
    d.text((84,644),'Chrome passkeys work too. Guest stays guest, private shard locked.',font=f(16,False),fill=(190,200,230))
    logo=Image.open(f'{WS}/valley-actual-logo-dec20/assets/valley-forever-logo.webp').convert('RGBA')
    logo=logo.crop(logo.getbbox()); logo=logo.resize((int(logo.width*104/logo.height),104))
    im.paste(logo,(1300-logo.width//2,10),logo)
    im.save(out); print(out)
screen(f'{WS}/valley-installer-beautiful-dec20/assets/new-01-pointing-viewer.webp',f'{WS}/valley-qr-passkey-hello-dec20/screens/qr-signin-casual.png')
screen(f'{WS}/valley-outfit-choice-dec20/assets/new-01-pointing-viewer-business.webp',f'{WS}/valley-qr-passkey-hello-dec20/screens/qr-signin-business.png')
