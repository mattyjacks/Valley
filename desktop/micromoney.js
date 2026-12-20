// Micro Money (mM): 1,000,000 mM = $1. Talk to Valley $5/hr.
// Balance cap $250 = 250,000,000 mM. Max pack $100 = 100,000,000 mM.
// Compute/API priced at 2x fully allocated cost (100% markup).
'use strict';
const MM_PER_DOLLAR = 1000000;
const TALK_MM_PER_HOUR = 5000000;
const TALK_MM_PER_SECOND = TALK_MM_PER_HOUR / 3600;
const BALANCE_CAP_MM = 250000000;
const MAX_PACK_MM = 100000000;
const PACKS = [2,5,10,25,50,100].map(d=>({dollars:d, mm:d*MM_PER_DOLLAR}));
function clampBalance(mm){ return Math.max(0, Math.min(BALANCE_CAP_MM, Math.floor(Number(mm)||0))); }
function formatMM(mm){ return Math.floor(mm).toLocaleString('en-US') + ' mM ($' + (mm/MM_PER_DOLLAR).toFixed(2) + ')'; }
// Per-second settle with fractional carry: 3600 ticks sum exactly to 5,000,000.
class TalkMeter {
  constructor(balanceMM, opts={}){ this.balance=clampBalance(balanceMM); this.carry=0; this.elapsed=0; this.spent=0; this.freeSeconds=opts.freeSeconds||0; }
  tick(seconds=1){
    let due=0;
    for(let i=0;i<seconds;i++){ this.elapsed++; if(this.elapsed>this.freeSeconds){ this.carry+=TALK_MM_PER_SECOND; const whole=Math.floor(this.carry); this.carry-=whole; due+=whole; } }
    const charged=Math.min(due,this.balance); this.balance-=charged; this.spent+=charged;
    return {charged, balance:this.balance, spent:this.spent, elapsed:this.elapsed, exhausted:this.balance<=0, low:this.balance>0 && this.balance<TALK_MM_PER_HOUR/12};
  }
}
module.exports={MM_PER_DOLLAR,TALK_MM_PER_HOUR,TALK_MM_PER_SECOND,BALANCE_CAP_MM,MAX_PACK_MM,PACKS,clampBalance,formatMM,TalkMeter};
