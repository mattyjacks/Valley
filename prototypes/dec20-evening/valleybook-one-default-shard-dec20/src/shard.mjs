// One default private shard, created at setup (2026 AD). Policy only.
// Setup creates exactly ONE private shard (Master's). Nobody is forced
// to invent subadmins/users on day one; people are added later.
export function defaultSetup({ diskGB = 128, machineName = 'Pink', hash = '7K3Q9AX4M2' } = {}) {
  const systemGB = diskGB <= 64 ? 16 : 24;
  const guestGB = 5;                       // ephemeral overlay cap, not a private shard
  const freePoolGB = Math.max(8, Math.round(diskGB * 0.15)); // room to add people later, no reformat
  const privateGB = diskGB - systemGB - guestGB - freePoolGB;
  return {
    machine: `Valley-${machineName}-${hash}`,
    privateShards: [{ id:'master', label:'Master - Private', name:`Valley-${machineName}-${hash}-Master`,
      sizeGB: privateGB, encrypted:'LUKS2', slots:['master-password','recovery-code'],
      vault:'locked area inside, Master password only', default:true }],
    guest: { label:'PUBLIC - Guest', sizeGB: guestGB, ephemeral:true, private:false,
             startupDefault:true, signInButton:true },
    systemGB, freePoolGB,
    peopleLater: 'Settings > People > Add person: carves a new private shard from free pool, own password + recovery, no reformat, Master approves',
    startup: 'Guest by default (Master can switch to login/last-user); private shard stays locked until Master/user signs in',
  };
}
export function addPersonLater(setup, { name, sizeGB }) {
  if (sizeGB > setup.freePoolGB)
    return { ok:false, reason:`only ${setup.freePoolGB}GB free pool: shrink guest cap or free space first, never squeeze the Master shard silently` };
  return { ok:true, shard:{ id:name.toLowerCase(), label:`${name} - Private`, sizeGB,
    encrypted:'LUKS2', slots:['own-password','master','recovery-code'] },
    freePoolGB: setup.freePoolGB - sizeGB };
}
export function validate(setup) {
  return setup.privateShards.length === 1
    && setup.privateShards[0].default === true
    && setup.guest.private === false
    && setup.privateShards[0].slots.includes('recovery-code');
}
