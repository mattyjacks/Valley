import assert from 'node:assert';
import fs from 'node:fs';
import { STEP, TRANSPORTS, IP_RULES, TRANSFER, nextAction } from '../src/connect.mjs';

let n = 0; const t = (c, m) => { assert(c, m); n++; };

t(STEP.optional && STEP.after === 'master-password' && STEP.before === 'installing', 'step order');
t(STEP.confirmTimerSeconds === 2, '2s confirm');
t(TRANSPORTS[0].id === 'ethernet' && TRANSPORTS[0].auto, 'ethernet first auto');
t(TRANSPORTS.some(x => x.id === 'wifi') && TRANSPORTS.some(x => x.id === 'offline'), 'wifi+offline');
t(/WPA3/.test(TRANSPORTS[1].detail) && /rtw8821c/.test(TRANSPORTS[1].detail), 'wpa3+firmware');
t(/DHCPv4/.test(IP_RULES.addressing) && /IPv6/.test(IP_RULES.addressing), 'ipv4+ipv6');
t(/session-only/.test(IP_RULES.publicGuest), 'public session only');
t(/never logged/.test(IP_RULES.passwordStorage), 'password storage');
t(/mDNS/.test(TRANSFER.discovery) && /direct Ethernet/.test(TRANSFER.discovery), 'transfer discovery');
t(/ML-KEM-768/.test(TRANSFER.encryption), 'transfer PQ');
t(/Never/.test(TRANSFER.scope) && /recovery code/.test(TRANSFER.scope), 'transfer scope');
t(nextAction({ skipped: true }).online === false, 'skip offline');
t(nextAction({ ethernet: true }).via === 'ethernet', 'ethernet wins');
t(nextAction({ wifiAdapter: false }).why === 'no-adapter-offline', 'no adapter');
t(nextAction({ wifiAdapter: true }).go === 'stay', 'pick network');
t(nextAction({ wifiAdapter: true, chosen: { locked: true }, passwordOk: false }).why === 'password', 'password');
t(nextAction({ wifiAdapter: true, chosen: { locked: true }, passwordOk: true }).via === 'wifi', 'wifi ok');
for (const s of ['connect-wifi-casual.png', 'connect-wifi-business.png']) {
  const b = fs.readFileSync(new URL('../screens/' + s, import.meta.url));
  t(b.readUInt32BE(16) === 1366 && b.readUInt32BE(20) === 768, s + ' 1366x768');
}
console.log(n + '/' + n + ' pass');
