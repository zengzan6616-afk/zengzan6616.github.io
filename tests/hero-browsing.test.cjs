const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];

function harness(){
 const stripEvents={},windowEvents={},classes=new Set(),timers=new Map();let timerId=0,touchHandlers;
 const wrapper={},heroItems={scrollLeft:80,addEventListener:(name,fn)=>stripEvents[name]=fn,setPointerCapture(){},hasPointerCapture:()=>false};
 const context=vm.createContext({
  heroItems,H:[{w:wrapper,card:{}}],edit:true,scrollY:300,
  PortfolioTouch:{attach(element,handlers){touchHandlers=handlers;return {cancel(){}}}},
  prepareCardGesture(){},continueTouchScroll(){},window:{scrollTo:({top})=>context.scrollY=top},
  document:{body:{classList:{add:name=>classes.add(name),remove:(...names)=>names.forEach(name=>classes.delete(name))}}},
  addEventListener:(name,fn)=>windowEvents[name]=fn,scene:{addEventListener(){}},
  setTimeout:fn=>{timers.set(++timerId,fn);return timerId},clearTimeout:id=>timers.delete(id),cancelAnimationFrame(){},performance:{now:()=>100},
  matchMedia:()=>({matches:true}),lay(){},ced(){},scheduleSave(){assert.fail('Browsing must not save a new card order')}
 });
 const cancel=script.slice(script.indexOf('function cancelHeroDrag('),script.indexOf('function startHeroGesture('));
 const handlers=script.slice(script.indexOf('function startHeroGesture('),script.indexOf("addEventListener('resize'"));
 vm.runInContext(`var heroDrag=null,heroDragFrame=0,suppressHeroClickUntil=0;function beginHeroDrag(candidate){candidate.started=true;} ${cancel}\n${handlers}`,context);
 const target={closest:selector=>selector==='.w'?wrapper:null};
 return {stripEvents,windowEvents,context,classes,timers,target,heroItems,touchHandlers};
}

for(const type of ['touch','mouse','pen'])test(`${type} dragging browses without entering sort mode`,()=>{
 const h=harness();
 (type==='touch'?h.touchHandlers.start:h.stripEvents.pointerdown)({isPrimary:true,button:0,pointerId:1,pointerType:type,clientX:200,clientY:200,target:h.target});
 assert.equal(h.timers.size,1);
 let prevented=false;
 (type==='touch'?h.touchHandlers.move:h.windowEvents.pointermove)({pointerId:1,pointerType:type,clientX:120,clientY:204,preventDefault:()=>prevented=true});
 assert.equal(h.timers.size,0);assert.equal(h.context.heroDrag.started,false);assert.equal(h.context.heroDrag.swiping,true);
 assert.equal(h.heroItems.scrollLeft,160);assert.equal(prevented,true);assert.equal(h.classes.has('hero-browsing'),true);
 (type==='touch'?h.touchHandlers.end:h.windowEvents.pointerup)({pointerId:1,pointerType:type});assert.equal(h.context.heroDrag,null);assert.equal(h.classes.has('hero-browsing'),false);
 assert.ok(h.context.suppressHeroClickUntil>100);
});

test('vertical touch motion cancels sorting and scrolls the page explicitly',()=>{
 const h=harness();h.touchHandlers.start({isPrimary:true,button:0,pointerId:1,pointerType:'touch',clientX:200,clientY:200,target:h.target});
 let prevented=false;h.touchHandlers.move({pointerId:1,clientX:203,clientY:240,preventDefault:()=>prevented=true});
 assert.equal(h.context.heroDrag.scrolling,true);assert.equal(h.timers.size,0);assert.equal(prevented,true);assert.equal(h.context.scrollY,260);assert.equal(h.heroItems.scrollLeft,80);
});

test('holding still continues to enable card sorting',()=>{
 const h=harness();h.touchHandlers.start({isPrimary:true,button:0,pointerId:1,pointerType:'touch',clientX:200,clientY:200,target:h.target});
 h.timers.values().next().value();assert.equal(h.context.heroDrag.started,true);
});

test('preview cards have independent depth projections and a flat stacking context',()=>{
 assert.ok(html.includes('.scene{position:absolute;inset:0;transform-style:flat}'));
 assert.ok(html.includes('perspective(1400px) translate3d('));
 assert.ok(html.includes('.hero-browsing .hero-items{scroll-snap-type:none;scroll-behavior:auto}'));
});
