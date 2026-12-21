// Maximum-aesthetics boot choreography. Presentation only; never gates boot.
export const VERSION_PILL = 'Valley Linux 2026 AD v2.1';
// Matt Dec 20 2026: no signed-Valley tagline on the initial start screen.
export const LOGO = { name:'Valley Forever', mark:'pink/blue neon hexagon Valley portrait', tagline:null, firstSetupScreen:true, thenVersionPillEveryStage:true };
export const STAGES = [
  { id:'logo-choice', ms:0, valley:'casual-and-business', motion:'split-reveal', text:'VALLEY FOREVER', firstSetupOnly:true, userGate:true },
  { id:'first-light', ms:600,  valley:'silhouette-fade', motion:'red-eye-glow-bloom', text:'VALLEY', skippable:true },
  { id:'splash',      ms:1400, valley:'wave-in',         motion:'bob-2s-beat',        text:'Good to see you.', progress:'hairline-red' },
  { id:'terms',       ms:0,    valley:'calm-read',       motion:'still-breathing',    text:'Before we begin', userGate:true, declineInstant:true },
  { id:'guest',       ms:0,    valley:'present-card',    motion:'sway-gentle',        text:'You are in Guest mode', userGate:true, label:'PUBLIC - Guest' },
  { id:'unlocking',   ms:1200, valley:'celebrate',       motion:'dance-to-beat',      text:'Opening your private shard', pill:'Safe to pull' },
  { id:'desktop',     ms:800,  valley:'thumbs-up',       motion:'settle-to-background', text:'', seamlessBackground:true },
];
export const RULES = {
  noGrubMenu:true, noDebianMenu:true, oneBootEntry:true,
  sameBackgroundEveryStage:true, // splash -> terms -> guest -> desktop: one continuous scene, no flicker cuts
  crossfadeMs:450, easing:'cubic-bezier(.22,1,.36,1)',
  valleyWaistUp:true, valleyBehindContainer:true, businessLeglessHover:true,
  outfitChoiceFirstScreen:true, differentAnimationPerScreen:true,
  versionPillEveryStage:true, identityHashShown:true, // Valley-<Name>-<10-char>
  reducedMotion:'static-frame', tier0Floor:'static-png-1fps',
  fpsGovernor:{ pinkAsus4gb:10, golden8gb:30, pluggedHigh:60 },
  bootNeverWaitsForAnimation:true, // animation overlays real progress; ready = cut to desktop
  progressHonest:true, // hairline maps to real milestones, never fake percent
  flashCapPerSecond:3, contrastMin:4.5,
};
export function stage(id){ return STAGES.find(s=>s.id===id) ?? null; }
export function totalChoreographyMs(){ return STAGES.reduce((a,s)=>a+s.ms,0); }
export function frameFor({reducedMotion=false, ramGb=8}={}){
  if (reducedMotion) return { mode:'static', fps:0 };
  if (ramGb<=4) return { mode:'animated', fps:RULES.fpsGovernor.pinkAsus4gb };
  return { mode:'animated', fps:RULES.fpsGovernor.golden8gb };
}
