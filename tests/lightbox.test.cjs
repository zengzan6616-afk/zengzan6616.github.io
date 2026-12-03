const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const fn=html.slice(html.indexOf('function lightbox('),html.indexOf('/* ---- cursor states ---- */'));
function harness(reduce=false){
 const frames=new Map(),timers=[],events={};let serial=0;
 function node(){const classes=new Set();return {style:{removeProperty(name){delete this[name]},setProperty(name,value){this[name]=value}},children:[],isConnected:true,offsetWidth:300,offsetHeight:300,
  classList:{add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x)},
  setAttribute(){},removeAttribute(){},querySelector(){return null},querySelectorAll(){return []},
  appendChild(n){this.children.push(n)},addEventListener(name,fn){this[name]=fn},focus(){},remove(){this.isConnected=false},
  getBoundingClientRect(){return {left:400,top:100,width:720,height:720}},cloneNode(){const n=node();n.style.filter='blur(2.4px) brightness(0.5)';n.style.transform='translateY(12px)';return n}}}
 const source=node();source.getBoundingClientRect=()=>({left:40,top:220,width:180,height:200});
 const document={body:node(),documentElement:{style:{}},createElement:node,addEventListener:(key,fn)=>events[key]=fn,removeEventListener:key=>delete events[key]};
 const context=vm.createContext({activeLightbox:null,document,window:{},navigator:{maxTouchPoints:0},scrollY:0,innerWidth:1200,innerHeight:900,
  getComputedStyle:()=>({filter:'blur(2.4px) brightness(0.5)'}),matchMedia:()=>({matches:reduce}),
  requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial},cancelAnimationFrame:id=>frames.delete(id),setTimeout:fn=>timers.push(fn)});
 vm.runInContext(fn,context);
 const flush=()=>{while(frames.size){const batch=[...frames.values()];frames.clear();batch.forEach(f=>f())}};
 return {source,document,context,events,timers,flush,open(){context.lightbox(source);return document.body.children.at(-1)}};
}
test('a blurred side card becomes sharp and returns to its source without a duplicate',()=>{
 const h=harness(),overlay=h.open(),box=overlay.children[0],clone=box.children[0];
 assert.equal(h.source.classList.contains('lb-source-hidden'),true);
 assert.equal(clone.style.filter,undefined);assert.equal(clone.style.transform,undefined);
 assert.match(box.style.transform,/translate\(-360px,120px\) scale\(/);
 h.flush();assert.equal(box.style.filter,'none');assert.equal(box.style.transform,'none');
 overlay.onclick();assert.match(box.style.transform,/translate\(-360px,120px\) scale\(/);
 assert.equal(h.source.classList.contains('lb-source-hidden'),true);
 h.timers.forEach(f=>f());assert.equal(h.source.classList.contains('lb-source-hidden'),false);
 assert.equal(h.context.activeLightbox,null);assert.equal(overlay.isConnected,false);
 assert.match(html,/\.lbc>\.card\{[^}]*filter:none!important/);
});
test('closing before the opening frames cannot resurrect the overlay',()=>{
 const h=harness(),overlay=h.open();overlay.onclick();h.flush();h.timers.forEach(f=>f());
 assert.equal(overlay.classList.contains('in'),false);assert.equal(h.context.activeLightbox,null);
});
test('Escape restores the source and wheel scrolling cannot trigger the page transition',()=>{
 const h=harness(),overlay=h.open();h.flush();let blocked=0;
 overlay.wheel({preventDefault(){blocked++},stopPropagation(){blocked++}});assert.equal(blocked,2);
 h.events.keydown({key:'Escape',preventDefault(){},stopPropagation(){}});h.timers.forEach(f=>f());
 assert.equal(h.source.classList.contains('lb-source-hidden'),false);assert.equal(h.events.keydown,undefined);
});
test('reduced motion and repeated clicks still restore the card once',()=>{
 const h=harness(true),overlay=h.open();h.open();assert.equal(h.document.body.children.length,1);
 h.flush();overlay.onclick();overlay.onclick();assert.equal(h.timers.length,1);h.timers[0]();
 assert.equal(h.context.activeLightbox,null);
});

