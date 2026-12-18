// Valley Forever — RunPod scale-to-zero orchestrator (MOCK, no network/spend)
// Production swaps MockRunPod for REST v2: POST /v2/pods, POST /v2/pods/{id}/action
export class MockRunPod {
  constructor({coldStartMs=45000, failCreate=false}={}){this.pods=new Map();this.coldStartMs=coldStartMs;this.failCreate=failCreate;this.seq=0;this.calls=[]}
  async createPod(spec){this.calls.push(['create',spec.userId]);
    if(this.failCreate) throw Object.assign(new Error('capacity'),{code:'CAPACITY'});
    const id=`pod-${++this.seq}`;const pod={id,status:'PROVISIONING',spec,readyAt:Date.now()+this.coldStartMs};
    this.pods.set(id,pod);return pod}
  async getPod(id){const p=this.pods.get(id);if(!p)return null;
    if(p.status==='PROVISIONING'&&Date.now()>=p.readyAt)p.status='RUNNING';return p}
  async action(id,action){this.calls.push([action,id]);const p=this.pods.get(id);if(!p)return null;
    if(action==='terminate'){this.pods.delete(id);return{status:'TERMINATED'}}
    if(action==='stop')p.status='EXITED';
    if(action==='start'){p.status='PROVISIONING';p.readyAt=Date.now()+this.coldStartMs}
    return p}
}
export class Orchestrator {
  constructor({runpod,idleMs=10*60e3,maxSessionMs=8*3600e3,now=()=>Date.now()}={}){
    this.runpod=runpod;this.idleMs=idleMs;this.maxSessionMs=maxSessionMs;this.now=now;
    this.sessions=new Map();this.locks=new Map()}
  // Start on login (prewarm) or first message — same idempotent path.
  async ensureSession(userId,{trigger='login'}={}){
    if(this.locks.has(userId))return this.locks.get(userId); // dedupe login+message race
    const work=(async()=>{
      let s=this.sessions.get(userId);
      if(s){const pod=await this.runpod.getPod(s.podId);
        if(pod&&(pod.status==='RUNNING'||pod.status==='PROVISIONING')){s.lastSeen=this.now();return s}
        this.sessions.delete(userId)}
      const pod=await this.runpod.createPod({userId,compute:'CPU',vcpu:2,
        image:'valley-forever:nanoclaw-session', // Pod IS the NanoClaw session container
        mounts:{networkVolumeId:`vol-${userId}`,mountPath:'/workspace'},
        ports:['8080/http'],stopAt:new Date(this.now()+this.maxSessionMs).toISOString(),
        env:{BOOTSTRAP_TOKEN:'one-time-exchange-never-user-key'}});
      s={userId,podId:pod.id,state:'warming',createdAt:this.now(),lastSeen:this.now(),trigger};
      this.sessions.set(userId,s);return s})().finally(()=>this.locks.delete(userId));
    this.locks.set(userId,work);return work}
  async status(userId){const s=this.sessions.get(userId);if(!s)return{state:'asleep'};
    const pod=await this.runpod.getPod(s.podId);if(!pod)return{state:'asleep'};
    s.state=pod.status==='RUNNING'?'awake':'warming';
    return{state:s.state,podId:s.podId,proxyUrl:`https://${s.podId}-8080.proxy.runpod.net`}}
  heartbeat(userId){const s=this.sessions.get(userId);if(s)s.lastSeen=this.now();return!!s}
  // Idle sweep: terminate (not stop) — network volume survives, host pin/capacity freed.
  async sweep(){const stopped=[];
    for(const[userId,s]of[...this.sessions]){
      const idle=this.now()-s.lastSeen>this.idleMs;
      const overMax=this.now()-s.createdAt>this.maxSessionMs;
      if(idle||overMax){await this.runpod.action(s.podId,'terminate');
        this.sessions.delete(userId);stopped.push({userId,reason:overMax?'max-session':'idle'})}}
    return stopped}
}
export function monthlyCost({vcpu=2,hoursPerDay=2,volumeGb=10,ratePerVcpuHr=0.03,volumeRate=0.07}={}){
  const compute=vcpu*ratePerVcpuHr*hoursPerDay*30.44;
  const storage=volumeGb*volumeRate;
  return{compute:+compute.toFixed(2),storage:+storage.toFixed(2),total:+(compute+storage).toFixed(2)}}
