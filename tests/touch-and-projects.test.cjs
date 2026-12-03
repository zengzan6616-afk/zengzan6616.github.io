const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','touch-gestures.js'),'utf8');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
function touchHarness(){
 const elementEvents={},documentEvents={},options={},calls=[];
 const doc={addEventListener:(name,fn,settings)=>{documentEvents[name]=fn;options[name]=settings}};
 const element={ownerDocument:doc,addEventListener:(name,fn,settings)=>{elementEvents[name]=fn;options[name]=settings},setPointerCapture(){assert.fail('Touch identifiers must not be used for pointer capture')}};
 const context=vm.createContext({performance:{now:()=>10}});vm.runInContext(source,context);
 context.PortfolioTouch.attach(element,{accepts:target=>!target.editable,start:event=>calls.push(['start',event]),move:event=>calls.push(['move',event]),end:event=>calls.push(['end',event]),cancel:()=>calls.push(['cancel'])});
 function event(type,touches,extra={}){let prevented=false;return {type,target:{},touches,changedTouches:touches,timeStamp:10,preventDefault(){prevented=true},get prevented(){return prevented},...extra}}
 return {elementEvents,documentEvents,options,calls,event};
}
test('real touch path prevents native selection and pan before starting gestures',()=>{
 const h=touchHarness(),finger={identifier:7,clientX:100,clientY:100};
 const down=h.event('touchstart',[finger]);h.elementEvents.touchstart(down);assert.equal(down.prevented,true);assert.equal(h.options.touchstart.passive,false);
 const move=h.event('touchmove',[{...finger,clientX:40}],{timeStamp:50});h.documentEvents.touchmove(move);assert.equal(move.prevented,true);assert.equal(h.options.touchmove.passive,false);
 const up=h.event('touchend',[{...finger,clientX:40}],{touches:[],timeStamp:60});h.documentEvents.touchend(up);assert.equal(up.prevented,true);
 assert.deepEqual(h.calls.map(call=>call[0]),['start','move','end']);assert.equal(h.calls[1][1].pointerType,'touch');assert.equal(h.calls[1][1].pointerId,7);
});
test('editable text retains native touch behavior; images block selection and context menus',()=>{
 const h=touchHarness(),touch={identifier:1,clientX:10,clientY:10};
 const text=h.event('touchstart',[touch],{target:{editable:true}});h.elementEvents.touchstart(text);assert.equal(text.prevented,false);assert.equal(h.calls.length,0);
 for(const type of ['selectstart','contextmenu']){const event=h.event(type,[]);h.elementEvents[type](event);assert.equal(event.prevented,true)}
});
test('multi-touch cancels a pending card drag cleanly',()=>{
 const h=touchHarness(),finger={identifier:1,clientX:10,clientY:10};h.elementEvents.touchstart(h.event('touchstart',[finger]));h.elementEvents.touchstart(h.event('touchstart',[finger,{...finger,identifier:2}]));
 h.documentEvents.touchend(h.event('touchend',[finger],{touches:[]}));assert.deepEqual(h.calls.map(call=>call[0]),['start','cancel']);
});
test('project ordering preserves all tiles including filtered ones',()=>{
 const fn=script.slice(script.indexOf('function projectMoveOrder('),script.indexOf('function moveProjectTile('));
 const reorder=vm.runInNewContext(fn+';projectMoveOrder'),a={},hidden={},c={},d={},order=[a,hidden,c,d];
 assert.deepEqual(Array.from(reorder(order,a,c,true)),[hidden,c,a,d]);assert.deepEqual(order,[a,hidden,c,d]);
 assert.deepEqual(Array.from(reorder(order,d,a,false)),[d,a,hidden,c]);
});
test('project drop saves final order; cancellation restores original order without saving',()=>{
 const cancel=script.slice(script.indexOf('function cancelProjectDrag('),script.indexOf('function startProjectGesture('));
 for(const cancelled of [false,true]){
  const saved=[],context=vm.createContext({clearTimeout(){},cancelAnimationFrame(){},performance:{now:()=>100},matchMedia:()=>({matches:true}),document:{body:{classList:{remove(){}}}},save:order=>saved.push(order)});
  vm.runInContext(`
   const tiles=['a','b','c'].map(id=>({id,classList:{remove(){}}}));let order=[tiles[1],tiles[2],tiles[0]];
   const grid={get children(){return order},append(tile){order=order.filter(item=>item!==tile);order.push(tile)}};
   let projectDrag={id:1,type:'touch',tile:tiles[0],original:tiles,started:true,ghost:{remove(){}}},projectDragFrame=0,suppressProjectClickUntil=0;
   function scheduleSave(){save(order.map(tile=>tile.id))}
   ${cancel}\n globalThis.finish=cancelProjectDrag;globalThis.order=()=>order.map(tile=>tile.id);
  `,context);
  context.finish(cancelled);assert.deepEqual(Array.from(context.order()),cancelled?['a','b','c']:['b','c','a']);assert.equal(saved.length,cancelled?0:1);
 }
});
test('removing the stat unit in one language also removes its stale translation',()=>{
 const fn=script.slice(script.indexOf('function normalizeStatUnit('),script.indexOf('function readDraftText('));
 const normalize=vm.runInNewContext(fn+';normalizeStatUnit');
 assert.deepEqual(JSON.parse(JSON.stringify(normalize({zh:'万+',en:'+'}))),{zh:'+',en:'+'});
 assert.deepEqual(JSON.parse(JSON.stringify(normalize({zh:'',en:'M+'}))),{zh:'',en:''});
 assert.deepEqual(JSON.parse(JSON.stringify(normalize({zh:'万+',en:'M+'}))),{zh:'万+',en:'M+'});
});
test('creator setup initializes labels and disables native image dragging',()=>{
 const fn=script.slice(script.indexOf('function ced('),script.indexOf('function readImageFile('));
 const image={draggable:true};
 const context=vm.createContext({H:[],edit:false,lang:'en',$:()=>{throw Error('Collection setup requires querySelectorAll')},$$:selector=>selector==='.card img'?[image]:[]});
 vm.runInContext(fn+';ced()',context);assert.equal(image.draggable,false);
});

test('batch import appends 52 independent project cards',async()=>{
 const code=script.slice(script.indexOf('const workFiles='),script.indexOf('async function setImg('));
 const files=Array.from({length:52},(_,index)=>({name:'work-'+index+'.jpg'}));
 const existing={source:'existing'},cards=[existing],workFiles={files,value:'files'};
 const upload={disabled:false},labels=[];
 const context=vm.createContext({
  $:selector=>selector==='#workFiles'?workFiles:upload,
  $$:()=>[{dataset:{cat:'main'}}],
  edit:true,activeCat:'all',lang:'en',
  prepareImageFile:async file=>'data:image/jpeg;base64,'+file.name,
  mkTile:category=>{const label={dataset:{}};labels.push(label);const card={category,querySelector:()=>label};cards.push(card);return card},
  textMarkup:value=>value,setCardImage:(card,source)=>{card.source=source},
  io:{observe(){}},scheduleSave(){},ced(){},applyProjectVisibility(){},flushSave(){},toast(){}
 });
 vm.runInContext(code,context);
 await workFiles.onchange();
 assert.equal(cards.length,53);
 assert.equal(cards[0],existing);
 assert.equal(new Set(cards.map(card=>card.source)).size,53);
 assert.equal(labels.at(-1).textContent,'work-51');
 assert.equal(upload.disabled,false);
});
