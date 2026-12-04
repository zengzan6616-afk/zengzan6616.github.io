const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const functions=html.slice(html.indexOf('function openGallery(){'),html.indexOf('galClose.onclick=closeGallery;'));
function harness(){
 const timers=[];let focused=0;
 const gal={querySelector(){return null},classList:{add(){},remove(){}},setAttribute(){},inert:true};
 const galGrid={textContent:''};
 const context=vm.createContext({galOpen:false,galSession:0,galReturnFocus:null,activeLightbox:null,glassBlur:0,gal,galGrid,galRail:{},galScroll:{scrollTop:0},galClose:{focus(){focused++}},
  document:{activeElement:null,documentElement:{style:{}}},workTiles:()=>[{}],renderGallery(){galGrid.textContent='works'},matchMedia:()=>({matches:false}),paintGlass(){},tweenGlass(){},syncGalleryBar(){},
  requestAnimationFrame(){},setTimeout:(fn,delay)=>timers.push({fn,delay})});
 vm.runInContext(functions,context);return {context,timers,galGrid,gal,get focused(){return focused}};
}
test('an old gallery cleanup cannot erase a newer closing session',()=>{
 const h=harness();h.context.openGallery();h.context.closeGallery();
 const oldCleanup=h.timers.filter(t=>t.delay===640)[0];
 h.context.openGallery();h.context.closeGallery();oldCleanup.fn();
 assert.equal(h.galGrid.textContent,'works');
 h.timers.filter(t=>t.delay===640).at(-1).fn();assert.equal(h.galGrid.textContent,'');assert.equal(h.gal.inert,true);
});
test('delayed gallery focus cannot steal focus from an image or newer gallery',()=>{
 const h=harness();h.context.openGallery();const oldFocus=h.timers.find(t=>t.delay===140);
 h.context.closeGallery();h.context.openGallery();oldFocus.fn();assert.equal(h.focused,0);
 const current=h.timers.filter(t=>t.delay===140).at(-1);h.context.activeLightbox={};current.fn();assert.equal(h.focused,0);
 h.context.activeLightbox=null;current.fn();assert.equal(h.focused,1);
});
