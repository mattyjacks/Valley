import assert from 'node:assert';
import * as C from '../src/color.mjs';
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name);};

t('roundtrip hex->oklab->hex stable',()=>{
  for(const h of ['#E8112D','#040915','#19D3C5','#FFB81C','#FFFFFF','#000000'])
    assert.ok(C.deltaEOK(h,C.oklabToHex(C.hexToOklab(h)))<1,h);});
t('white L=1 black L=0',()=>{
  assert.ok(Math.abs(C.hexToOklab('#FFFFFF')[0]-1)<0.01);
  assert.ok(Math.abs(C.hexToOklab('#000000')[0])<0.01);});
t('contrast white/black = 21',()=>assert.ok(Math.abs(C.contrast('#FFFFFF','#000000')-21)<0.1));
t('gamut mapping lands in sRGB and keeps hue',()=>{
  const out=C.oklchToHex([0.7,0.35,25]);const [L,c,H]=C.hexToOklch(out);
  assert.ok(Math.abs(H-25)<6,`hue ${H}`);assert.ok(c<0.35);});
t('complement of Valley red is cyan-teal family',()=>{
  const [, ,h]=C.hexToOklch(C.harmony('#E8112D','complementary')[1]);
  assert.ok(h>150&&h<230,`complement hue ${h}`);});
t('split-complementary and triadic counts',()=>{
  assert.equal(C.harmony('#E8112D','split-complementary').length,3);
  assert.equal(C.harmony('#E8112D','triadic').length,3);
  assert.equal(C.harmony('#E8112D','analogous').length,3);});
t('area chroma caps decrease with area (Helmholtz-Kohlrausch)',()=>{
  assert.ok(C.maxChromaForArea(0.6)<C.maxChromaForArea(0.3));
  assert.ok(C.maxChromaForArea(0.3)<C.maxChromaForArea(0.1));
  assert.ok(C.maxChromaForArea(0.1)<C.maxChromaForArea(0.01));});
t('tonal ramp monotonic lightness, hue held (Abney guard)',()=>{
  const ramp=C.tonalRamp('#E8112D',9);const Ls=ramp.map(h=>C.hexToOklch(h)[0]);
  for(let i=1;i<Ls.length;i++)assert.ok(Ls[i]>Ls[i-1]);
  const hues=ramp.slice(2,7).map(h=>C.hexToOklch(h)[2]);
  assert.ok(Math.max(...hues)-Math.min(...hues)<25,`hues ${hues}`);});
t('night shift darkens and warms (rod preservation)',()=>{
  const out=C.nightShift('#3FA9F5',{hour:23});
  assert.ok(C.hexToOklch(out)[0]<C.hexToOklch('#3FA9F5')[0]);
  const [r,,b]=C.hexToRgb(out);assert.ok(r>=b*0.8);});
t('evening shift cuts blue (melanopsin)',()=>{
  const [, ,b0]=C.hexToRgb('#B9C6E4');const [, ,b1]=C.hexToRgb(C.nightShift('#B9C6E4',{hour:20}));
  assert.ok(b1<b0);});
t('daytime unchanged',()=>assert.equal(C.nightShift('#E8112D',{hour:12}),'#E8112D'));
t('CVD simulation changes red/green, keeps grays near',()=>{
  assert.ok(C.deltaEOK('#808080',C.simulateCVD('#808080','deuteranopia'))<3);
  assert.ok(C.deltaEOK('#E8112D',C.simulateCVD('#E8112D','protanopia'))>3);});
t('all three palettes validate (contrast + CVD + chromostereopsis)',()=>{
  for(const [name,p] of Object.entries(C.PALETTES)){
    const v=C.validatePalette(p);assert.ok(v.ok,`${name}: ${v.fails.join('; ')}`);}});
t('textOn picks readable extreme',()=>{
  assert.ok(C.contrast(C.textOn('#E8112D'),'#E8112D')>=3);
  assert.equal(C.textOn('#040915'),'#FFFFFF');});
t('deltaE identical = 0, red vs cyan large',()=>{
  assert.equal(C.deltaEOK('#E8112D','#E8112D'),0);
  assert.ok(C.deltaEOK('#E8112D','#19D3C5')>30);});
console.log(`\n${n}/${n} pass`);
