"""Render browser proof PNGs and measure Babylon load, deformation and controls.

Run with Python and websocket-client installed. The HTTP and DevTools endpoints
are loopback-only. Point --chrome at a local Chromium executable.
"""
import argparse
import base64
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread
import time
from urllib.request import ProxyHandler, build_opener

import websocket

DIST=Path(__file__).resolve().parents[1]
DEST=DIST/"qc"


class CDP:
    def __init__(self, url):
        self.ws=websocket.create_connection(url,timeout=45,suppress_origin=True)
        self.next_id=1
        self.errors=[]

    def call(self, method, **params):
        ident=self.next_id
        self.next_id+=1
        self.ws.send(json.dumps({"id":ident,"method":method,"params":params}))
        while True:
            event=json.loads(self.ws.recv())
            if event.get("id")==ident:
                if "error" in event:
                    raise RuntimeError(event["error"])
                return event.get("result",{})
            if event.get("method") in ("Runtime.exceptionThrown","Network.loadingFailed"):
                self.errors.append(event)

    def js(self, expression):
        result=self.call("Runtime.evaluate",expression=expression,returnByValue=True,awaitPromise=True)
        if "exceptionDetails" in result:
            raise RuntimeError(result["exceptionDetails"])
        return result["result"].get("value")

    def shot(self, name):
        png=self.call("Page.captureScreenshot",format="png",fromSurface=True)["data"]
        (DEST/f"{name}.png").write_bytes(base64.b64decode(png))


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--chrome", required=True)
    parser.add_argument("--first-only",action="store_true")
    parser.add_argument("--hands-only",action="store_true")
    parser.add_argument("--measure-only",action="store_true",
                        help="Reuse existing close-ups and measure the runtime again")
    parser.add_argument("--port",type=int,default=0,
                        help="Use the documented python -m http.server command at this port")
    args=parser.parse_args()
    DEST.mkdir(exist_ok=True)
    if args.port:
        server=subprocess.Popen([sys.executable,"-m","http.server",str(args.port),
                                 "--bind","127.0.0.1","--directory",str(DIST)])
        port=args.port
    else:
        server=ThreadingHTTPServer(("127.0.0.1",0),lambda *a,**k:SimpleHTTPRequestHandler(*a,directory=DIST,**k))
        Thread(target=server.serve_forever,daemon=True).start()
        port=server.server_port
    page=f"http://127.0.0.1:{port}/index.html"
    local_http=build_opener(ProxyHandler({}))
    deadline=time.monotonic()+12
    while True:
        try:
            with local_http.open(page,timeout=2) as response:
                if response.status==200:
                    break
        except OSError:
            if time.monotonic()>deadline:
                if args.port:
                    server.terminate()
                    server.wait(timeout=10)
                raise RuntimeError(f"The proof server did not respond at {page}")
            time.sleep(.25)
    with TemporaryDirectory(prefix="valley-chrome-") as profile:
        flags=[args.chrome,"--headless=new","--disable-dev-shm-usage","--no-first-run",
               "--no-default-browser-check","--use-angle=swiftshader","--enable-unsafe-swiftshader",
               "--remote-debugging-port=0",f"--user-data-dir={profile}","about:blank"]
        chrome=subprocess.Popen(flags,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            portfile=Path(profile)/"DevToolsActivePort"
            deadline=time.monotonic()+26
            while not portfile.exists():
                if chrome.poll() is not None or time.monotonic()>deadline:
                    raise RuntimeError("Chrome failed to launch the QC browser")
                time.sleep(.15)
            port=portfile.read_text().splitlines()[0]
            tabs=json.load(local_http.open(f"http://127.0.0.1:{port}/json/list",timeout=10))
            cdp=CDP(next(t["webSocketDebuggerUrl"] for t in tabs if t["type"]=="page"))
            cdp.call("Page.enable")
            cdp.call("Runtime.enable")
            cdp.call("Network.enable")
            def size(w,h):
                cdp.call("Emulation.setDeviceMetricsOverride",width=w,height=h,deviceScaleFactor=1,mobile=False)

            def open_page(url):
                cdp.call("Page.navigate",url=url)
                time.sleep(.40)
                deadline=time.monotonic()+65
                while time.monotonic()<deadline:
                    ready=cdp.js("window.valleyError || (window.valleyStudio?.frames>4 ? 'ready' : null)")
                    if ready=="ready":
                        return
                    if ready:
                        raise RuntimeError(ready)
                    time.sleep(.25)
                raise RuntimeError("Babylon never reached its fifth rendered frame: "+
                                   str(cdp.js("document.body.textContent.slice(0, 800)")))

            def shot(name,view="front",clip="idle",at=.90,style="casual",expression="neutral"):
                cdp.js(f"""(() => {{ const q=window.valleyStudio; q.wire(false); q.bones(false);
                  q.valley.setOutfit({json.dumps(style)}); q.view({json.dumps(view)});
                  q.pose({json.dumps(clip)},{at}); q.valley.setExpression({json.dumps(expression)});
                }})()""")
                time.sleep(.28)
                cdp.shot(name)
                print("Captured",name,flush=True)

            size(800,800)
            open_page(page+"?qc&camera=front&time=0.90")
            if args.hands_only:
                shot("hand","hand","wave",1.08)
                shot("hand-dorsal","hand-back","wave",1.08)
                return
            if not args.measure_only:
                shot("front")
                shot("face","face")
                shot("profile","profile")
                shot("business","three-quarter",style="business")
                if args.first_only:
                    shot("pose-wave","front","wave",1.05)
                    shot("pose-heart-hands","front","heart-hands",1.22)
                    shot("hand","hand","wave",1.08)
                    return
                for name in ("three-quarter","three-quarter-right","profile-right","back","top","torso"):
                    shot(name,name)
                shot("hand","hand","wave",1.08)
                shot("hand-dorsal","hand-back","wave",1.08)
                for clip,at,view in [
                    ("wave",1.05,"front"),("point-viewer",.78,"three-quarter-right"),
                    ("point-right",.84,"front"),("thumbs-up",.80,"front"),("peace",.91,"front"),
                    ("double-peace",.98,"front"),("heart-hands",1.22,"front"),
                    ("presenting",1.10,"three-quarter"),("hands-clasped",1.19,"front"),
                    ("hand-on-hip",1.02,"front"),("arms-crossed",1.20,"front"),
                    ("thinking",1.31,"three-quarter-right"),("shrug",1.02,"front"),
                    ("surprised",.77,"face"),("laugh",1.2,"face"),
                    ("head-rom",.95,"face"),("arm-rom",.98,"three-quarter"),
                ]:
                    shot("pose-"+clip,view,clip,at,"business" if clip=="presenting" else "casual")
                for at,label in [(1.22,"turn"),(2.48,"tilt"),(3.30,"other-side")]:
                    shot("rom-head-"+label,"face","head-rom",at)
                for at,label in [(1.48,"reach"),(2.98,"low")]:
                    shot("rom-arm-"+label,"three-quarter","arm-rom",at)
                shot("face-wink","face",expression="wink")
                shot("face-surprised","face",expression="surprised")
                shot("face-smile","face",expression="warm-smile")
                for n in (512,1024):
                    size(n,n)
                    shot(f"fishnet-{n}","torso")
                size(800,800)
                cdp.js("window.valleyStudio.view('three-quarter'); window.valleyStudio.wire(true)")
                time.sleep(.4)
                cdp.shot("wireframe")
                cdp.js("window.valleyStudio.wire(false); window.valleyStudio.bones(true)")
                time.sleep(.4)
                cdp.shot("skeleton")
                cdp.js("window.valleyStudio.bones(false)")
            result=cdp.js("""(() => {
              const q=window.valleyStudio, v=q.valley, B=window.BABYLON;
              const hand=v.node('hand_right');
              const handPos=()=>{hand.computeWorldMatrix(true); return hand.getAbsolutePosition().clone();};
              q.pose('idle',.5); q.render();
              const start=handPos(), skinned=v.meshes.find(m=>m.name.startsWith('Skin'));
              const sample=()=>skinned.getPositionData(true,true).slice();
              const baseSkin=sample();
              q.pose('wave',1.22); q.render();
              const wave=handPos(), waveSkin=sample();
              const maxDelta=(a,b)=>a.reduce((max,n,i)=>Math.max(max,Math.abs(n-b[i])),0);
              const repeat=()=>{q.pose('wave',1.22); q.render(); return handPos();};
              const a=repeat(), b=repeat();
              const morphs={};
              q.pose('idle',.50); q.render(); const baseFace=sample();
              for (const name of v.morphs.keys()){
                v.restoreMorphs(); v.setMorph(name,1); v.update(true);
                morphs[name]={influence:v.stats().morphs[name], maxVertexAxisDelta:maxDelta(baseFace,sample())};
                v.setMorph(name,null);
              }
              v.setOutfit('casual'); const casual=v.stats();
              v.setOutfit('business'); const business=v.stats();
              const faceTargets=Object.keys(morphs);
              v.setOutfit('casual'); q.pose('idle',.5); q.render();
              const ikBefore=handPos();
              v.setHandTarget('right',new B.Vector3(-.24,1.34,.18),{duration:.40});
              v.seek(.7); q.render();
              const ikMove=B.Vector3.Distance(ikBefore,handPos());
              v.setHandTarget('right',null);
              return {meshCount:v.meshes.length,bones:v.bones.size,groups:[...v.groups.keys()],
                casual,business,morphs,faceTargets,handDisplacement:B.Vector3.Distance(start,wave),
                vertexDelta:maxDelta(baseSkin,waveSkin),repeatSeekDistance:B.Vector3.Distance(a,b),
                ikMove,texturesReady:[...v.textures].every(t=>t.isReady()),
                renderer:q.engine.getGlInfo(),version:B.Engine.Version};
            })()""")
            size(1400,900)
            open_page(page)
            cdp.call("Runtime.evaluate",expression="document.getElementById('debug').open=true")
            time.sleep(1.2)
            cdp.shot("viewer")
            result["desktop"]=cdp.js("""(() => { const q=window.valleyStudio;
              return { stats:q.stats(),width:q.engine.getRenderWidth(),height:q.engine.getRenderHeight()}; })()""")
            size(412,830)
            time.sleep(.45)
            cdp.shot("viewer-mobile")
            result["lods"]={}
            for lod in (1,2):
                size(650,650)
                open_page(page+f"?qc&lod={lod}&camera=three-quarter&clip=wave&time=1.05")
                cdp.shot(f"lod-{lod}")
                result["lods"][str(lod)]=cdp.js("""(() => {const q=window.valleyStudio;
                  return {stats:q.stats(),bones:q.valley.bones.size,clips:q.valley.groups.size,
                    texturesReady:[...q.valley.textures].every(t=>t.isReady())};})()""")
            cdp.js("""(() => {
              document.getElementById('quality').value='low';
              document.getElementById('quality').dispatchEvent(new Event('change'));
              window.valleyStudio.pose('idle');
            })()""")
            time.sleep(1.6)
            result["lod2LowQuality"]=cdp.js("""(() => {const q=window.valleyStudio;
              return {fps:q.stats().fps,width:q.engine.getRenderWidth(),height:q.engine.getRenderHeight()};})()""")
            result["browserErrors"]=cdp.errors
            result["serverURL"]=page
            result["documentedServerCommand"]=bool(args.port)
            (DEST/"browser-report.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
            print("Browser proof completed",flush=True)
            cdp.ws.close()
        finally:
            chrome.terminate()
            chrome.wait(timeout=20)
            if args.port:
                server.terminate()
                server.wait(timeout=10)
            else:
                server.shutdown()


if __name__=="__main__":
    main()
