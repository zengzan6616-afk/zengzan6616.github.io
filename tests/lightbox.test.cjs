const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const fn=html.slice(html.indexOf('function createCardViewProbe('),html.indexOf('/* ---- cursor states ---- */'));
function harness(reduce=false,options={}){
 const frames=new Map(),timers=[],events={};let serial=0;
 function node(){const classes=new Set();return {style:{removeProperty(name){delete this[name]},setProperty(name,value){this[name]=value}},children:[],isConnected:true,clientWidth:900,clientHeight:700,offsetWidth:300,offsetHeight:300,
  classList:{add:(...names)=>names.forEach(x=>classes.add(x)),remove:(...names)=>names.forEach(x=>classes.delete(x)),contains:x=>classes.has(x)},
  matches(){return false},getAnimations(){return []},setAttribute(){},removeAttribute(){},querySelector(){return null},querySelectorAll(){return []},
  appendChild(n){this.children.push(n)},addEventListener(name,fn){this[name]=fn},removeEventListener(name,fn){if(this[name]===fn)delete this[name]},focus(){},remove(){this.isConnected=false},
  getBoundingClientRect(){return {left:400,top:100,width:720,height:720}},cloneNode(){const n=node();classes.forEach(x=>n.classList.add(x));n.style.filter='blur(2.4px) brightness(0.5)';n.style.transform='translateY(12px)';return n}}}
 const source=node();source.getBoundingClientRect=()=>({left:40,top:220,width:180,height:200});
 const gallery=node(),media=node();gallery.querySelector=selector=>selector==='.gmedia'?media:null;
 media.offsetWidth=240;media.offsetHeight=960;
 if(options.gallery){source.classList.add('hide');source.offsetWidth=source.offsetHeight=0}
 const document={querySelector(){return null},body:node(),documentElement:{style:{}},createElement:node,addEventListener:(key,fn)=>events[key]=fn,removeEventListener:key=>delete events[key]};
 const host=node();
 const context=vm.createContext({galScroll:{parentElement:host},activeLightbox:null,document,lang:'en',window:{visualViewport:options.viewport},navigator:{maxTouchPoints:options.touch?1:0},scrollY:0,innerWidth:1200,innerHeight:900,
  getComputedStyle:()=>({filter:'blur(2.4px) brightness(0.5)'}),matchMedia:()=>({matches:reduce}),
  requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial},cancelAnimationFrame:id=>frames.delete(id),setTimeout:fn=>{timers.push(fn);return timers.length},clearTimeout:id=>{if(id>0)timers[id-1]=null}});
 vm.runInContext(fn,context);
 let now=0;
 const step=()=>{now+=16;const batch=[...frames.values()];frames.clear();batch.forEach(f=>f(now))};
 const flush=()=>{let count=0;while(frames.size){if(count++>100)throw Error('Animation did not finish');step()}};
 return {source,clicked:options.gallery?gallery:source,media,document,context,events,timers,flush,step,open(){context.lightbox(source,options.gallery?gallery:undefined);return (options.gallery?host:document.body).children.at(-1)}};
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
 const begin=html.indexOf('function advanceLegacyClock(ts){');
 const clock=html.slice(begin,html.indexOf('function frame(ts){',begin));
 const context=vm.createContext({heroClock:0,heroLastStamp:0,activeLightbox:null,sx:0,sy:0,mx:1,my:1});
 vm.runInContext(`${clock}\nconst sample=advanceLegacyClock;globalThis.sample=sample;`,context);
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
test('gallery overlay stays in its clipped viewport and can be disposed during return',()=>{
 const h=harness(false,{gallery:true}),overlay=h.open();h.flush();
 assert.equal(h.document.body.children.length,0);
 assert.match(html,/\.lb\.gallery-view\{[^}]*overflow:hidden;contain:paint/);
 overlay.requestClose();h.step();overlay.disposeGalleryView();h.flush();
 assert.equal(h.context.activeLightbox,null);assert.equal(overlay.isConnected,false);
 assert.equal(h.clicked.classList.contains('lb-source-hidden'),false);
});
test('touch and narrow previews release interaction before the visual fade finishes',()=>{
 for(const gallery of [false,true])for(const touch of [false,true]){
  const h=harness(false,{gallery,touch});h.context.innerWidth=390;
  const overlay=h.open();h.flush();assert.equal(overlay.classList.contains('touch-preview'),true);
  let complete;
  overlay.getAnimations=()=>[{transitionProperty:'opacity',finished:{then(fn){complete=fn}}}];
  overlay.requestClose();assert.equal(overlay.inert,true);assert.equal(overlay.isConnected,true);
  complete();assert.equal(overlay.isConnected,false);assert.equal(h.context.activeLightbox,null);
  assert.equal(h.clicked.classList.contains('lb-source-hidden'),false);h.flush();
 }
});
test('a filtered-out main tile opens from its gallery image with the correct long aspect ratio',()=>{
 const h=harness(false,{gallery:true}),overlay=h.open(),box=overlay.children[0],clone=box.children[0];
 assert.equal(clone.classList.contains('hide'),false);assert.equal(clone.style.display,'block');
 assert.equal(parseFloat(box.style.width)/parseFloat(box.style.height),.25);
 h.flush();overlay.requestClose();h.flush();
});
test('repeated close requests cannot cut short the gallery return animation',()=>{
 const h=harness(false,{gallery:true}),overlay=h.open();h.flush();overlay.requestClose();h.step();overlay.requestClose();
 assert.equal(overlay.isConnected,true);assert.notEqual(h.context.activeLightbox,null);h.flush();
 assert.equal(overlay.isConnected,false);assert.equal(h.context.activeLightbox,null);
});
test('finishing a return cannot relock a gallery that has already closed',()=>{
 const h=harness(false,{gallery:true,touch:true});h.document.documentElement.style.overflow='hidden';
 const overlay=h.open();h.flush();overlay.requestClose();h.document.documentElement.style.overflow='';h.flush();
 assert.equal(h.document.documentElement.style.overflow,'');
});
test('finishing a return cannot unlock another modal or steal its focus',()=>{
 const h=harness();let focused=0;h.source.focus=()=>focused++;
 const overlay=h.open();h.flush();overlay.requestClose();h.document.documentElement.style.overflow='hidden';h.document.activeElement={};h.flush();
 assert.equal(h.document.documentElement.style.overflow,'hidden');assert.equal(focused,0);
});
test('a return whose target disappears still cleans up without an invalid transform',()=>{
 const h=harness(),overlay=h.open(),box=overlay.children[0];h.flush();overlay.requestClose();h.step();
 h.source.isConnected=false;h.source.getBoundingClientRect=()=>({left:0,top:0,width:0,height:0});h.flush();
 assert.doesNotMatch(box.style.transform,/NaN|Infinity/);assert.equal(h.context.activeLightbox,null);
});
test('two Escape presses close the image and gallery in order during the return animation',()=>{
 const h=harness(false,{gallery:true}),overlay=h.open();h.flush();
 const start=html.indexOf("document.addEventListener('keydown',event=>{",html.indexOf('galClose.onclick='));
 const end=html.indexOf('/* Project tiles share',start);
 let galleryKeydown,galleryClosed=0;
 h.context.galOpen=true;
 h.context.closeGallery=()=>galleryClosed++;
 h.document.querySelector=()=>overlay;
 h.document.addEventListener=(name,fn)=>galleryKeydown=fn;
 vm.runInContext(html.slice(start,end),h.context);
 function escape(){
  let stopped=false;
  const event={key:'Escape',preventDefault(){},stopPropagation(){stopped=true}};
  h.events.keydown?.(event);
  if(!stopped)galleryKeydown(event);
 }
 escape();assert.equal(overlay.classList.contains('out'),true);assert.equal(galleryClosed,0);
 escape();assert.equal(galleryClosed,1);assert.equal(overlay.isConnected,true);
 h.flush();assert.equal(overlay.isConnected,false);
});
test('gallery Escape uses the same close protocol instead of removing the image element',()=>{
 let keydown,closed=0,galleryClosed=0;const overlay={classList:{contains:()=>false},requestClose(){closed++}};
 const start=html.indexOf("document.addEventListener('keydown',event=>{",html.indexOf('galClose.onclick='));
 const end=html.indexOf('/* Project tiles share',start);
 const context=vm.createContext({galOpen:true,document:{addEventListener:(name,fn)=>keydown=fn,querySelector:()=>overlay},closeGallery(){galleryClosed++}});
 vm.runInContext(html.slice(start,end),context);keydown({key:'Escape',preventDefault(){}});
 assert.equal(closed,1);assert.equal(galleryClosed,0);
});

