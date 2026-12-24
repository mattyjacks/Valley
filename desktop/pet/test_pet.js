const assert=require('assert');
const {createPet,DEFAULTS}=require('./pet.js');
assert.strictEqual(DEFAULTS.enabled,true);
let settings={}; const handlers={}; let shortcut=null;
class FakeWin{constructor(o){this.o=o;this.webContents={send:(c,p)=>{this.last=[c,p]},id:1};this.pos=[o.x,o.y];this.visible=false}
 setAlwaysOnTop(){} setVisibleOnAllWorkspaces(){} setOpacity(o){this.opacity=o} setIgnoreMouseEvents(){}
 loadFile(f){this.file=f} once(e,f){f()} on(){} showInactive(){this.visible=true} show(){this.visible=true}
 focus(){} isDestroyed(){return false} isVisible(){return this.visible} getPosition(){return this.pos}
 setPosition(x,y){this.pos=[x,y]} setBounds(b){this.pos=[b.x,b.y];this.bounds=b} getBounds(){return{x:this.pos[0],y:this.pos[1],width:this.o.width,height:this.o.height}} close(){this.visible=false}}
const deps={app:{},BrowserWindow:FakeWin,Menu:{buildFromTemplate:t=>({popup(){},t})},
 ipcMain:{handle:(n,f)=>handlers[n]=f},
 screen:{getAllDisplays:()=>[{workArea:{x:0,y:0,width:1920,height:1040}}],
  getPrimaryDisplay:()=>({workArea:{x:0,y:0,width:1920,height:1040}}),
  getDisplayMatching:()=>({workArea:{x:0,y:0,width:1920,height:1040}}),on(){}},
 globalShortcut:{register:(k,f)=>shortcut=[k,f]},
 loadSettings:()=>settings,saveSettings:s=>settings=s,
 showWindow(){},shutOffEverything(){},iconPath:'icon.ico'};
const pet=createPet(deps); pet.show();
assert.strictEqual(pet.isVisible(),true);
assert.strictEqual(shortcut[0],'CommandOrControl+Shift+V');
const menu=pet.menuTemplate(); const labels=menu.map(m=>m.label);
for(const need of ['Talk to Valley','Open Valley Forever','Sit','Wander','Sleep','Hide desktop pet','Shut off Valley Forever','Size','Opacity','Activity'])
 assert.ok(labels.includes(need),need);
(async()=>{ await handlers['pet:drag-start']({},{screenX:1900,screenY:1000});
 await handlers['pet:drag-move']({},{screenX:5000,screenY:5000}); await handlers['pet:drag-end']({});
 assert.ok(settings.pet.x<=1920-260&&settings.pet.y<=1040-377,'clamped '+JSON.stringify(settings.pet));
 pet.hide(); assert.strictEqual(settings.pet.enabled,false);
 console.log('PET TESTS PASS'); process.exit(0); })();

