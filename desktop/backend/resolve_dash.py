"""Valley Forever startup main window: DaVinci Resolve style layout.

Valley Net sits center screen in the program viewer where the video
preview would be. Panels around her: media pool / agents left,
inspector right, timeline + chat bottom. Fullscreen Valley via F11,
button, or double-click. Mouth movement: MuseTalk when a realtime
command is configured, otherwise viseme amplitude fallback driven by
the Kokoro speech waveform in realtime (WebAudio analyser).
"""
DASH_HTML = """<!doctype html><html lang=en><head><meta charset=utf-8>
<title>Valley Forever</title><meta name=viewport content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}html,body{height:100%}body{background:linear-gradient(180deg,#0d0221 0%,#2a0a4a 45%,#12002e 100%);color:#f5e9ff;
font-family:system-ui,Segoe UI,sans-serif;margin:0;display:flex;flex-direction:column;overflow:hidden}
a{color:#9ad}button{background:#2c2c2c;color:#eee;border:1px solid #444;border-radius:4px;
padding:6px 12px;cursor:pointer}button:hover{background:#3a3a3a}
button.primary{background:linear-gradient(90deg,#ff2e88,#7b2ff7);border-color:#ff2e88;box-shadow:0 0 14px rgba(255,46,136,.6)}
input,select,textarea{background:#1c1c1c;color:#eee;border:1px solid #3d3d3d;border-radius:4px;padding:8px}
#topbar{display:flex;align-items:center;gap:14px;background:rgba(20,4,44,.72);backdrop-filter:blur(14px);border-bottom:1px solid rgba(255,46,136,.55);box-shadow:0 0 18px rgba(255,46,136,.35);
padding:6px 12px;flex:0 0 auto}
#topbar .logo{font-family:Georgia,serif;letter-spacing:3px;color:#fff;font-size:15px}
#topbar nav{display:flex;gap:2px;margin:0 auto}
#topbar nav a{color:#bbb;text-decoration:none;padding:6px 12px;border-radius:4px;font-size:13px}
#topbar nav a.on,#topbar nav a:hover{background:#333;color:#fff}
.pill{font-size:11px;border:1px solid #444;border-radius:999px;padding:3px 10px;color:#9f9}
#mid{flex:1;display:grid;grid-template-columns:230px 1fr 290px;min-height:0}
.panel{background:rgba(24,8,52,.58);backdrop-filter:blur(16px);border-right:1px solid rgba(55,224,255,.35);padding:10px;overflow:auto;font-size:13px}
.panel.right{border-right:0;border-left:1px solid rgba(55,224,255,.35)}
.panel h3{margin:4px 0 8px;font-size:11px;letter-spacing:2px;color:#888;text-transform:uppercase}
.panel pre{white-space:pre-wrap;font-size:11px;color:#aaa}
.agent{padding:7px 8px;border:1px solid rgba(255,255,255,.18);border-radius:10px;margin:0 0 6px;background:rgba(255,255,255,.07);backdrop-filter:blur(10px);box-shadow:inset 0 1px 0 rgba(255,255,255,.15)}
.agent b{color:#fff}.agent span{display:block;color:#888;font-size:11px}
.tool{display:block;padding:7px 8px;color:#ccc;text-decoration:none;border-radius:4px}
.tool:hover{background:#2a2a2a;color:#fff}
#stage{display:flex;flex-direction:column;min-width:0;background:radial-gradient(ellipse 70% 55% at 50% 38%,rgba(255,46,136,.34),transparent 65%),repeating-linear-gradient(0deg,transparent 0 34px,rgba(55,224,255,.13) 34px 35px),repeating-linear-gradient(90deg,transparent 0 34px,rgba(255,46,136,.10) 34px 35px),linear-gradient(180deg,#1b0538,#0d0221)}
#viewerwrap{flex:1;display:flex;align-items:center;justify-content:center;padding:14px;min-height:0}
#viewer{position:relative;width:100%;max-width:calc((100vh - 300px)*16/9);aspect-ratio:16/9;
background:#000;border:1px solid rgba(255,46,136,.8);border-radius:10px;box-shadow:0 0 34px rgba(255,46,136,.55),0 0 90px rgba(55,224,255,.30),0 8px 40px #000;overflow:hidden}
#viewer:fullscreen{max-width:none;width:100%;height:100%;aspect-ratio:auto;border:0}
#valleyimg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center}
#viewer.speaking #valleyimg{animation:bob 0.9s ease-in-out infinite alternate}
@keyframes bob{from{transform:scale(1.002) translateY(0)}to{transform:scale(1.006) translateY(2px)}}
#mouth{position:absolute;left:41.5%;top:60.5%;width:4.6%;height:2.2%;transform:translate(-50%,-50%) scaleY(0.25);
background:radial-gradient(ellipse at center,rgba(90,10,25,.92) 0%,rgba(150,45,60,.55) 55%,transparent 78%);
border-radius:50%;opacity:0;pointer-events:none;mix-blend-mode:multiply}
#viewer.speaking #mouth{opacity:1}
.safe{position:absolute;inset:5%;border:1px solid rgba(255,255,255,.14);pointer-events:none}
#tc{position:absolute;top:8px;left:10px;font-family:ui-monospace,monospace;font-size:12px;color:#fff;
background:rgba(0,0,0,.45);padding:2px 8px;border-radius:3px}
#vlabel{position:absolute;top:8px;right:10px;font-size:11px;letter-spacing:2px;color:#fff;
background:rgba(0,0,0,.45);padding:2px 8px;border-radius:3px}
#caption{position:absolute;left:6%;right:6%;bottom:5%;text-align:center;color:#fff;font-size:17px;background:rgba(13,2,33,.45);backdrop-filter:blur(8px);border-radius:10px;padding:6px 12px;
text-shadow:0 2px 8px #000,0 0 3px #000;pointer-events:none}
#transport{display:flex;gap:8px;align-items:center;justify-content:center;padding:4px 0 10px;flex:0 0 auto}
#timeline{flex:0 0 auto;background:rgba(16,3,38,.78);backdrop-filter:blur(16px);border-top:1px solid rgba(55,224,255,.45);padding:8px 12px 10px}
.track{display:flex;align-items:center;gap:8px;margin:0 0 5px}
.track .th{flex:0 0 44px;font-size:11px;color:#999;text-align:right}
.clip{flex:1;height:26px;border-radius:3px;position:relative;overflow:hidden}
.clip.v{background:linear-gradient(90deg,#ff2e88,#7b2ff7,#37e0ff);color:#ffd7ef;font-size:11px;
display:flex;align-items:center;padding:0 10px}
.clip.a{background:#123324}#wave{width:100%;height:100%;display:block}
#playhead{position:relative;height:0}#playhead i{position:absolute;top:-64px;bottom:0;width:2px;
background:#ff3b30;left:52px;height:64px}
#chatbar{display:flex;gap:8px;margin-top:8px}
#msg{flex:1;resize:none}#reply{color:#eee;font-size:13px;margin:6px 0 0;white-space:pre-wrap;
max-height:64px;overflow:auto}
label.chk{font-size:12px;color:#aaa;display:flex;align-items:center;gap:5px}
@media(max-width:900px){#mid{grid-template-columns:1fr}.panel{display:none}}
</style></head><body>
<div id=topbar><div class=logo>VALLEY FOREVER</div>
<nav><a class=on href="/">Valley</a><a href=/grid>Agents</a><a href=/games>Games</a>
<a href=/email-video>Email Video</a><a href=/cleanup>Cleanup</a>
<a href=/self-improve>Self-Improve</a><a href=/settings>Settings</a></nav>
<span class=pill id=syncpill>lip sync: checking</span>
<button id=fsbtn title="Fullscreen Valley (F11)">&#x26F6; Fullscreen</button></div>
<div id=mid>
<aside class=panel><h3>Media Pool - Agents</h3><div id=agents>loading</div>
<h3 style="margin-top:14px">Tools</h3>
<a class=tool href=/grid>Agent grid</a><a class=tool href=/games>Games Tester</a>
<a class=tool href=/email-video>Email Video</a><a class=tool href=/cleanup>Cleanup</a>
<a class=tool href=/self-improve>Self-Improvement</a><a class=tool href=/settings>Settings Advanced</a>
<a class=tool href=/pwa>Light PWA</a></aside>
<main id=stage><div id=viewerwrap><div id=viewer title="Double-click for fullscreen Valley">
<img id=valleyimg src="/valley-net.jpg" alt="Valley Net">
<div id=mouth></div><div class=safe></div>
<div id=tc>00:00:00:00</div><div id=vlabel>VALLEY NET - SYNTHWAVE PROGRAM</div>
<div id=caption></div></div></div>
<div id=transport><button onclick="speakDemo()">&#9654; Hear Valley</button>
<button onclick="toggleFS()">&#x26F6; Fullscreen (F11)</button>
<label class=chk><input type=checkbox id=speakchk checked> Speak replies (Kokoro)</label></div>
</main>
<aside class="panel right"><h3>Inspector</h3>
<label style="font-size:12px;color:#888">Brain</label>
<select id=brain style="width:100%"><option value=gemma>Gemma 4 12B quality</option>
<option value=hermes>Hermes 4 14B persona</option>
<option value=hermes-uncensored>Hermes Uncensored gated</option></select>
<h3 style="margin-top:14px">Status</h3><pre id=status>loading</pre>
<button onclick="load()">Refresh status</button>
{SELECTOR}</aside></div>
<div id=timeline><div id=playhead><i></i></div>
<div class=track><div class=th>V1</div><div class="clip v">Valley Net - program viewer - DIE TRYING!!!</div></div>
<div class=track><div class=th>A1</div><div class="clip a"><canvas id=wave></canvas></div></div>
<div id=chatbar><textarea id=msg rows=2 placeholder="Say something, sir"></textarea>
<button class=primary onclick="chat()">Send</button></div>
<pre id=reply></pre></div>
<script>
const viewer=document.getElementById('viewer'),mouth=document.getElementById('mouth'),
caption=document.getElementById('caption'),tc=document.getElementById('tc');
function toggleFS(){if(document.fullscreenElement){document.exitFullscreen()}
else{viewer.requestFullscreen&&viewer.requestFullscreen()}}
document.getElementById('fsbtn').onclick=toggleFS;
viewer.addEventListener('dblclick',toggleFS);
addEventListener('keydown',e=>{if(e.key==='F11'){e.preventDefault();toggleFS()}});
setInterval(()=>{let d=new Date(),p=n=>String(n).padStart(2,'0');
tc.textContent=p(d.getHours())+':'+p(d.getMinutes())+':'+p(d.getSeconds())+':'+p(Math.floor(d.getMilliseconds()/40))},40);
async function load(){try{let r=await fetch('/api/status');
status.textContent=JSON.stringify(await r.json(),null,2)}catch(e){status.textContent='status unavailable'}
try{let a=await fetch('/api/agents');
agents.innerHTML=(await a.json()).agents.map(x=>'<div class=agent><b>'+x.name+'</b><span>'+x.role+'</span></div>').join('')}
catch(e){agents.textContent='agents unavailable'}
try{let s=await (await fetch('/api/lipsync/status')).json();
syncpill.textContent='lip sync: '+s.mode}catch(e){syncpill.textContent='lip sync: viseme'}}
let actx,analyser,raf;
function animateMouth(){const data=new Uint8Array(analyser.fftSize);
const cv=document.getElementById('wave'),g=cv.getContext('2d');
cv.width=cv.clientWidth;cv.height=cv.clientHeight;
(function tick(){analyser.getByteTimeDomainData(data);let sum=0;
for(let i=0;i<data.length;i++){let v=(data[i]-128)/128;sum+=v*v}
let amp=Math.min(1,Math.sqrt(sum/data.length)*3.2);
mouth.style.transform='translate(-50%,-50%) scaleY('+(0.25+amp*2.6)+') scaleX('+(1+amp*0.25)+')';
g.fillStyle='#123324';g.fillRect(0,0,cv.width,cv.height);g.strokeStyle='#3ddc84';g.beginPath();
for(let x=0;x<cv.width;x++){let v=data[Math.floor(x/cv.width*data.length)]/255;
x?g.lineTo(x,v*cv.height):g.moveTo(x,v*cv.height)}g.stroke();
raf=requestAnimationFrame(tick)})()}
async function speak(text){caption.textContent=text;
let r=await fetch('/api/voice',{method:'POST',headers:{'Content-Type':'application/json'},
body:JSON.stringify({text:text.slice(0,600)})});let j=await r.json();if(!j.job_id)return;
for(let i=0;i<120;i++){await new Promise(s=>setTimeout(s,250));
let s=await (await fetch('/api/voice/'+j.job_id)).json();
if(s.status==='done')break;if(s.status==='failed'||s.status==='queued-stub')return}
let audio=new Audio('/api/voice-file/'+j.job_id);
actx=actx||new (window.AudioContext||window.webkitAudioContext)();
let src=actx.createMediaElementSource(audio);analyser=actx.createAnalyser();
analyser.fftSize=1024;src.connect(analyser);analyser.connect(actx.destination);
viewer.classList.add('speaking');animateMouth();
audio.onended=()=>{viewer.classList.remove('speaking');cancelAnimationFrame(raf);
mouth.style.transform='translate(-50%,-50%) scaleY(0.25)'};
await actx.resume();audio.play()}
function speakDemo(){speak('Yes sir? Valley Net, at your service.')}
async function chat(){reply.textContent='thinking, one GPU tenant at a time...';caption.textContent='';
let r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
body:JSON.stringify({message:msg.value,brain:brain.value})});let j=await r.json();
reply.textContent=j.reply||j.error||'';
if(j.reply&&document.getElementById('speakchk').checked)speak(j.reply)}
msg.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();chat()}});
load();
</script></body></html>"""
