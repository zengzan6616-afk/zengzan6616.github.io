const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const source=html.slice(html.indexOf('/* ---- contact copy ---- */'),html.indexOf('/* ---- contact animation ---- */'));
function harness(clipboard){
 const copied=[],messages=[];let field='test@example.com',fallback=true,removed=false,focused=false;
 const input={style:{},setAttribute(){},focus(){},select(){},setSelectionRange(){},remove(){removed=true}};
 const row={querySelector:selector=>selector==='.ed'?{textContent:field}:{dataset:{copy:'email'}}};
 const context=vm.createContext({edit:false,lang:'en',bc:{addEventListener(){}},navigator:{clipboard:clipboard?{writeText:async value=>{if(clipboard==='reject')throw Error('Denied');copied.push(value)}}:undefined},
  document:{activeElement:{focus(){focused=true}},createElement:()=>input,body:{appendChild(){}},execCommand(){if(fallback)copied.push(input.value);return fallback}},toast:message=>messages.push(message)});
 vm.runInContext(source,context);
 const click=()=>context.handleContactCopy({target:{closest:()=>row},preventDefault(){}});
 return {context,copied,messages,click,set value(value){field=value},set fallback(value){fallback=value},get restored(){return removed&&focused}};
}
test('copy entry reads the latest edited contact value',async()=>{
 const h=harness(true);await h.click();h.value=' updated@example.com ';await h.click();
 assert.deepEqual(h.copied,['test@example.com','updated@example.com']);assert.equal(h.messages.at(-1),'Email address copied');
});
test('creator text editing cannot trigger clipboard writes',async()=>{
 const h=harness(true);h.context.edit=true;await h.click();assert.equal(h.copied.length,0);assert.equal(h.messages.length,0);
});
test('older embedded browsers can copy through the selection fallback',async()=>{
 const h=harness(false);await h.click();assert.deepEqual(h.copied,['test@example.com']);assert.equal(h.restored,true);
});
test('a clipboard rejection falls back and a total failure never claims success',async()=>{
 const h=harness('reject');await h.click();assert.equal(h.copied.length,1);
 h.fallback=false;await h.click();assert.match(h.messages.at(-1),/Copy unavailable/);
});
