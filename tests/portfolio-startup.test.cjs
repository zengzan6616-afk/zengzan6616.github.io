const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const start=html.indexOf('draftReady=(async()=>',html.indexOf('function primeFirstWork('));
const boot=html.slice(start,html.indexOf('</script>',start));
const manifest=id=>({version:1,_syncId:id,hero:[],categories:[],tiles:[],brands:[]});
function harness({remote,cached,hash='',stalled=false}){
 const log=[],timers=new Map();let sequence=0,release;
 const context={
  draftReady:null,publicDraftId:null,publicSnapshotMode:false,location:{hash},startupWatchdog:-1,
  readStoredDraft:async()=>{log.push('private-store');return manifest('private draft')},
  readPublishedPortfolio:()=>stalled?new Promise(done=>{release=done}):remote?Promise.resolve(remote):Promise.reject(Error('down')),
  readPublicSnapshot:async()=>cached??null,
  setTimeout:(fn,ms)=>{const id=++sequence;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),
  restoreDraft:v=>log.push(['render',v._syncId]),setPublicSnapshotMode:value=>{context.publicSnapshotMode=value;log.push(['stale',value])},
  primeFirstWork:async()=>{log.push('prime')},finishPortfolioStartup:()=>log.push('show'),showPortfolioStartupError:()=>log.push('retry'),
  finishEditorStartup:async v=>log.push(['creator',v._syncId]),
  acceptPublicRefresh:async v=>log.push(['refresh',v._syncId])
 };
 vm.runInNewContext(boot,context);
 return {context,log,timers,release:v=>release(v)};
}
test('a current publication wins and is the only data passed to creator startup',async()=>{
 const {context,log}=harness({remote:manifest('public now'),cached:manifest('public older')});
 await context.draftReady;
 assert.deepEqual(log,['private-store',['render','public now'],['stale',false],'prime','show',['creator','public now']]);
});
test('failed publication request serves only the previous public snapshot',async()=>{
 const {context,log}=harness({cached:manifest('public older')});
 await context.draftReady;
 assert.deepEqual(log,['private-store',['render','public older'],['stale',true],'prime','show']);
});
test('first visit fetch failure never exposes the private draft',async()=>{
 const {context,log}=harness({});
 await context.draftReady;
 assert.deepEqual(log,['private-store','retry']);
});
test('a warmed visit can display cached works while a slow live response continues',async()=>{
 const h=harness({cached:manifest('public older'),stalled:true});
 await Promise.resolve();await Promise.resolve();
 const delay=[...h.timers.values()][0];
 assert.equal(delay.ms,2500);
 delay.fn();
 await h.context.draftReady;
 assert.deepEqual(h.log,['private-store',['render','public older'],['stale',true],'prime','show']);
 h.release(manifest('public now'));
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(h.log.at(-1),['refresh','public now']);
});
test('direct work links do not wait for the unrelated first hero thumbnail',async()=>{
 const {context,log}=harness({remote:manifest('public now'),hash:'#work=example'});
 await context.draftReady;
 assert.deepEqual(log,['private-store',['render','public now'],['stale',false],'show',['creator','public now']]);
});
