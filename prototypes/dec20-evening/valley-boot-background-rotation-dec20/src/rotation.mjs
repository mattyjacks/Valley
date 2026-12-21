// Valley boot background rotation: a different background every boot.
export const BACKGROUNDS = [
 ['aurora-drift','Aurora Drift','calm'],['cosmic-dust','Cosmic Dust','calm'],
 ['neon-grid','Neon Grid','energy'],['soft-bokeh','Soft Bokeh','calm'],
 ['window-rain','Window Rain','calm'],['firefly-meadow','Firefly Meadow','calm'],
 ['ocean-waves','Ocean Waves','calm'],['ember-rise','Ember Rise','energy'],
 ['floating-geometry','Floating Geometry','energy'],['sakura-fall','Sakura Fall','calm'],
 ['gentle-snow','Gentle Snow','calm'],['glyph-rain','Glyph Rain','energy'],
 ['sunset-clouds','Sunset Clouds','calm'],['pulse-rings','Pulse Rings','energy'],
 ['midnight-solid','Midnight Solid','calm'],['synthwave-sunset','Synthwave Sunset','energy'],
 ['galaxy-spiral','Galaxy Spiral','energy'],['lava-lamp','Lava Lamp','calm'],
 ['plasma-waves','Plasma Waves','energy'],['starfield-warp','Starfield Warp','energy'],
 ['jellyfish-drift','Jellyfish Drift','calm'],['circuit-pulse','Circuit Pulse','energy'],
 ['crystal-cave','Crystal Cave','calm'],['desert-dunes','Desert Dunes','calm'],
 ['thunderstorm','Thunderstorm','energy'],['confetti-burst','Confetti Burst','energy'],
 ['kaleidoscope','Kaleidoscope','energy'],['waterfall-mist','Waterfall Mist','calm'],
 ['neon-tunnel','Neon Tunnel','energy'],['paper-lanterns','Paper Lanterns','calm'],
].map(([id,name,mood])=>({id,name,mood}));

// Deterministic PRNG so a device sequence is stable and testable.
function rng(seed){let a=seed>>>0||1;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function shuffled(ids,seed){const r=rng(seed),a=[...ids];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}

// Shuffle-bag: every background appears once before any repeats, and the
// first of a new bag never equals the last of the previous bag.
export function bagFor(seed,pool){return shuffled(pool,seed)}
export function backgroundForBoot({seed=1,boot=0,mode='rotate',pinned=null,mood=null}={}){
  if(mode==='pinned'){const b=BACKGROUNDS.find(x=>x.id===pinned);if(!b)throw new Error('unknown pinned background');return b}
  let pool=BACKGROUNDS.filter(b=>!mood||b.mood===mood).map(b=>b.id);
  if(pool.length<2)throw new Error('pool too small to rotate');
  const bagIndex=Math.floor(boot/pool.length), pos=boot%pool.length;
  let bag=bagFor(seed+bagIndex*7919,pool);
  if(bagIndex>0){
    const prev=bagFor(seed+(bagIndex-1)*7919,pool);
    // boundary fix must be identical whether computed from prev or current side
    if(bag[0]===prev[prev.length-1]) [bag[0],bag[1]]=[bag[1],bag[0]];
  }
  return BACKGROUNDS.find(b=>b.id===bag[pos]);
}
export function nextBoots(opts,n){return Array.from({length:n},(_,i)=>backgroundForBoot({...opts,boot:(opts.boot||0)+i}))}
// Boot counter + seed live in the system shard, so Guest wipe never resets
// the rotation and every boot (Guest or signed-in) advances it exactly once.
export function advance(state){return {...state,boot:(state.boot||0)+1,last:backgroundForBoot(state).id}}
export const POLICY={
 defaultMode:'rotate', differentEveryBoot:true, repeatOnlyAfterAllSeen:true,
 sameTwiceInARow:false, stagesShareOneScene:true, desktopInheritsBootBackground:true,
 firstSetupLogo:'midnight-solid', userCanPinFavorite:true, userCanPickCalmOnly:true,
 reducedMotion:'static frame of that boot background', tier0:'static PNG, 10 FPS governor on 4GB',
 offlineBundled:true, quota:0, counterStoredIn:'system shard (Guest wipe does not reset)',
 businessOutfit:'same rotation, calmer palette treatment', casualOutfit:'full color',
};
