/* A single character layer is drawn at any time. The chair has an independent transform. */
const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const gait = document.getElementById('gait');
const facing = document.getElementById('facing');
const poseSelect = document.getElementById('pose');
const reactionSelect = document.getElementById('reaction');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const files = window.valleyAssets;
const chairX = 677;
const ground = 444;
const renderSize = 375;
const cache = new Map();
const keys = new Set();
const state = {
  x: 330, goal: 330, gait: gait.value, direction: 1, phase: 'standing',
  request: null, clip: null, frame: 0, clock: 0, current: files.ready, view: 'front',
  y: ground, goalY: ground, dance: null,
};
function sprite(path) {
  if (!cache.has(path)) {
    const image = new Image();
    image.src = path;
    cache.set(path, image);
  }
  return cache.get(path);
}
function draw(path, x, y = ground, flip = false) {
  const image = sprite(path);
  if (!image.complete || !image.naturalWidth) return;
  const width = renderSize * image.naturalWidth / image.naturalHeight;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, -width / 2, -renderSize, width, renderSize);
  ctx.restore();
}
function startClip(name, frames, speed, after, options = {}) {
  state.phase = name;
  state.clip = {frames, speed, after, jump: options.jump, facing: options.facing,
    travel: options.travel || 0, startX: state.x};
  state.frame = 0;
  state.clock = 0;
  state.current = frames[0];
  status.textContent = name;
}
function rise() {
  startClip('Rising', files.rise, 145, () => {
    state.phase = 'standing';
    state.current = files.ready;
    resolveRequest();
  });
}
function stopAtReady() {
  state.phase = 'standing';
  state.current = files.directionalActions[state.view]?.punch?.at(-1) || files.ready;
  status.textContent = 'Standing';
}
function resolveRequest() {
  if (!state.request || state.clip) return;
  if (state.phase === 'dancing') {
    state.dance = null;
    const bridge = files.dance['dance-bridges'] || [files.ready];
    startClip('Leaving dance', bridge.slice(-3).concat(files.ready), 115, () => {
      stopAtReady();
      resolveRequest();
    });
    return;
  }
  if (state.phase === 'seated') {
    if (state.request.kind === 'action' && state.request.name === 'retch-seated') {
      state.request = null;
      const frames = files.actions['retch-seated'];
      if (!frames) return;
      startClip('Seated dry heave', [files.seated,...frames,files.seated], 160, () => {
        state.phase = 'seated';
        state.current = files.seated;
        status.textContent = 'Seated';
        resolveRequest();
      });
      return;
    }
    if (state.request.kind === 'sit') {
      state.request = null;
      return;
    }
    rise();
    return;
  }
  const request = state.request;
  if (request.kind === 'move' || request.kind === 'sit') {
    state.goal = request.kind === 'sit' ? chairX : request.x;
    state.goalY = request.kind === 'sit' ? ground : request.y ?? state.y;
    if (Math.hypot(state.x - state.goal, state.y - state.goalY) > 2) {
      if (request.kind === 'sit') {
        state.view = state.goal >= state.x ? 'right' : 'left';
        facing.value = state.view;
      }
      state.phase = 'walking';
      return;
    }
    state.request = null;
    if (request.kind === 'sit') {
      state.direction = 1;
      state.view = 'front';
      facing.value = 'front';
      startClip('Sitting down', files.sit, 135, () => {
        state.phase = 'seated';
        state.current = files.seated;
        status.textContent = 'Seated';
        state.request ||= request.after;
        resolveRequest();
      });
    } else stopAtReady();
    return;
  }
  state.request = null;
  if (request.kind === 'pose') {
    const frames = request.path ? [files.ready, request.path] : [files.ready];
    startClip('Changing pose', frames, 105, () => {
      state.phase = 'standing';
      state.current = request.path || files.ready;
      status.textContent = request.label || 'Standing';
      resolveRequest();
    });
  } else if (request.kind === 'action') {
    const directional = files.directionalActions[state.view]?.[request.name];
    const keys = directional || files.actions[request.name];
    if (!keys) return;
    const neutral = directional ? keys.at(-1) : files.ready;
    const frames = [neutral, ...keys, neutral];
    const travel = ({dodge:36,dive:70,vault:79,'wall-hop':46})[request.name] || 0;
    startClip(request.name, frames, request.name === 'jump' ? 110 : 100, () => {
      stopAtReady();
      resolveRequest();
    }, {jump: ['jump','vault','wall-hop'].includes(request.name), facing: !directional, travel});
  } else if (request.kind === 'dance') {
    const frames = files.dance[request.name];
    if (!frames) return;
    const bridge = files.dance['dance-bridges'] || [files.ready];
    startClip('Entering dance', [files.ready,...bridge.slice(0,3)], 116, () => {
      state.phase = 'dancing';
      state.dance = frames;
      state.clock = 0;
      status.textContent = request.name === 'dance-groove' ? 'Groove' : 'Dance celebration';
      resolveRequest();
    });
  } else stopAtReady();
}
function request(value) {
  if (value.kind==='action' && value.name==='retch-seated' && state.phase!=='seated') {
    value={kind:'sit',after:value};
  }
  state.request = value;
  resolveRequest();
}
function advance(dt) {
  if (state.clip) {
    const clip = state.clip;
    state.clock += dt;
    if (clip.travel) {
      const t=Math.min(1,state.clock/(clip.speed*clip.frames.length));
      state.x=Math.max(134,Math.min(826,clip.startX+state.direction*clip.travel*t*t*(3-2*t)));
    }
    state.frame = Math.floor(state.clock / clip.speed);
    if (state.frame >= clip.frames.length) {
      state.clip = null;
      clip.after();
    } else state.current = clip.frames[state.frame];
    return;
  }
  if (state.phase === 'dancing') {
    state.clock += dt;
    state.current = state.dance[Math.floor(state.clock / 124) % state.dance.length];
    return;
  }
  if (state.phase !== 'walking') return;
  const distance = state.goal - state.x;
  const dy = state.goalY - state.y;
  const len = Math.hypot(distance,dy);
  if (Math.abs(distance)>2) state.direction = Math.sign(distance);
  const speed = ({relaxed:.165,brisk:.264,run:.37,sneak:.093})[state.gait] || .165;
  const travel = Math.min(len,speed*dt);
  if (len > 0) {
    state.x += travel*distance/len;
    state.y += travel*dy/len;
  }
  state.clock += dt;
  const moves=files.moves[state.gait] || files.moves.relaxed;
  const loop = moves[state.view] || moves.front;
  const phaseSpeed=({relaxed:110,brisk:73,run:72,sneak:140})[state.gait] || 110;
  state.current = loop[Math.floor(state.clock / phaseSpeed) % loop.length];
  status.textContent = ({relaxed:'Walking',brisk:'Brisk walk',run:'Running',sneak:'Sneaking'})[state.gait];
  if (len <= 2) {
    stopAtReady();
    resolveRequest();
  }
}
function paint() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#ffffff24';
  ctx.beginPath();
  ctx.moveTo(32, ground);ctx.lineTo(928, ground);ctx.stroke();
  draw(files.chair, chairX);
  const progress = state.clip ? state.clock / (state.clip.speed * state.clip.frames.length) : 0;
  const lift = state.clip?.jump && !reduce ? 62 * Math.sin(Math.PI * Math.max(0, Math.min(1, progress))) : 0;
  const flip = Boolean(state.clip?.facing && state.view === 'left');
  draw(state.current, state.x, state.y - lift, flip);
}
files.poses.forEach(({label,path}) => poseSelect.add(new Option(label,path)));
gait.addEventListener('change', () => {state.gait = gait.value;});
facing.addEventListener('change', () => {
  state.view=facing.value;
  if (state.view==='left'||state.view==='right') state.direction=state.view==='left'?-1:1;
});
poseSelect.addEventListener('change', () => request({kind:'pose',path:poseSelect.value,label:poseSelect.selectedOptions[0].text}));
document.getElementById('sit').onclick = () => request({kind:'sit'});
document.getElementById('rise').onclick = () => request({kind:'stand'});
document.querySelectorAll('[data-act]').forEach(button => {
  button.disabled=!files.actions[button.dataset.act];
  button.onclick = () => request({
    kind:'action',name:button.dataset.act==='retch' ? reactionSelect.value : button.dataset.act,
  });
});
document.querySelectorAll('[data-dance]').forEach(button => {
  button.disabled=!files.dance[button.dataset.dance];
  button.onclick = () => request({kind:'dance',name:button.dataset.dance});
});
canvas.addEventListener('pointerdown', event => {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width * canvas.width;
  const y = (event.clientY - rect.top) / rect.height * canvas.height;
  const targetY=Math.max(395,Math.min(474,y));
  if (Math.abs(x-state.x)>35) state.view=x<state.x?'left':'right';
  else if (Math.abs(targetY-state.y)>5) state.view=targetY<state.y?'back':'front';
  facing.value=state.view;
  request({kind:'move',x:Math.max(134,Math.min(826,x)),y:targetY});
});
document.addEventListener('keydown', event => {
  if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLButtonElement) return;
  const key = event.key.toLowerCase();
  if (['arrowleft','arrowright','arrowup','arrowdown',' ','j','k','l','v'].includes(key)) event.preventDefault();
  if (keys.has(key)) return;
  keys.add(key);
  if (key === 'arrowleft' || key === 'arrowright') {
    state.view=key==='arrowleft'?'left':'right';
    facing.value=state.view;
    request({kind:'move',x:key === 'arrowleft' ? 134 : 826});
  } else if (key==='arrowup'||key==='arrowdown') {
    state.view=key==='arrowup'?'back':'front';
    facing.value=state.view;
    request({kind:'move',x:state.x,y:key==='arrowup'?395:474});
  } else if (key === ' ' || ['j','k','l','v'].includes(key)) {
    request({kind:'action',name:({' ':'jump',j:'punch',k:'kick',l:'dodge',v:'vault'})[key]});
  }
});
document.addEventListener('keyup', event => {
  const key = event.key.toLowerCase();
  keys.delete(key);
  if (key.startsWith('arrow') && state.request?.kind==='move') {
    state.request = {kind:'move',x:state.x,y:state.y};
    state.goal = state.x;
    state.goalY = state.y;
  }
});
let last = performance.now();
function frame(now) {
  const elapsed = Math.min(now - last, 50);
  last = now;
  if (!document.hidden) {
    advance(elapsed);
    paint();
  }
  requestAnimationFrame(frame);
}
const motionPaths = [files.chair,files.ready,files.seated,...files.sit,...files.rise,
  ...Object.values(files.walk).flat(),...Object.values(files.actions).flat(),...files.poses.map(p=>p.path),
  ...Object.values(files.moves).flatMap(x=>Object.values(x).flat()),
  ...Object.values(files.directionalActions).flatMap(x=>Object.values(x).flat()),
  ...Object.values(files.dance).flat()];
Promise.allSettled([...new Set(motionPaths)].map(path => sprite(path).decode())).then(results => {
  const errors = results.filter(result=>result.status==='rejected').length;
  status.textContent = errors ? 'Some sprites could not load' : 'Standing';
  requestAnimationFrame(frame);
});
window.ValleyMotion = {request, state};
