const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const fn=html.slice(html.indexOf('function createCardViewProbe('),html.indexOf('/* ---- cursor states ---- */'));
function harness(reduce=false,options={}){
 const frames=new Map(),timers=[],events={};let serial=0;
 function node(){const classes=new Set();return {style:{removeProperty(name){delete this[name]},setProperty(name,value){this[name]=value}},children:[],isConnected:true,offsetWidth:300,offsetHeight:300,
  classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},
  setAttribute(){},removeAttribute(){},querySelector(){return null},querySelectorAll(){return []},
  appendChild(n){this.children.push(n)},addEventListener(name,fn){this[name]=fn},focus(){},remove(){this.isConnected=false},
  getBoundingClientRect(){return {left:400,top:100,width:720,height:720}},cloneNode(){const n=node();n.style.filter='blur(2.4px) brightness(0.5)';n.style.transform='translateY(12px)';return n}}}
 const source=node();source.getBoundingClientRect=()=>({left:40,top:220,width:180,height:200});
 const document={body:node(),documentElement:{style:{}},createElement:node,addEventListener:(key,fn)=>events[key]=fn,removeEventListener:key=>delete events[key]};
 const context=vm.createContext({activeLightbox:null,document,lang:'en',window:{visualViewport:options.viewport},navigator:{maxTouchPoints:options.touch?1:0},scrollY:0,innerWidth:1200,innerHeight:900,
  getComputedStyle:()=>({filter:'blur(2.4px) brightness(0.5)'}),matchMedia:()=>({matches:reduce}),
  requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial},cancelAnimationFrame:id=>frames.delete(id),setTimeout:fn=>timers.push(fn)});
 vm.runInContext(fn,context);
 let now=0;
 const step=()=>{now+=16;const batch=[...frames.values()];frames.clear();batch.forEach(f=>f(now))};
 const flush=()=>{let count=0;while(frames.size){if(count++>100)throw Error('Animation did not finish');step()}};
 return {source,document,context,events,timers,flush,step,open(){context.lightbox(source);return document.body.children.at(-1)}};
}
test('a blurred side card becomes sharp and returns to its source without a duplicate',()=>{
 const h=harness(),overlay=h.open(),box=overlay.children[0],clone=box.children[0];
 assert.equal(h.source.classList.contains('lb-source-hidden'),true);
 assert.equal(clone.style.filter,undefined);assert.equal(clone.style.transform,undefined);
 assert.match(box.style.transform,/translate\(-360px,120px\) scale\(/);
 h.flush();assert.equal(box.style.filter,'none');assert.equal(box.style.transform,'none');
 overlay.onclick();
 assert.equal(h.source.classList.contains('lb-source-hidden'),true);
 h.flush();assert.equal(h.source.classList.contains('lb-source-hidden'),false);
 assert.equal(h.context.activeLightbox,null);assert.equal(overlay.isConnected,false);
 assert.match(html,/\.lbc>\.card\{[^}]*filter:none!important/);
});
test('closing before the opening frames cannot resurrect the overlay',()=>{
 const h=harness(),overlay=h.open();overlay.onclick();h.flush();
 assert.equal(overlay.classList.contains('in'),false);assert.equal(h.context.activeLightbox,null);
});
test('Escape restores the source and wheel scrolling cannot trigger the page transition',()=>{
 const h=harness(),overlay=h.open();h.flush();let blocked=0;
 overlay.wheel({preventDefault(){blocked++},stopPropagation(){blocked++}});assert.equal(blocked,2);
 h.events.keydown({key:'Escape',preventDefault(){},stopPropagation(){}});h.flush();
 assert.equal(h.source.classList.contains('lb-source-hidden'),false);assert.equal(h.events.keydown,undefined);
});
test('reduced motion and repeated clicks still restore the card once',()=>{
 const h=harness(true),overlay=h.open();h.open();assert.equal(h.document.body.children.length,1);
 h.flush();overlay.onclick();overlay.onclick();assert.equal(h.timers.length,0);
 assert.equal(h.context.activeLightbox,null);
});

test('perspective return matrix maps all four corners to the original tilted plane',()=>{
 const h=harness();
 const points=[{x:100,y:200},{x:300,y:180},{x:320,y:420},{x:80,y:400}];
 const dst={left:500,top:100,width:700,height:700};
 const transform=h.context.cardViewPose(points,dst,{});
 const m=transform.slice(9,-1).split(',').map(Number);
 [[0,0],[700,0],[700,700],[0,700]].forEach(([x,y],i)=>{
  const w=m[3]*x+m[7]*y+1;
  assert.ok(Math.abs((m[0]*x+m[4]*y+m[12])/w+dst.left-points[i].x)<.001);
  assert.ok(Math.abs((m[1]*x+m[5]*y+m[13])/w+dst.top-points[i].y)<.001);
 });
});
test('source is restored when the scroll-following animation finishes',()=>{
 const h=harness(),overlay=h.open(),box=overlay.children[0];h.flush();overlay.onclick();
 h.step();assert.notEqual(h.context.activeLightbox,null);
 h.flush();assert.equal(h.context.activeLightbox,null);
 assert.equal(h.source.classList.contains('lb-source-hidden'),false);
});

test('closing immediately unlocks touch, wheel and keyboard scrolling',()=>{
 const h=harness(),overlay=h.open();h.flush();overlay.onclick();
 let blocked=0;const event={preventDefault(){blocked++},stopPropagation(){blocked++}};
 overlay.wheel(event);overlay.touchmove(event);assert.equal(blocked,0);
 assert.equal(h.events.keydown,undefined);assert.notEqual(h.context.activeLightbox,null);
 assert.match(html,/\.lb\.out\{[^}]*pointer-events:none;touch-action:auto\}/);
 h.flush();assert.equal(h.context.activeLightbox,null);
});
test('return follows a source card that moves while the page scrolls',()=>{
 const h=harness(),overlay=h.open(),box=overlay.children[0];h.flush();overlay.onclick();h.step();
 h.source.getBoundingClientRect=()=>({left:40,top:-180,width:180,height:200});
 h.flush();assert.match(box.style.transform,/translate\(-360px,-280px\)/);
 assert.equal(h.context.activeLightbox,null);
});
test('hero motion resumes from its paused phase instead of jumping to wall clock time',()=>{
 const begin=html.indexOf('function frame(ts){')+'function frame(ts){'.length;
 const clock=html.slice(begin,html.indexOf(' p=cl(',begin));
 const context=vm.createContext({heroClock:0,heroLastStamp:0,activeLightbox:null,sx:0,sy:0,mx:1,my:1});
 vm.runInContext(`function sample(ts){${clock}\nreturn t}`,context);
 context.sample(100);assert.equal(context.sample(116),.016);
 const tilt=context.sx;context.activeLightbox={};assert.equal(context.sample(10000),.016);assert.equal(context.sx,tilt);
 context.activeLightbox=null;assert.equal(context.sample(10016),.032);
});
test('phone image viewer uses its visible viewport and has a reachable close button',()=>{
 const h=harness(false,{touch:true,viewport:{width:320,height:560,offsetTop:24}});
 h.document.documentElement.style.overflow='auto';
 const overlay=h.open(),box=overlay.children[0];h.flush();
 assert.equal(overlay.style.height,'560px');assert.equal(overlay.style.top,'24px');
 assert.equal(box.style.width,'288px');assert.equal(overlay.children[1].className,'lb-close');
 assert.equal(h.document.documentElement.style.overflow,'hidden');
 overlay.onclick();assert.equal(h.document.documentElement.style.overflow,'auto');h.flush();
 assert.equal(h.context.activeLightbox,null);
});
test('return animation reuses its corner probes instead of creating DOM every frame',()=>{
 const h=harness();let created=0;const create=h.document.createElement;
 h.document.createElement=(...args)=>{created++;return create(...args)};
 const overlay=h.open();h.flush();overlay.onclick();const initial=created;
 for(let i=0;i<12;i++)h.step();assert.equal(created,initial);
 h.flush();assert.equal(h.context.activeLightbox,null);
});

