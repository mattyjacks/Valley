// Valley advanced color theory engine, 2026 AD.
// Perceptual color science, not RGB vibes: OKLab/OKLCh (Ottosson), CIE Lab/LCh,
// WCAG luminance contrast, gamut mapping by chroma reduction, color-vision-
// deficiency simulation, and eye-physics rules encoded as constraints.

export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
export const hexToRgb=h=>{h=h.replace('#','');return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255);};
export const rgbToHex=rgb=> '#'+rgb.map(v=>Math.round(clamp(v,0,1)*255).toString(16).padStart(2,'0')).join('').toUpperCase();
export const srgbToLinear=c=>c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4);
export const linearToSrgb=c=>c<=0.0031308?12.92*c:1.055*Math.pow(Math.max(c,0),1/2.4)-0.055;

// --- OKLab (Bjorn Ottosson) ---
export function linearSrgbToOklab([r,g,b]){
  const l=0.4122214708*r+0.5363325363*g+0.0514459929*b;
  const m=0.2119034982*r+0.6806995451*g+0.1073969566*b;
  const s=0.0883024619*r+0.2817188376*g+0.6299787005*b;
  const l_=Math.cbrt(l),m_=Math.cbrt(m),s_=Math.cbrt(s);
  return [0.2104542553*l_+0.7936177850*m_-0.0040720468*s_,
          1.9779984951*l_-2.4285922050*m_+0.4505937099*s_,
          0.0259040371*l_+0.7827717662*m_-0.8086757660*s_];
}
export function oklabToLinearSrgb([L,a,b]){
  const l_=L+0.3963377774*a+0.2158037573*b;
  const m_=L-0.1055613458*a-0.0638541728*b;
  const s_=L-0.0894841775*a-1.2914855480*b;
  const l=l_**3,m=m_**3,s=s_**3;
  return [ 4.0767416621*l-3.3077115913*m+0.2309699292*s,
          -1.2684380046*l+2.6097574011*m-0.3413193965*s,
          -0.0041960863*l-0.7034186147*m+1.7076147010*s];
}
export const hexToOklab=h=>linearSrgbToOklab(hexToRgb(h).map(srgbToLinear));
export const oklabToHex=lab=>rgbToHex(oklabToLinearSrgb(lab).map(linearToSrgb));
export function oklabToOklch([L,a,b]){return [L,Math.hypot(a,b),(Math.atan2(b,a)*180/Math.PI+360)%360];}
export function oklchToOklab([L,C,H]){const r=H*Math.PI/180;return [L,C*Math.cos(r),C*Math.sin(r)];}
export const hexToOklch=h=>oklabToOklch(hexToOklab(h));

// Gamut map: reduce chroma at constant L,H until inside sRGB (perceptual,
// preserves lightness and hue; never naive RGB clipping which shifts hue).
export function inGamut(lch){return oklabToLinearSrgb(oklchToOklab(lch)).every(v=>v>=-1e-4&&v<=1.0001);}
export function gamutMap([L,C,H]){
  if(inGamut([L,C,H]))return [L,C,H];
  let lo=0,hi=C;
  for(let i=0;i<32;i++){const mid=(lo+hi)/2;inGamut([L,mid,H])?lo=mid:hi=mid;}
  return [L,lo,H];
}
export const oklchToHex=lch=>oklabToHex(oklchToOklab(gamutMap(lch)));

// Perceptual difference (DeltaE OK, scaled x100 like CIEDE2000 magnitudes)
export function deltaEOK(hexA,hexB){const a=hexToOklab(hexA),b=hexToOklab(hexB);
  return 100*Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);}

// WCAG relative luminance + contrast
export function luminance(hex){const [r,g,b]=hexToRgb(hex).map(srgbToLinear);
  return 0.2126*r+0.7152*g+0.0722*b;}
export function contrast(a,b){const [x,y]=[luminance(a),luminance(b)].sort((p,q)=>q-p);
  return (x+0.05)/(y+0.05);}

