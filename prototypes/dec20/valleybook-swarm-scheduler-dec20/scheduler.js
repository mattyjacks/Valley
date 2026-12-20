// Chromebook/ValleyBook swarm offload scheduler (local batch, no deploy)
// Routes batch compute: Samsung build farm (trusted) <-> opt-in ValleyBook
// swarm (untrusted, quorum-verified) -> cloud ONLY as Matt-approved proposal.
// Interactive Valley work never offloads (latency); batch Valley jobs do.
import { eligibility, validateJob, verifyResults, settle, estimateEarnMm } from "../valleybook-swarm-dec20/swarm.js";

export const LANES = ["samsung", "swarm", "cloud-proposal", "queue-wait"];
// Valley jobs: batch = offloadable, interactive = stays local/cloud realtime
export const VALLEY_BATCH_JOBS = { "embeddings":1,"stt-batch":1,"tts-batch":1,"image-batch":1,"render-frames":1,"transcode":1,"horde-verify":1,"web-build":1,"test-run":1 };
export const NEVER_OFFLOAD = ["valley-voice-realtime","valley-chat","quicktalk"]; // quicktalk also on Matt hold

export function classify(job){
  if (NEVER_OFFLOAD.includes(job.type)) return {offload:false, reason:"interactive_or_held_never_offload"};
  if (!VALLEY_BATCH_JOBS[job.type]) return {offload:false, reason:"type_not_offloadable"};
  const v=validateJob(job); if(!v.ok) return {offload:false, reason:v.reason};
  return {offload:true, lane: job.trustedOnly ? "samsung" : "swarm-first"};
}

// Split big batch jobs into swarm-sized chunks (<=60 est CPU-min each)
export function chunkJob(job, maxCpuMin=60){
  if (job.estCpuMinutes<=maxCpuMin) return [{...job, chunk:0, chunks:1}];
  const n=Math.ceil(job.estCpuMinutes/maxCpuMin), out=[];
  for(let i=0;i<n;i++) out.push({...job, jobId:`${job.jobId}#${i}`, parentJobId:job.jobId,
    chunk:i, chunks:n, estCpuMinutes:Math.ceil(job.estCpuMinutes/n),
    // frame/batch ranges when present
    range: job.totalUnits ? [Math.floor(job.totalUnits*i/n), Math.floor(job.totalUnits*(i+1)/n)] : undefined});
  return out;
}

