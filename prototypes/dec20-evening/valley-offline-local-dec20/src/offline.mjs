export const MODES={online:{cloud:true,quota:'metered'},offline:{cloud:false,quota:'free-local'},airplane:{cloud:false,quota:'free-local'}};
export function capabilities({online,ramGB,model}){
 return {voiceIn:true,voiceOut:true,chat:!!model,files:true,calendar:true,notes:true,searchLocal:true,web:online,email:online,givegigs:online,swarm:online,animated:true,fps:ramGB<=4?10:30,queueOutbound:!online};
}
export function route(req,online){ if(online)return'cloud-or-local'; return ['web','email','givegigs','swarm','payments'].includes(req)?'queue-until-online':'local'; }
export function syncPlan(queue){return queue.map(q=>({...q,status:'pending-approval-if-send'}));}