// --- Eye physics rules, encoded ---
// Helmholtz-Kohlrausch: saturated colors look brighter than achromatic at the
// same luminance. Cap chroma by area: big fields calm, tiny accents vivid.
export function maxChromaForArea(areaFraction){
  if(areaFraction>=0.5)return 0.06;   // background field
  if(areaFraction>=0.2)return 0.10;   // large card / panel
  if(areaFraction>=0.05)return 0.16;  // button / pill
  return 0.24;                        // icon / eye glow / accent dot
}
// Chromostereopsis: saturated red next to saturated blue at equal lightness
// appears at different depths and vibrates. Require lightness separation.
export function chromostereopsisSafe(hexA,hexB){
  const [la,ca,ha]=hexToOklch(hexA),[lb,cb,hb]=hexToOklch(hexB);
  const redBlue=(h)=> (h<40||h>330)||(h>230&&h<300);
  if(ca>0.15&&cb>0.15&&redBlue(ha)&&redBlue(hb)&&Math.abs(ha-hb)>120)
    return Math.abs(la-lb)>=0.18;
  return true;
}
// Simultaneous contrast: a color looks shifted away from its surround.
// Text on saturated fields gets pushed toward white/black extremes instead
// of mid tones, which the surround would distort.
export function textOn(bgHex){
  const [,c]=hexToOklch(bgHex);
  if(c>0.12)return contrast('#FFFFFF',bgHex)>=contrast('#0A0A12',bgHex)?'#FFFFFF':'#0A0A12';
  return contrast('#FFFFFF',bgHex)>=4.5?'#FFFFFF':'#0A0A12';
}
// Rods peak ~507nm and are nearly blind to deep red (>620nm): a red night
// palette preserves dark adaptation. Blue-rich light suppresses melatonin
// via melanopsin (~480nm): evening mode cuts short wavelengths.
export function nightShift(hex,{hour=23}={}){
  const [L,C,H]=hexToOklch(hex);
  if(hour>=22||hour<6){ // deep night: pull toward red, drop lightness+chroma
    const targetH=25; let d=((targetH-H+540)%360)-180;
    return oklchToHex([L*0.72,C*0.55,(H+d*0.55+360)%360]);
  }
  if(hour>=19){ // evening: warm shift, reduce blue channel energy
    const [r,g,b]=hexToRgb(hex);return rgbToHex([r,g*0.92,b*0.72]);
  }
  return hex;
}
// Color vision deficiency simulation (Machado-style matrices, severity 1.0)
const CVD={
  protanopia:[[0.567,0.433,0],[0.558,0.442,0],[0,0.242,0.758]],
  deuteranopia:[[0.625,0.375,0],[0.7,0.3,0],[0,0.3,0.7]],
  tritanopia:[[0.95,0.05,0],[0,0.433,0.567],[0,0.475,0.525]],
};
export function simulateCVD(hex,type){
  const m=CVD[type];if(!m)throw new Error('unknown CVD '+type);
  const rgb=hexToRgb(hex);
  return rgbToHex(m.map(row=>row[0]*rgb[0]+row[1]*rgb[1]+row[2]*rgb[2]));
}
// Status colors must survive CVD by lightness separation, never hue alone.
export function cvdDistinguishable(hexA,hexB,minDelta=8){
  return Object.keys(CVD).every(t=>deltaEOK(simulateCVD(hexA,t),simulateCVD(hexB,t))>=minDelta)
      && deltaEOK(hexA,hexB)>=minDelta;
}

// --- Harmony construction in OKLCh (perceptually even hue wheel) ---
export function harmony(baseHex,scheme='complementary'){
  const [L,C,H]=hexToOklch(baseHex);
  const offsets={complementary:[0,180],'split-complementary':[0,150,210],
    analogous:[-30,0,30],triadic:[0,120,240],tetradic:[0,90,180,270]}[scheme];
  if(!offsets)throw new Error('unknown scheme '+scheme);
  return offsets.map(o=>oklchToHex([L,C,(H+o+360)%360]));
}
// Tonal ramp at constant hue, chroma tapered at extremes (like real pigment:
// near-white and near-black cannot hold saturation; Abney effect guarded by
// holding OKLCh hue, not RGB ratios).
export function tonalRamp(baseHex,steps=9){
  const [,C,H]=hexToOklch(baseHex);const out=[];
  for(let i=0;i<steps;i++){const L=0.08+0.88*i/(steps-1);
    const taper=Math.sin(Math.PI*clamp((L-0.02)/0.96,0,1));
    out.push(oklchToHex([L,C*(0.25+0.75*taper),H]));}
  return out;
}

