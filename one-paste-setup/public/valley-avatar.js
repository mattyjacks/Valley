// Valley Forever animated avatar. No deps. AI-disclosed software avatar.
// API: ValleyAvatar.mount(el,{src}) -> {setState,setMouth,speak,stop,attachAnalyser,destroy}
(function(global){
'use strict';
var STATES=['idle','listening','thinking','talking','happy'];
function mount(el,opts){
 opts=opts||{};
 el.classList.add('va'); el.dataset.state='idle';
 el.setAttribute('role','img');
 el.setAttribute('aria-label',opts.label||'Valley, animated AI avatar');
 el.innerHTML='<img alt="" src="'+(opts.src||'valley-avatar.webp')+'">'+
  '<span class="va-lid l"></span><span class="va-lid r"></span>'+
  '<span class="va-mouth"></span><span class="va-glow"></span>'+
  '<span class="va-dots" aria-hidden="true"><i></i><i></i><i></i></span>'+
  '<span class="va-caption" aria-live="polite"></span><span class="va-badge">Valley · AI</span>';
 var reduced=global.matchMedia&&global.matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(reduced||opts.reducedMotion)el.classList.add('va-reduced');
 var blinkT=null,talkT=null,raf=null,utter=null;
 function blink(){ if(el.classList.contains('va-reduced'))return;
   el.classList.remove('va-blink'); void el.offsetWidth; el.classList.add('va-blink');
   blinkT=setTimeout(blink,1800+Math.random()*3200); }
 blinkT=setTimeout(blink,900);
 function setState(s){ if(STATES.indexOf(s)<0)s='idle'; el.dataset.state=s;
   if(s!=='talking')setMouth(0); return s; }
 function setMouth(v){ v=Math.max(0,Math.min(1,+v||0));
   el.style.setProperty('--mouth',v.toFixed(3)); }
 function stopTalkAnim(){ if(talkT){clearInterval(talkT);talkT=null;} setMouth(0); }
 function fakeLipSync(){ stopTalkAnim(); var t=0;
   talkT=setInterval(function(){ t+=.09;
     setMouth(.25+.65*Math.abs(Math.sin(t*2.7)*Math.sin(t*.9))); },70); }
 var caption=el.querySelector('.va-caption'),words=[],wordT=null;
 function setCaption(text){ words=String(text||'').split(/\s+/).filter(Boolean);
   caption.innerHTML=words.map(function(w){var d=document.createElement('span');
     d.className='w';d.textContent=w;return d.outerHTML;}).join(' '); }
 function highlight(i){ var spans=caption.children;
   for(var j=0;j<spans.length;j++){spans[j].classList.toggle('on',j===i);
     spans[j].classList.toggle('done',j<i);} if(i>=0)setMouth(.45+Math.random()*.55); }
 function clearCaption(){caption.innerHTML='';words=[];}
 function wordTimer(msPerWord,done){ var i=0; highlight(0);
   wordT=setInterval(function(){ i++; if(i>=words.length){clearInterval(wordT);wordT=null;
     highlight(-1); if(done)done(); } else highlight(i); },msPerWord||320); }
 // Text streaming: feed tokens/words, caption+mouth animate as they arrive.
 function streamStart(){clearCaption();setState('talking');}
 function streamWord(w){ words.push(w); var d=document.createElement('span');
   d.className='w'; d.textContent=w; if(caption.children.length)caption.appendChild(document.createTextNode(' '));
   caption.appendChild(d); highlight(words.length-1); }
 function streamEnd(){highlight(-1);stopTalkAnim();setState('idle');}
 // TTS hook: speechSynthesis drives talking state + approximate lip sync.
 function speak(text,ttsOpts){ ttsOpts=ttsOpts||{}; setCaption(text);
   if(!('speechSynthesis' in global)){ setState('talking'); fakeLipSync();
     wordTimer(320,function(){stopTalkAnim();setState('idle');});
     return false; }
   global.speechSynthesis.cancel();
   utter=new SpeechSynthesisUtterance(text);
   if(ttsOpts.rate)utter.rate=ttsOpts.rate; if(ttsOpts.pitch)utter.pitch=ttsOpts.pitch;
   if(ttsOpts.voice)utter.voice=ttsOpts.voice;
   utter.onstart=function(){setState('talking');fakeLipSync();wordTimer(340);};
   utter.onboundary=function(e){ if(typeof e.charIndex==='number'){
     var upto=text.slice(0,e.charIndex).trim(); highlight(upto?upto.split(/\s+/).length-1:0); }
     setMouth(.55+Math.random()*.45); };
   utter.onend=utter.onerror=function(){if(wordT)clearInterval(wordT);highlight(-1);stopTalkAnim();setState('idle');
     if(ttsOpts.onend)ttsOpts.onend();};
   global.speechSynthesis.speak(utter); return true; }
 // Real lip sync: pass WebAudio AnalyserNode from any TTS <audio>/stream.
 function attachAnalyser(analyser){ var data=new Uint8Array(analyser.frequencyBinCount);
   cancelAnimationFrame(raf);
   (function loop(){ analyser.getByteTimeDomainData(data);
     var sum=0; for(var i=0;i<data.length;i++){var d=(data[i]-128)/128;sum+=d*d;}
     setMouth(Math.min(1,Math.sqrt(sum/data.length)*3.2));
     raf=requestAnimationFrame(loop); })();
   return function(){cancelAnimationFrame(raf);setMouth(0);}; }
 function destroy(){ clearTimeout(blinkT); stopTalkAnim(); cancelAnimationFrame(raf);
   if('speechSynthesis' in global)global.speechSynthesis.cancel(); el.innerHTML=''; }
 return {setState:setState,setMouth:setMouth,speak:speak,setCaption:setCaption,highlight:highlight,streamStart:streamStart,streamWord:streamWord,streamEnd:streamEnd,attachAnalyser:attachAnalyser,
   stop:function(){stopTalkAnim();setState('idle');
     if('speechSynthesis' in global)global.speechSynthesis.cancel();},
   destroy:destroy,el:el};
}
global.ValleyAvatar={mount:mount,states:STATES};
})(window);
