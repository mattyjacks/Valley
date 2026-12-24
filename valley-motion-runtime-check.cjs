const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict'), path=require('node:path');
const root=path.join(process.cwd(),'valley-game-motion');
let raf,now=0;
class Element{
 constructor(id){this.id=id;this.value=id==='gait'?'relaxed':'front';this.opts=[];this.dataset={};}
 getContext(){return {save(){},restore(){},translate(){},scale(){},drawImage(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},clearRect(){}}}
 add(o){this.opts.push(o)}
 addEventListener(){}
}
const els=new Map();
const doc={
 getElementById(id){if(!els.has(id))els.set(id,new Element(id)); return els.get(id);},
 querySelectorAll(){return []},addEventListener(){},hidden:false,
};
doc.getElementById('stage').width=960;doc.getElementById('stage').height=500;
const global={window:{},document:doc,HTMLSelectElement:Element,HTMLButtonElement:Element,
 performance:{now:()=>now},Option:class{constructor(t,p){this.text=t;this.value=p;}},
 Image:class{get naturalWidth(){return 512}get naturalHeight(){return 768}get complete(){return true}decode(){return fs.existsSync(path.join(root,this.src))?Promise.resolve():Promise.reject(Error(this.src))}},
 requestAnimationFrame:f=>{raf=f},matchMedia:()=>({matches:false})};
const context=vm.createContext(global);
for(const name of ['assets.js','studio.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context,{filename:name});
const d=global.window.valleyAssets;
for(const mode of ['relaxed','brisk','run','sneak'])for(const direction of ['front','right','left','back'])assert(d.moves[mode][direction].length>=4);
for(const name of ['punch','kick','jump','dodge','dive','vault','wall-hop','retch'])assert(d.actions[name].length>=4);
setImmediate(()=>{
 const m=global.window.ValleyMotion;
 const tick=count=>{for(let i=0;i<count;i++){now+=40;raf(now);}};
 tick(2);assert.equal(els.get('status').textContent,'Standing');
 m.request({kind:'sit'});tick(125);assert.equal(m.state.phase,'seated');assert.equal(m.state.x,677);
 m.request({kind:'move',x:425,y:420});tick(125);assert.equal(m.state.phase,'standing');assert(Math.abs(m.state.x-425)<3);
 m.request({kind:'dance',name:'dance-groove'});tick(25);assert.equal(m.state.phase,'dancing');
 m.request({kind:'action',name:'vault'});tick(32);assert(m.state.phase==='vault'||m.state.phase==='standing');tick(30);assert.equal(m.state.phase,'standing');assert(m.state.x>490);
 m.request({kind:'action',name:'retch'});tick(5);assert.equal(m.state.phase,'retch');tick(30);assert.equal(m.state.phase,'standing');
 m.request({kind:'pose',path:d.poses[1].path});tick(15);assert.equal(m.state.current,d.poses[1].path);
 console.log('PASS assets, four-direction movement, walk-to-seat, rise-to-walk, dance-to-vault, dry heave, standing pose switch');
});