// --- Valley palettes, derived from anchors, every pair validated in tests ---
// Anchors: Valley red (eye glow / brand), midnight blue field. Red's OKLCh
// complement lands cyan-teal: the physics complement of ~640nm red light is
// cyan-green, which is why red-on-midnight-blue vibrates unless lightness
// separates them (see chromostereopsisSafe) - accents sit lighter or darker.
export const PALETTES={
  casual:{ // friendly, full color, dance energy
    field:'#040915', panel:'#0C1936', ink:'#FFFFFF', muted:'#B9C6E4',
    brand:'#E8112D', brandSoft:'#FF5A6E', complement:'#19D3C5',
    splitGold:'#FFB81C', splitViolet:'#8B7CFF', success:'#2FBF71',
    warning:'#FFB81C', danger:'#FF3B30', info:'#3FA9F5',
  },
  business:{ // professional: desaturated, gold split-complement leads,
             // red demoted to small accent (area-chroma rule)
    field:'#F7F5F0', panel:'#FFFFFF', ink:'#14161C', muted:'#4A4F5C',
    brand:'#B30D24', brandSoft:'#D64557', complement:'#0E7C74',
    splitGold:'#9A6B00', splitViolet:'#5B54A6', success:'#177245',
    warning:'#8A5A00', danger:'#B3261E', info:'#0B5FA5',
  },
  night:{ // rod-preserving: deep reds, minimal blue, low lightness
    field:'#0D0205', panel:'#1A050A', ink:'#FFD9DC', muted:'#C98A90',
    brand:'#E8112D', brandSoft:'#FF5A6E', complement:'#C96A78',
    splitGold:'#C97E3A', splitViolet:'#4A2438', success:'#5E7A3A',
    warning:'#A86A1C', danger:'#FF3B30', info:'#B87A8C',
  },
};
// Every text/background pair the UI is allowed to use.
export function validatePalette(p){
  const pairs=[['ink','field'],['ink','panel'],['muted','field'],['muted','panel']];
  const fails=[];
  for(const [fg,bg] of pairs){const c=contrast(p[fg],p[bg]);
    if(c<4.5)fails.push(`${fg} on ${bg} contrast ${c.toFixed(2)} < 4.5`);}
  for(const k of ['brand','complement','splitGold','success','warning','danger','info']){
    const c=contrast(p[k],p.field);
    if(c<3)fails.push(`${k} on field contrast ${c.toFixed(2)} < 3 (large/graphic)`);}
  if(!cvdDistinguishable(p.success,p.danger,6))fails.push('success/danger not CVD-distinguishable');
  if(!chromostereopsisSafe(p.brand,p.field)&&p.field==='#040915')
    fails.push('brand/field chromostereopsis risk');
  return {ok:fails.length===0,fails};
}
export const RULES={
  areaChroma:'Helmholtz-Kohlrausch: chroma cap falls as area grows (0.24 accent -> 0.06 field)',
  complement:'Valley red complement is cyan-teal; separate by lightness to avoid vibration',
  simultaneousContrast:'mid-tone text on saturated fields is distorted by surround; use extremes',
  night:'rods blind to deep red; night palette preserves dark adaptation, cuts melanopsin blue',
  cvd:'status never hue-alone; lightness separation + icon + label, simulated protan/deutan/tritan',
  gamut:'OKLCh chroma-reduction gamut mapping to sRGB (pink ASUS class panels); no RGB clipping',
  banding:'gradients get 1-2% dither noise; 8-bit panels band in dark blue first',
  flash:'luminance flash <=3/s, no saturated red flash (photosensitivity)',
  adaptation:'design at D65; warm-room von Kries shift tolerated by keeping neutrals near-achromatic',
  bezoldAbney:'hue held in OKLCh across lightness (Abney) and area (Bezold) so brand red stays one red',
};
