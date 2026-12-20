import { ValleyPuppet, expressions } from "./valley-puppet.js";

const B = window.BABYLON;
const id = name => document.getElementById(name);
const query = new URLSearchParams(location.search);
const qc = query.has("qc");
if (qc) document.body.classList.add("qc");

const labels = {
  idle: "Idle", talking: "Talking", wave: "Wave", "point-viewer": "Point at viewer",
  "point-right": "Point right", "point-mouth": "Point at mouth", "thumbs-up": "Thumbs up",
  peace: "Peace sign", "double-peace": "Double peace", "heart-hands": "Heart hands",
  presenting: "Present", "hands-clasped": "Clasp hands", "hand-on-hip": "Hand on hip",
  "arms-crossed": "Arms crossed", thinking: "Thinking", shrug: "Shrug", surprised: "Surprised",
  laugh: "Laugh", "blink-gaze": "Blink and gaze", "viseme-test": "Visemes", "head-rom": "Head range",
  "arm-rom": "Arm range",
};
const presets = {
  hero: [.98, 1.46, 1.27, 0,1.24,0], front: [Math.PI/2,1.53,1.33,0,1.24,0],
  "three-quarter": [.81,1.46,1.28,0,1.24,0], "three-quarter-right": [2.32,1.46,1.28,0,1.24,0],
  profile: [.0,1.49,1.27,0,1.24,0], "profile-right": [Math.PI,1.49,1.27,0,1.24,0],
  back: [-Math.PI/2,1.48,1.27,0,1.24,0], top: [1.22,.30,1.31,0,1.23,.005],
  face: [1.22,1.48,.49,0,1.506,.048], hand: [1.76,1.53,.49,-.305,1.427,.192],
  "hand-back": [4.73,1.50,.51,-.305,1.427,.192],
  torso: [1.39,1.50,.73,0,1.177,.059],
};
const title = key => key.replace(/[_-]/g," ").replace(/^./,c=>c.toUpperCase());
const option = (key, name) => new Option(name ?? title(key),key);

