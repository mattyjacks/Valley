export const OUTFITS={
 casual:{id:'casual',label:'Casual Valley',tagline:'Warm, playful, at home',address:'friendly',defaultChatStyle:'friendly',poseSuffix:'',accent:'#ff3c55',motion:{bobPx:16,beatMs:2000,swayDeg:1.2,poseMs:1400,energy:'dance'}},
 business:{id:'business',label:'Business Valley',tagline:'Polished, professional, legless floating',address:'sir-maam-ask',defaultChatStyle:'professional',poseSuffix:'-business',accent:'#d9b45b',motion:{bobPx:7,beatMs:3200,swayDeg:.45,poseMs:2400,energy:'hover'}}
};
// Different animation per installer screen, same choreography language in both outfits.
export const SCREENS=[
 {id:'choose',title:'Choose your Valley',animation:'split-reveal',poses:['waving-hello','presenting']},
 {id:'welcome',title:'Welcome to Valley',animation:'wave-in',poses:['waving-hello','listening']},
 {id:'terms',title:'Terms of Service',animation:'calm-read',poses:['listening','thinking']},
 {id:'name',title:'Name your ValleyBook',animation:'present-card',poses:['presenting','pointing-viewer']},
 {id:'master',title:'Create Master password',animation:'guardian-still',poses:['listening','thumbs-up']},
 {id:'installing',title:'Installing Valley',animation:'dance-progress',poses:['clapping','celebrating','pointing-viewer']},
 {id:'ready',title:'Valley is ready',animation:'celebrate-open',poses:['celebrating','thumbs-up','waving-hello']}
];
export function chooseOutfit(id){const o=OUTFITS[id];if(!o)throw new Error('unknown outfit');return {...o,chosenAt:'start',changeableAnytime:true,presentationOnly:true}}
export function poseFile(outfit,pose){const o=OUTFITS[outfit];if(!o)throw new Error('unknown outfit');const n={'pointing-viewer':'01','thumbs-up':'02','waving-hello':'03','thinking':'04','presenting':'05','clapping':'06','listening':'07','celebrating':'08'}[pose];if(!n)throw new Error('unknown pose');return `new-${n}-${pose}${o.poseSuffix}.webp`}
export function screenPlan(outfit){chooseOutfit(outfit);return SCREENS.map(s=>({...s,outfit,poseFiles:s.poses.map(p=>poseFile(outfit,p)),motion:OUTFITS[outfit].motion}))}
export function switchOutfit(current,next,screenId){chooseOutfit(current);chooseOutfit(next);const s=SCREENS.find(x=>x.id===screenId);if(!s)throw new Error('unknown screen');return{from:current,to:next,screen:screenId,animation:'morph-crossfade',durationMs:800,posePreserved:true,statePreserved:true}}
export function persistChoice(outfit,scope='master'){chooseOutfit(outfit);if(!['master','subadmin','user','public'].includes(scope))throw new Error('unknown scope');return{scope,outfit,persist:scope!=='public',publicWipesOnLogout:scope==='public',appliesTo:['installer','login','desktop-background','valley-forever','voice-chat']}}