export class Scheduler {
  constructor({samsungCapacity=3, shadowMode=true}={}){
    this.queue=[]; this.leases=new Map(); this.done=new Map(); this.dead=[];
    this.samsungRunning=0; this.samsungCapacity=samsungCapacity;
    this.shadowMode=shadowMode; // credits simulated until Matt lifts
    this.killSwitch={global:false, types:new Set()};
    this.seenKeys=new Set(); this.servedByAccount=new Map();
  }
  submit(job){
    if (job.idempotencyKey){ if(this.seenKeys.has(job.idempotencyKey)) return {ok:true,duplicate:true};
      this.seenKeys.add(job.idempotencyKey); }
    const c=classify(job); if(!c.offload) return {ok:false, reason:c.reason, lane:"local"};
    for(const chunk of chunkJob(job)) this.queue.push({job:chunk, attempts:0, enqueuedAt:Date.now(),
      priority: job.priority??5, accountId: job.accountId??"house"});
    this.sortQueue(); return {ok:true, queued:chunkJob(job).length};
  }
  sortQueue(){ // priority, then fairness: least-served account first, then FIFO
    this.queue.sort((a,b)=> b.priority-a.priority
      || (this.servedByAccount.get(a.accountId)??0)-(this.servedByAccount.get(b.accountId)??0)
      || a.enqueuedAt-b.enqueuedAt);
  }
  scoreDevice(device, job, env){
    const e=eligibility(device, job, env); if(!e.ok) return {ok:false, reasons:e.reasons};
    let s=device.reputation*100 - (env.loadPct??0)*0.3 - (env.tempC??40)*0.1;
    if(device.tier==="deluxe") s+=5; if(device.tier==="cheap" && (job.ramMb??0)>512) s-=20;
    return {ok:true, score:+s.toFixed(2)};
  }
  // Place next job: swarm replicas for quorum (2 distinct devices/accounts)
  // or 1 trusted; Samsung when swarm empty/trustedOnly; else wait/cloud proposal.
  place(devices, envByDevice={}, {now=Date.now(), leaseMs=90000}={}){
    if(this.killSwitch.global) return {lane:"queue-wait", reason:"global_kill_switch"};
    const item=this.queue.find(q=>!this.killSwitch.types.has(q.job.type));
    if(!item) return {lane:"queue-wait", reason:"queue_empty_or_type_killed"};
    const {job}=item;
    if(!job.trustedOnly){
      const cands=devices.map(d=>({d, ...this.scoreDevice(d,job,envByDevice[d.deviceId]??{})}))
        .filter(x=>x.ok).sort((a,b)=>b.score-a.score);
      const picked=[]; const accts=new Set();
      for(const c of cands){ if(picked.length>=2) break;
        if(picked.length===1 && accts.has(c.d.accountId)) continue; // distinct-account quorum
        picked.push(c); accts.add(c.d.accountId); }
      const trustedSolo = picked.length===1 && picked[0].d.reputation>=0.95;
      if(picked.length>=2 || trustedSolo){
        this.queue.splice(this.queue.indexOf(item),1);
        const lease={jobId:job.jobId, job, devices:picked.map(p=>p.d.deviceId),
          expiresAt:now+leaseMs, checkpoint:null, attempts:item.attempts};
        this.leases.set(job.jobId, lease);
        return {lane:"swarm", lease, replicas:picked.length, quorum:picked.length>=2?"2_distinct":"trusted_spot_check"};
      }
    }
    if(this.samsungRunning<this.samsungCapacity){
      this.queue.splice(this.queue.indexOf(item),1); this.samsungRunning++;
      const lease={jobId:job.jobId, job, devices:["samsung"], expiresAt:now+leaseMs*4, attempts:item.attempts};
      this.leases.set(job.jobId, lease);
      return {lane:"samsung", lease, reason: job.trustedOnly?"trusted_only":"swarm_unavailable_fallback"};
    }
    // Never silent cloud spend: proposal only, Matt approval required
    return {lane:"cloud-proposal", reason:"swarm_and_samsung_full", requiresMattApproval:true,
      proposal:{jobId:job.jobId, type:job.type, estCpuMinutes:job.estCpuMinutes}};
  }
  heartbeat(jobId, checkpoint, now=Date.now()){
    const l=this.leases.get(jobId); if(!l) return {ok:false,reason:"no_lease"};
    l.expiresAt=now+90000; if(checkpoint) l.checkpoint=checkpoint; return {ok:true, expiresAt:l.expiresAt};
  }
  expireLeases(now=Date.now()){ // device vanished/unplugged/revoked -> requeue w/ checkpoint, backoff, dead-letter
    const requeued=[];
    for(const [id,l] of this.leases) if(l.expiresAt<now){
      this.leases.delete(id); if(l.devices.includes("samsung")) this.samsungRunning=Math.max(0,this.samsungRunning-1);
      const attempts=l.attempts+1;
      if(attempts>3){ this.dead.push({job:l.job, attempts, checkpoint:l.checkpoint}); }
      else { this.queue.push({job:l.job, attempts, enqueuedAt:now+attempts*attempts*1000,
        priority:l.job.priority??5, accountId:l.job.accountId??"house", resumeFrom:l.checkpoint}); requeued.push(id); }
    }
    this.sortQueue(); return {requeued, dead:this.dead.length};
  }
  complete(jobId, submissions, devicesById, {grossChargeMm}={}){
    const l=this.leases.get(jobId); if(!l) return {ok:false,reason:"no_lease"};
    if(l.devices.includes("samsung")){
      this.leases.delete(jobId); this.samsungRunning=Math.max(0,this.samsungRunning-1);
      this.done.set(jobId,{lane:"samsung", resultHash:submissions[0]?.resultHash});
      this.servedByAccount.set(l.job.accountId??"house",(this.servedByAccount.get(l.job.accountId??"house")??0)+1);
      return {ok:true, lane:"samsung", verified:true, creditedMm:0};
    }
    const v=verifyResults(submissions);
    if(!v.verified) return {ok:false, reason:"awaiting_quorum", leaseKept:true};
    this.leases.delete(jobId);
    let credited=0;
    for(const s of submissions.filter(s=>s.resultHash===v.resultHash)){
      const d=devicesById[s.deviceId]; if(!d) continue;
      if(this.shadowMode){ credited+=estimateEarnMm(l.job,d.caps); } // simulated, no ledger write
      else credited+=settle(d,{entryId:`${jobId}:${s.deviceId}`, job:l.job, grossChargeMm, verified:true}).creditedMm??0;
    }
    this.done.set(jobId,{lane:"swarm", resultHash:v.resultHash, method:v.method, shadow:this.shadowMode});
    this.servedByAccount.set(l.job.accountId??"house",(this.servedByAccount.get(l.job.accountId??"house")??0)+1);
    return {ok:true, lane:"swarm", verified:true, method:v.method, creditedMm:credited, shadow:this.shadowMode};
  }
  status(){ return {queued:this.queue.length, leased:this.leases.size, done:this.done.size,
    dead:this.dead.length, samsungRunning:this.samsungRunning, shadowMode:this.shadowMode}; }
}