async function main() {
  const canvas = id("viewport");
  const engine = new B.Engine(canvas,true,{preserveDrawingBuffer:qc,stencil:true,alpha:true,premultipliedAlpha:false},false);
  const scene = new B.Scene(engine);
  scene.useRightHandedSystem = true;
  scene.clearColor = new B.Color4(0,0,0,0);
  scene.ambientColor = new B.Color3(.43,.43,.43);
  const camera = new B.ArcRotateCamera("Orbit",1.05,1.47,1.25,new B.Vector3(0,1.24,0),scene);
  camera.minZ=.015;
  camera.maxZ=40;
  camera.fov=.64;
  camera.lowerRadiusLimit=.14;
  camera.upperRadiusLimit=3.4;
  camera.wheelDeltaPercentage=.036;
  camera.panningSensibility=4000;
  camera.attachControl(canvas,true);
  scene.imageProcessingConfiguration.toneMappingEnabled=true;
  scene.imageProcessingConfiguration.toneMappingType=B.ImageProcessingConfiguration.TONEMAPPING_ACES;
  scene.imageProcessingConfiguration.exposure=1.0;
  scene.imageProcessingConfiguration.contrast=1.045;
  const hemi = new B.HemisphericLight("Soft environment",new B.Vector3(.04,1,.13),scene);
  hemi.diffuse=new B.Color3(.92,.90,.85);
  hemi.groundColor=new B.Color3(.35,.41,.48);
  hemi.intensity=1.11;
  const directional = (name, position, color, power) => {
    const light=new B.DirectionalLight(name,new B.Vector3(...position),scene);
    light.diffuse=new B.Color3(...color);
    light.intensity=power;
    return light;
  };
  const key=directional("Warm key",[.62,-.73,-.69],[1,.86,.70],1.95);
  const fill=directional("Cool fill",[-.80,-.12,-.63],[.63,.76,1],.71);
  const rim=directional("Rim",[-.61,-.53,.77],[.74,.86,1],1.80);
  const fxaa=new B.FxaaPostProcess("Edge antialiasing",1,camera);
  const lod=query.get("lod");
  const valley=await ValleyPuppet.create(scene,
    lod==="1"||lod==="2" ? "valley-lod"+lod+".gltf" : "valley-3d.glb");
  const clips=valley.groups;
  const buttons=new Map();
  let skeletons=[];
  let turn=false;
  let speechTimer;
  let lastStats=0;
  let selecting=false;
  let pointerActive=false;
  const pose = (name, seconds = null) => {
    if (!valley.setGesture(name,{duration:seconds===null?.32:0})) return;
    if (seconds!==null) valley.seek(seconds);
    else valley.pause(false);
    const clip=clips.get(name);
    id("seek").max=(clip.to-clip.from)/(clip.targetedAnimations[0]?.animation.framePerSecond || 30);
    id("seek").value=seconds??0;
    id("seek-value").value=(seconds??0).toFixed(2)+" s";
    id("pause").setAttribute("aria-pressed",String(seconds!==null));
    for (const [key,button] of buttons) button.setAttribute("aria-pressed",String(key===name));
  };
  for (const [name,label] of Object.entries(labels)) {
    if (!clips.has(name)) continue;
    const button=document.createElement("button");
    button.type="button";
    button.textContent=label;
    button.setAttribute("aria-pressed",String(name==="idle"));
    button.addEventListener("click",()=>pose(name));
    buttons.set(name,button);
    id("gestures").append(button);
  }
  document.querySelectorAll("[data-outfit]").forEach(button=>button.addEventListener("click",()=>{
    valley.setOutfit(button.dataset.outfit);
    document.querySelectorAll("[data-outfit]").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
  }));
  const tabs=[...document.querySelectorAll('[role="tab"]')];
  const selectTab=tab=>{
    tabs.forEach(item=>{
      item.setAttribute("aria-selected",String(item===tab));
      item.tabIndex=item===tab?0:-1;
      id(item.getAttribute("aria-controls")).hidden=item!==tab;
    });
  };
  tabs.forEach((tab,index)=>{
    tab.addEventListener("click",()=>selectTab(tab));
    tab.addEventListener("keydown",event=>{
      if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
      event.preventDefault();
      const next=event.key==="Home"?0:event.key==="End"?tabs.length-1:
        (index+tabs.length+(event.key==="ArrowRight"?1:-1))%tabs.length;
      tabs[next].focus();
      selectTab(tabs[next]);
    });
  });
  selectTab(tabs[0]);
  const view=(name)=>{
    const [alpha,beta,radius,x,y,z]=presets[name]??presets.hero;
    camera.setTarget(new B.Vector3(x,y,z));
    camera.alpha=alpha;
    camera.beta=beta;
    camera.radius=radius;
    camera.inertialAlphaOffset=0;
    camera.inertialBetaOffset=0;
    camera.inertialRadiusOffset=0;
    id("camera").value=name;
    if (name==="hand"&&!qc) pose("wave",1.15);
  };
  const background=(name)=>{
    document.querySelector(".stage").dataset.background=name;
    id("background").value=name;
  };
  const lights=(name)=>{
    if (name==="neutral") {
      key.diffuse.set(.98,.98,1); fill.diffuse.set(.96,.96,1); rim.diffuse.set(1,1,1);
    } else if (name==="rim") {
      key.diffuse.set(1,.80,.65); fill.diffuse.set(.42,.60,1); rim.diffuse.set(.48,.69,1);
    } else {
      key.diffuse.set(1,.86,.70); fill.diffuse.set(.63,.76,1); rim.diffuse.set(.74,.86,1);
    }
  };
  const quality=()=>{
    const setting=id("quality").value;
    const dpi=Math.min(devicePixelRatio||1,setting==="high"?1.5:1.15);
    engine.setHardwareScalingLevel((setting==="low"?1.45:1)/dpi);
    fxaa.samples=setting==="high"?2:1;
    engine.resize();
  };
  const wire=active=>{
    for (const material of valley.materials) material.wireframe=active;
  };
  const bones=active=>{
    if (active&&!skeletons.length) {
      skeletons=valley.skeletons.map(s=>{
        const bound=valley.meshes.find(m=>m.skeleton===s);
        const helper=new B.Debug.SkeletonViewer(s,bound,scene);
        helper.color=new B.Color3(1,.72,.28);
        return helper;
      });
    }
    for (const helper of skeletons) helper.isEnabled=active;
  };
  id("camera").addEventListener("change",event=>view(event.target.value));
  id("background").addEventListener("change",event=>background(event.target.value));
  id("lighting").addEventListener("change",event=>lights(event.target.value));
  id("quality").addEventListener("change",quality);
  id("wireframe").addEventListener("change",event=>wire(event.target.checked));
  id("skeleton").addEventListener("change",event=>bones(event.target.checked));
  id("turntable").addEventListener("click",event=>{
    turn=!turn;
    event.currentTarget.setAttribute("aria-pressed",String(turn));
  });
  id("reduced").checked=valley.reduced;
  id("reduced").addEventListener("change",event=>valley.setReducedMotion(event.target.checked));
  id("pause").addEventListener("click",event=>{
    valley.pause(!valley.paused);
    event.currentTarget.setAttribute("aria-pressed",String(valley.paused));
  });
  id("replay").addEventListener("click",()=>pose(valley.clip?.name??"idle"));
  id("seek").addEventListener("input",event=>{
    selecting=true;
    valley.seek(Number(event.target.value));
    id("seek-value").value=Number(event.target.value).toFixed(2)+" s";
    id("pause").setAttribute("aria-pressed","true");
    selecting=false;
  });
  for (const name of Object.keys(expressions)) id("expression").add(option(name));
  id("expression").addEventListener("change",event=>valley.setExpression(event.target.value));
  for (const name of ["rest","closed","fv","sz","slight","eh","ah","ee","oh","oo","tongue"]) id("viseme").add(option(name));
  id("viseme").addEventListener("change",event=>valley.setViseme(event.target.value, event.target.value==="rest"?0:.78));
  id("amplitude").addEventListener("input",event=>valley.setTalking(event.target.value));
  id("speech-test").addEventListener("click",()=>{
    clearTimeout(speechTimer);
    pose("talking");
    valley.setTalking(.73);
    id("amplitude").value=.73;
    speechTimer=setTimeout(()=>{
      valley.setTalking(0);
      id("amplitude").value=0;
      pose("idle");
    },4200);
  });
  canvas.addEventListener("pointermove",event=>{
    pointerActive=true;
    if (!id("follow").checked) return;
    const rect=canvas.getBoundingClientRect();
    const point=new B.Vector3((event.clientX/rect.width-.5)*1.75,1.48+( .5-event.clientY/rect.height)*1.3,1.7);
    valley.lookAt(point);
  });
  canvas.addEventListener("pointerleave",()=>{pointerActive=false; valley.lookAt(null);});
  id("follow").addEventListener("change",()=>{ if (!id("follow").checked||!pointerActive) valley.lookAt(null); });
  for (const name of valley.morphs.keys()) {
    const label=document.createElement("label");
    label.textContent=title(name);
    const input=document.createElement("input");
    Object.assign(input,{type:"range",min:"0",max:"1",step:".01",value:"0"});
    input.addEventListener("input",()=>valley.setMorph(name,Number(input.value)));
    label.append(input);
    id("morphs").append(label);
  }
  id("reset-morphs").addEventListener("click",()=>{
    for (const input of id("morphs").querySelectorAll("input")) input.value=0;
    valley.manual.clear();
  });
  quality();
  view(query.get("camera")??"hero");
  if (query.get("outfit")) valley.setOutfit(query.get("outfit"));
  if (query.has("wire")) wire(true);
  if (query.has("bones")) bones(true);
  if (query.get("background")) background(query.get("background"));
  if (query.get("lighting")) lights(query.get("lighting"));
  pose(query.get("clip")??"idle",query.has("time")?Number(query.get("time")):null);
  if (query.get("expression")) valley.setExpression(query.get("expression"));
  if (query.get("viseme")) valley.setViseme(query.get("viseme"),.95);
  id("status").hidden=true;

  let frames=0;
  const render=()=>{
    if (document.hidden) return;
    if (turn&&!valley.reduced) camera.alpha+=.00023*Math.min(engine.getDeltaTime(),55);
    scene.render();
    frames++;
    const now=performance.now();
    if (now-lastStats<400) return;
    lastStats=now;
    const stats=valley.stats();
    const morphs=Object.entries(stats.morphs).filter(([,v])=>v>.01).map(([key,value])=>key+" "+value.toFixed(2));
    id("statistics").textContent=[
      Math.round(stats.fps)+" FPS",stats.triangles.toLocaleString()+" triangles",
      stats.draws+" character draw calls / main pass",
      (stats.textures/1048576).toFixed(1)+" MiB estimated texture residency",
      "Clip "+(stats.clip??"—"),morphs.join("\n")||"Morphs neutral",
    ].join("\n");
    if (!selecting&&!valley.paused&&valley.clip?.animatables.length) {
      const group=valley.clip;
      const frame=group.animatables[0].masterFrame;
      const fps=group.targetedAnimations[0]?.animation.framePerSecond||30;
      const time=Math.max(0,(frame-group.from)/fps);
      id("seek").value=time;
      id("seek-value").value=time.toFixed(2)+" s";
    }
  };
  engine.runRenderLoop(render);
  const resize=()=>engine.resize();
  window.addEventListener("resize",resize);
  const cleanup=()=>{
    clearTimeout(speechTimer);
    engine.stopRenderLoop(render);
    for (const helper of skeletons) helper.dispose();
    valley.dispose();
    scene.dispose();
    engine.dispose();
    window.removeEventListener("resize",resize);
  };
  window.addEventListener("pagehide",event=>{if (!event.persisted) cleanup();},{once:true});
  window.valleyStudio={valley,scene,engine,camera,view,background,lights,pose,wire,bones,cleanup,
    stats:()=>valley.stats(),render,get frames(){return frames;}};
}

main().catch(error=>{
  console.error(error);
  id("status").hidden=false;
  id("status").textContent="Unable to load Valley. "+error.message;
  id("statistics").textContent=error.stack??String(error);
  window.valleyError=String(error.stack??error);
});
