"""Build labeled contact sheets from the final browser evidence and delivered maps."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

DIST=Path(__file__).resolve().parents[1]
DEST=DIST/"qc"
BG=(27,30,27)
BODY=(224,218,206)
TITLE=(229,199,153)
FONT=ImageFont.load_default(size=15)
HEAD=ImageFont.load_default(size=22)


def sheet(filename,title,panels,columns=3,tile=270):
    rows=(len(panels)+columns-1)//columns
    canvas=Image.new("RGB",(columns*(tile+18)+18,60+rows*(tile+42)),BG)
    draw=ImageDraw.Draw(canvas)
    draw.text((19,17),title,font=HEAD,fill=TITLE)
    for i,(name,path) in enumerate(panels):
        x=18+(i%columns)*(tile+18)
        y=53+(i//columns)*(tile+42)
        im=Image.open(path).convert("RGBA")
        im.thumbnail((tile,tile),Image.Resampling.LANCZOS)
        if "fishnet-base" in str(path):
            sample=Image.new("RGB",im.size)
            d=ImageDraw.Draw(sample)
            for col in range(0,im.width,16):
                for row in range(0,im.height,16):
                    d.rectangle((col,row,col+15,row+15),fill=(158,149,135) if (row+col)%32 else (204,194,177))
            sample.paste(im,(0,0),im)
            im=sample.convert("RGBA")
        canvas.paste(im,(x+(tile-im.width)//2,y+(tile-im.height)//2),im)
        draw.text((x,y+tile+7),name,fill=BODY,font=FONT)
    canvas.save(DEST/filename,optimize=True)


def uv_sheet():
    from meshkit import BASE, load_obj
    _,uv,groups=load_obj(BASE/"3dobjs/base.obj")
    n=1024
    image=Image.new("RGB",(n+40,n+94),BG)
    draw=ImageDraw.Draw(image)
    draw.text((20,19),"VALLEY NET  /  Skin UV atlas",font=HEAD,fill=TITLE)
    draw.rectangle((20,56,n+20,n+56),fill="#252b27",outline="#697468")
    for f in groups["body"]:
        points=[(20+uv[i][0]*n,56+(1-uv[i][1])*n) for _,i in f]
        draw.line(points+points[:1],fill="#aaad9b",width=1)
    draw.text((20,n+65),"Continuous anatomy UV0 · 2048 px atlas · 18 px island dilation",font=FONT,fill=BODY)
    image.save(DEST/"uv-layout.png",optimize=True)


def main():
    sheet("turntable-sheet.png","VALLEY NET  /  Turntable",[
        (name,DEST/(file+".png")) for name,file in [
            ("Front","front"),("Left three-quarter","three-quarter"),("Right three-quarter","three-quarter-right"),
            ("Left profile","profile"),("Back","back"),("Right profile","profile-right"),
            ("Top","top"),("Face","face"),("Business","business"),
        ]])
    sheet("detail-sheet.png","VALLEY NET  /  Close-ups",[
        ("Face",DEST/"face.png"),("Fishnet and torso",DEST/"torso.png"),("Hand",DEST/"hand.png")])
    sheet("pose-sheet.png","VALLEY NET  /  Animation frames",[
        (name,DEST/("pose-"+file+".png")) for name,file in [
            ("Wave","wave"),("Point","point-viewer"),("Thumbs up","thumbs-up"),
            ("Peace sign","peace"),("Heart hands","heart-hands"),("Present · business","presenting"),
            ("Hands clasped","hands-clasped"),("Arms crossed","arms-crossed"),("Thinking","thinking"),
        ]])
    maps=DIST/"textures"
    sheet("texture-sheet.png","VALLEY NET  /  Texture maps",[
        (style+" "+kind,maps/(style+"-"+kind+".png")) for style in
        ("skin","fishnet","tank","suiting","hair","collar","headset") for kind in ("base","normal","orm")
    ],tile=220)
    uv_sheet()


if __name__=="__main__":
    main()
