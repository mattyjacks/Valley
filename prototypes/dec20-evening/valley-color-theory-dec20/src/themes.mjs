// Valley default themes, 2026 AD. Matt Dec 20 2026: make the advanced
// color-theory palettes the default themes.
// Casual outfit -> casual theme, business outfit -> business theme,
// deep night -> rod-preserving night theme (unless the user pinned one).
import {PALETTES, validatePalette} from './color.mjs';

export const DEFAULT_THEMES = Object.freeze({
  casual: Object.freeze({id:'casual', outfit:'casual', palette:PALETTES.casual,
    label:'Casual Valley', mood:'friendly, full color, dance energy'}),
  business: Object.freeze({id:'business', outfit:'business', palette:PALETTES.business,
    label:'Business Valley', mood:'professional, desaturated, gold leads'}),
  night: Object.freeze({id:'night', outfit:null, palette:PALETTES.night,
    label:'Night Valley', mood:'rod-preserving deep red, dark adaptation kept'}),
});
export const DEFAULT_OUTFIT = 'casual';
export const NIGHT_START_HOUR = 22;
export const NIGHT_END_HOUR = 6;

// Resolution order: explicit user pin > deep-night auto > outfit default.
// A pin always wins, including at night: the user outranks the clock.
export function resolveTheme({outfit=DEFAULT_OUTFIT, hour=null, pinned=null}={}){
  if(pinned && DEFAULT_THEMES[pinned]) return DEFAULT_THEMES[pinned];
  if(hour!==null && (hour>=NIGHT_START_HOUR || hour<NIGHT_END_HOUR))
    return DEFAULT_THEMES.night;
  return DEFAULT_THEMES[outfit] ?? DEFAULT_THEMES[DEFAULT_OUTFIT];
}

// CSS custom properties every Valley surface consumes: boot, installer,
// outfit chooser, animated backgrounds, desktop, Simple Mode, Forever.
export function themeCssVars(theme){
  const p=theme.palette;
  return {
    '--valley-field':p.field, '--valley-panel':p.panel,
    '--valley-ink':p.ink, '--valley-muted':p.muted,
    '--valley-brand':p.brand, '--valley-brand-soft':p.brandSoft,
    '--valley-complement':p.complement, '--valley-gold':p.splitGold,
    '--valley-violet':p.splitViolet, '--valley-success':p.success,
    '--valley-warning':p.warning, '--valley-danger':p.danger,
    '--valley-info':p.info,
  };
}
export function themesCss(){
  const blocks=[`:root{${Object.entries(themeCssVars(DEFAULT_THEMES.casual))
    .map(([k,v])=>`${k}:${v}`).join(';')}}`];
  for(const t of Object.values(DEFAULT_THEMES))
    blocks.push(`[data-valley-theme="${t.id}"]{${Object.entries(themeCssVars(t))
      .map(([k,v])=>`${k}:${v}`).join(';')}}`);
  return blocks.join('\n')+'\n';
}
// Boot/installer surfaces read this shape; defaults are data, not code paths.
export const DEFAULT_THEME_CONFIG = Object.freeze({
  version:'valley-themes-2026.1', defaultOutfit:DEFAULT_OUTFIT,
  outfitThemes:{casual:'casual', business:'business'},
  nightAuto:{theme:'night', startHour:NIGHT_START_HOUR, endHour:NIGHT_END_HOUR,
    pinOverrides:true},
  surfaces:['boot','installer','outfit-chooser','animated-backgrounds',
    'desktop-background','simple-mode','valley-forever','valleybook'],
});
export function validateDefaultThemes(){
  return Object.values(DEFAULT_THEMES).map(t=>({id:t.id,...validatePalette(t.palette)}));
}
