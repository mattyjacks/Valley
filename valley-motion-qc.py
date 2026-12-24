from PIL import Image,ImageDraw
from pathlib import Path
import json,sys
data=json.loads(Path("valley-motion-sources.json").read_text(encoding="utf-8-sig"))
root=Path(r'C:/Users/ventu/.codex/generated_images/01a29217-fb08-7192-8b35-5823e0ad9d7a')
keys=sys.argv[1:]
s=Image.new('RGB',(350*len(keys),550),'#62656c')
for i,k in enumerate(keys):
 im=Image.open(root/f'exec-{data[k]}.png').convert('RGBA'); im.thumbnail((344,520));s.paste(im,(350*i+(350-im.width)//2,0),im);ImageDraw.Draw(s).text((350*i+8,522),k,fill='white')
s.save("valley-game-motion/motion-source-qc.png")

