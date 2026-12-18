// Valley Forever local+cloud hybrid — mock core (no network, no keys).
// Invariants: desktop is primary writer; cloud only under lease;
// human-confirm writes never auto-replay; queue is idempotent.

export const CONFIRM_OPS = new Set(['mail:send','blog:publish','payment','delete','api-keys','post:publish']);

export function decideRoute({ desktop, cloud, op, now, lease }) {
  // desktop: {online, lastSeenMs, busy, governor} cloud:{enabled, balanceCents}
  const fresh = desktop.online && (now - desktop.lastSeenMs) <= 90_000;
  if (CONFIRM_OPS.has(op)) {
    // Confirm ops run only where user can approve live; never queued to cloud silently.
    return fresh ? {route:'desktop', reason:'confirm-op-desktop'} :
      {route:'hold', reason:'confirm-op-needs-live-approval'};
  }
  if (fresh) return {route:'desktop', reason: desktop.busy ? 'desktop-busy-governor-queues' : 'desktop-primary'};
  // Desktop stale/offline: cloud may answer read/chat only if lease free/expired + paid balance.
  const leaseFree = !lease || lease.expiresMs <= now || lease.holder === 'cloud';
  if (cloud.enabled && cloud.balanceCents > 0 && leaseFree)
    return {route:'cloud', reason:'desktop-offline-cloud-lease', leaseTtlMs: 15*60_000};
  if (cloud.enabled && cloud.balanceCents <= 0)
    return {route:'queue', reason:'desktop-offline-no-cloud-balance'};
  return {route:'queue', reason:'desktop-offline-cloud-disabled'};
}

export class OfflineQueue {
  constructor(){ this.items=[]; this.seen=new Set(); this.done=new Set(); }
  enqueue(msg){ // msg {idempotencyKey, op, payload, createdMs, expiresMs}
    if (this.seen.has(msg.idempotencyKey)) return {accepted:false, duplicate:true};
    if (CONFIRM_OPS.has(msg.op)) return {accepted:false, reason:'confirm-op-never-queued'};
    this.seen.add(msg.idempotencyKey); this.items.push(msg);
    this.items.sort((a,b)=>a.createdMs-b.createdMs);
    return {accepted:true};
  }
  drain(now, handler){
    const out=[];
    while(this.items.length){
      const m=this.items[0];
      if (m.expiresMs && m.expiresMs<=now){ this.items.shift(); out.push({key:m.idempotencyKey,status:'expired'}); continue; }
      const r=handler(m); // at-least-once: only remove after ack
      if(!r?.ack) break;
      this.items.shift(); this.done.add(m.idempotencyKey);
      out.push({key:m.idempotencyKey,status:'delivered'});
    }
    return out;
  }
  get size(){return this.items.length;}
}

export function mergeEvents(local, remote){
  // Append-only event log merge: dedupe by id, order by (lamport, deviceId, id).
  const byId=new Map();
  for(const e of [...local,...remote]) if(!byId.has(e.id)) byId.set(e.id,e);
  return [...byId.values()].sort((a,b)=>
    a.lamport-b.lamport || a.deviceId.localeCompare(b.deviceId) || a.id.localeCompare(b.id));
}

export function resolveSetting(candidates){
  // Settings (not memory): last-writer-wins by lamport, tie -> desktop wins (primary).
  return [...candidates].sort((a,b)=>
    b.lamport-a.lamport || (a.deviceId==='desktop'?-1:b.deviceId==='desktop'?1:0))[0];
}

export function powerCostMonthly({idleWatts, activeWatts, activeHoursPerDay, pricePerKwh}){
  const kwh=((idleWatts*(24-activeHoursPerDay)+activeWatts*activeHoursPerDay)*30.44)/1000;
  return {kwh:+kwh.toFixed(2), dollars:+(kwh*pricePerKwh).toFixed(2)};
}

export function cloudCostMonthly({activeHoursPerDay, vcpu=2, ratePerVcpuHour=0.03, volumeGb=10, volumePerGbMonth=0.07}){
  const compute=activeHoursPerDay*30.44*vcpu*ratePerVcpuHour;
  const volume=volumeGb*volumePerGbMonth;
  return {compute:+compute.toFixed(2), volume:+volume.toFixed(2), total:+(compute+volume).toFixed(2)};
}

export function pairToken({now, ttlMs=10*60_000}){ // shape only; real impl: CSPRNG + hash at rest
  return {expiresMs: now+ttlMs, singleUse:true, scope:'pair:phone', hashedAtRest:true};
}
export function sessionScope(mode){ // casual/business isolation + phone never holds GiveGigs key
  return {mode, group:`valley-${mode}`, phoneHoldsGiveGigsKey:false,
    scopes:['chat','memory:read','memory:append'], confirmRequired:[...CONFIRM_OPS]};
}