test('a gallery thumbnail scrolled above the viewport fades during return',()=>{
 const h=harness(false,{gallery:true}),overlay=h.open(),box=overlay.children[0];
 overlay.getBoundingClientRect=()=>({left:10,right:610,top:80,bottom:600});
 h.flush();overlay.requestClose();h.step();
 h.media.getBoundingClientRect=()=>({left:40,right:100,top:-200,bottom:-80,width:60,height:120});
 h.step();assert.ok(Number(box.style.opacity)<1);h.flush();
 assert.equal(overlay.isConnected,false);assert.equal(h.context.activeLightbox,null);
});
test('gallery image clicks toggle detail zoom without dismissing the viewer',()=>{
 const h=harness(false,{gallery:true}),overlay=h.open(),box=overlay.children[0],attrs={};
 box.setAttribute=(key,value)=>attrs[key]=value;
 const event={detail:1,clientX:500,clientY:200,stopPropagation(){}};
 box.click(event);assert.equal(attrs['aria-pressed'],'true');assert.equal(attrs['aria-label'],'Zoom out');
 box.click(event);assert.equal(attrs['aria-pressed'],'false');assert.equal(attrs['aria-label'],'Zoom in');
 assert.equal(h.context.activeLightbox,overlay);
});
test('touch detail requires a double tap and pinching consumes the tap sequence',()=>{
 const h=harness(false,{gallery:true,touch:true}),layer=h.open(),box=layer.children[0];
 box.setPointerCapture=()=>{};
 const at=(id,x,time)=>({pointerType:'touch',pointerId:id,clientX:x,clientY:160,timeStamp:time});
 function tap(t){
  box.pointerdown(at(1,500,t));box.pointerup({...at(1,500,t+50),type:'pointerup'});
  box.click({detail:1,pointerType:'touch',stopPropagation(){}});
 }
 tap(100);assert.equal(box.style['--detail-scale'],1);
 tap(250);assert.equal(box.style['--detail-scale'],2);
 box.pointerdown(at(1,400,420));box.pointerdown(at(2,600,430));box.pointermove(at(2,480,480));
 assert.equal(box.style['--detail-scale'],1);
 box.pointerup({...at(2,480,490),type:'pointerup'});box.pointerup({...at(1,400,510),type:'pointerup'});
 tap(550);assert.equal(box.style['--detail-scale'],1);assert.equal(h.context.activeLightbox,layer);
});

test('compact lightbox ends its opening promotion and cancels its fallback on close',()=>{
 const h=harness(false,{touch:true,viewport:{width:390,height:740,offsetTop:0}});
 const overlay=h.open();h.flush();
 assert.equal(overlay.classList.contains('motion-opening'),true);
 overlay.transitionend({target:{},propertyName:'opacity'});
 assert.equal(overlay.classList.contains('motion-opening'),true);
 overlay.transitionend({target:overlay,propertyName:'opacity'});
 assert.equal(overlay.classList.contains('motion-opening'),false);
 assert.equal(h.timers[0],null);
 overlay.requestClose();
 const reopened=h.open();h.flush();
 assert.equal(typeof h.timers[1],'function');
 reopened.requestClose();
 assert.equal(h.timers[1],null);
 assert.equal(reopened.transitionend,undefined);
});
