import assert from 'node:assert';
import * as T from '../src/themes.mjs';
let n=0;const t=(name,fn)=>{fn();n++;console.log('ok',name);};

t('three default themes, all palettes validate',()=>{
  assert.deepEqual(Object.keys(T.DEFAULT_THEMES),['casual','business','night']);
  for(const v of T.validateDefaultThemes()) assert.ok(v.ok,`${v.id}: ${v.fails}`);});
t('outfit defaults: casual->casual, business->business',()=>{
  assert.equal(T.resolveTheme({outfit:'casual',hour:12}).id,'casual');
  assert.equal(T.resolveTheme({outfit:'business',hour:12}).id,'business');
  assert.equal(T.resolveTheme({}).id,'casual');});
t('deep night auto-switches to rod-preserving night',()=>{
  assert.equal(T.resolveTheme({outfit:'casual',hour:23}).id,'night');
  assert.equal(T.resolveTheme({outfit:'business',hour:3}).id,'night');
  assert.equal(T.resolveTheme({outfit:'casual',hour:21}).id,'casual');
  assert.equal(T.resolveTheme({outfit:'casual',hour:6}).id,'casual');});
t('user pin outranks clock and outfit',()=>{
  assert.equal(T.resolveTheme({outfit:'business',hour:23,pinned:'casual'}).id,'casual');
  assert.equal(T.resolveTheme({hour:12,pinned:'night'}).id,'night');
  assert.equal(T.resolveTheme({hour:12,pinned:'bogus'}).id,'casual');});
t('css vars carry every token, root defaults to casual',()=>{
  const css=T.themesCss();
  assert.ok(css.startsWith(':root{--valley-field:#040915'));
  for(const id of ['casual','business','night'])
    assert.ok(css.includes(`[data-valley-theme="${id}"]`),id);
  assert.equal(Object.keys(T.themeCssVars(T.DEFAULT_THEMES.business)).length,13);});
t('config names every surface, pin overrides night',()=>{
  assert.equal(T.DEFAULT_THEME_CONFIG.nightAuto.pinOverrides,true);
  for(const s of ['boot','installer','simple-mode','valley-forever','valleybook'])
    assert.ok(T.DEFAULT_THEME_CONFIG.surfaces.includes(s),s);});
console.log(`\n${n}/${n} pass`);
