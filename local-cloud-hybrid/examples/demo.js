import {decideRoute,powerCostMonthly,cloudCostMonthly} from '../src/hybrid.js';
const now=Date.now();
console.log('desktop fresh:',decideRoute({desktop:{online:true,lastSeenMs:now},cloud:{enabled:true,balanceCents:500},op:'chat',now}));
console.log('desktop off, cloud paid:',decideRoute({desktop:{online:false,lastSeenMs:0},cloud:{enabled:true,balanceCents:500},op:'chat',now}));
console.log('desktop off, send mail:',decideRoute({desktop:{online:false,lastSeenMs:0},cloud:{enabled:true,balanceCents:500},op:'mail:send',now}));
console.log('home power $/mo:',powerCostMonthly({idleWatts:25,activeWatts:65,activeHoursPerDay:4,pricePerKwh:0.30}));
console.log('cloud asleep/2h/24h $/mo:',[0,2,24].map(h=>cloudCostMonthly({activeHoursPerDay:h}).total));
