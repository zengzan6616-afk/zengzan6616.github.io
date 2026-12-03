const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const script=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
function classes(...initial){const values=new Set(initial);return {add:(...names)=>names.forEach(n=>values.add(n)),remove:(...names)=>names.forEach(n=>values.delete(n)),contains:name=>values.has(name)}}
function harness(){
 let now=0,sequence=0,reduced=false;const frames=new Map(),timers=new Map(),observers=[];
 function region(){return {rect:{top:1000,bottom:1800,left:0,right:1000},children:[],querySelectorAll(){return this.children},getBoundingClientRect(){return this.rect}}}
 const about=region(),projects=region(),contact=region();
 function element(owner,isTile=false){const value={classList:classes(isTile?'tile':'rv'),style:{},numbers:[],offsetWidth:100,closest:()=>owner,querySelectorAll(){return this.numbers}};owner.children.push(value);return value}
 const stats=element(about),tile=element(projects,true);
 const number={dataset:{n:'120',userValue:'2400'},textContent:'2400',isConnected:true,closest:()=>stats,hasAttribute:name=>name==='data-n'};stats.numbers.push(number);
 const context=vm.createContext({
  applyProjectVisibility(){},
  $:selector=>({'#about':about,'#sheetIn':projects,'#contact':contact}[selector]),$$:()=>[stats,tile],grid:{children:[tile]},
  document:{activeElement:null},innerHeight:800,innerWidth:1000,lang:'en',cl:(v,a,b)=>Math.max(a,Math.min(b,v)),
  performance:{now:()=>now},matchMedia:()=>({matches:reduced}),
  requestAnimationFrame:fn=>{frames.set(++sequence,fn);return sequence},cancelAnimationFrame:id=>frames.delete(id),
  setTimeout:fn=>{timers.set(++sequence,fn);return sequence},clearTimeout:id=>timers.delete(id),
  IntersectionObserver:class {constructor(callback,options){this.callback=callback;this.options=options;observers.push(this)}observe(){}},
 });
 const reveal=script.slice(script.indexOf('const counterRuns='),script.indexOf('/* ---- brands ---- */'));
 const draftText=script.slice(script.indexOf('function readDraftText('),script.indexOf('function readDraftCard('));
 vm.runInContext(`${reveal}\n${draftText}\nglobalThis.api={playReveal,resetRevealRegion,counterTarget,applyDraftText,readDraftText};`,context);
 return {about,projects,stats,tile,number,frames,api:context.api,
  visible(owner){owner.rect={top:100,bottom:1400,left:0,right:1000}},
  outside(owner){owner.rect={top:-1400,bottom:0,left:0,right:1000};observers[1].callback([{target:owner,isIntersecting:false}])},
  enter(element){observers[0].callback([{target:element,isIntersecting:true,intersectionRatio:.3}])},
  leaveElement(element){observers[0].callback([{target:element,isIntersecting:false,intersectionRatio:0}])},
  partial(owner){owner.rect={top:-1399,bottom:1,left:0,right:1000};observers[1].callback([{target:owner,isIntersecting:true,intersectionRatio:.001}])},
  advance(ms){now+=ms;const pending=[...frames.values()];frames.clear();pending.forEach(fn=>fn(now))},
  reduce(){reduced=true}
 };
}

test('restored targets animate from zero without overwriting saved values',()=>{
 const h=harness();h.outside(h.about);assert.equal(h.number.textContent,'0');
 h.visible(h.about);h.enter(h.stats);assert.equal(h.number.textContent,'0');h.advance(900);
 assert.ok(Number(h.number.textContent.replace(/,/g,''))>0);assert.ok(Number(h.number.textContent.replace(/,/g,''))<2400);
 assert.equal(h.api.readDraftText(h.number).counter,'2400');h.advance(900);assert.equal(h.number.textContent,'2400');
});

test('partially visible about section never resets or restarts counters',()=>{
 const h=harness();h.visible(h.about);h.enter(h.stats);h.advance(1800);
 h.leaveElement(h.stats);h.partial(h.about);h.enter(h.stats);
 assert.equal(h.number.textContent,'2400');assert.equal(h.frames.size,0);assert.equal(h.stats.classList.contains('in'),true);
});

test('fully invisible section cancels old frames and replays next entry',()=>{
 const h=harness();h.visible(h.about);h.enter(h.stats);h.advance(400);
 h.outside(h.about);assert.equal(h.number.textContent,'0');assert.equal(h.frames.size,0);assert.equal(h.stats.classList.contains('in'),false);
 h.visible(h.about);h.enter(h.stats);assert.equal(h.number.textContent,'0');h.advance(1800);assert.equal(h.number.textContent,'2400');
});

test('project fade resets only after the whole project region leaves',()=>{
 const h=harness();h.visible(h.projects);h.enter(h.tile);h.leaveElement(h.tile);h.partial(h.projects);
 assert.equal(h.tile.classList.contains('in'),true);
 h.outside(h.projects);assert.equal(h.tile.classList.contains('in'),false);assert.equal(h.tile.classList.contains('reveal-reset'),true);
 h.visible(h.projects);h.enter(h.tile);assert.equal(h.tile.classList.contains('in'),true);assert.equal(h.tile.classList.contains('reveal-reset'),false);
});

test('edited/restored number remains the target after a reset',()=>{
 const h=harness();h.api.applyDraftText(h.number,{counter:'156'});assert.equal(h.number.dataset.userValue,'156');assert.equal(h.number.textContent,'0');
 h.visible(h.about);h.enter(h.stats);h.advance(1800);assert.equal(h.number.textContent,'156');
 h.outside(h.about);assert.equal(h.api.readDraftText(h.number).counter,'156');
});

test('reduced motion displays the target immediately',()=>{
 const h=harness();h.reduce();h.visible(h.about);h.enter(h.stats);assert.equal(h.number.textContent,'2400');assert.equal(h.frames.size,0);
});
