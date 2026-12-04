const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const script = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const publish = script.slice(script.indexOf('async function publishCloud('), script.indexOf('async function readPublishedPortfolio('));

function harness(save) {
  const status = [], caches = [], errors = [], published = [], scheduled = [];
  const context = vm.createContext({
    clearTimeout() {},
    saveStatus:{},
    lang:'en',
    optimizePublishedDraft: async draft => draft,
    cloud: {connected: true, save: async value => {published.push(JSON.parse(JSON.stringify(value))); await save?.(); return {draft:value};}},
    renderCreatorCapacity() {},
    setSaveStatus: value => status.push(value),
    setCloudError: error => errors.push(error.code || 'network'),
    scheduleCloudPublish: () => scheduled.push(true),
    writeStoredDraft: async value => caches.push(JSON.parse(JSON.stringify(value)))
  });
  vm.runInContext(`
    let publicDraftId=null,cloudTimer,cloudBusy=false,cloudConflict=false,cloudPending=true,cloudBaseId='base',saveRevision=1,savedRevision=1,saveBusy=false;
    let latestCloudDraft={version:1,_syncId:'local-1',_cloudPending:true,_cloudBaseId:'base'};
    ${publish}
    globalThis.api={publishCloud,change(){saveRevision=2;savedRevision=2;latestCloudDraft={version:1,_syncId:'local-2',_cloudPending:true,_cloudBaseId:'base'}},state:()=>({cloudBusy,cloudConflict,cloudPending,cloudBaseId,latestCloudDraft})};
  `, context);
  return {api: context.api, status, caches, errors, published, scheduled};
}

test('local-only metadata is stripped; cloud acknowledgement clears pending state', async () => {
  const h = harness();
  await h.api.publishCloud();
  assert.deepEqual(h.published[0], {version: 1, _syncId: 'local-1'});
  assert.equal(h.api.state().cloudPending, false);
  assert.equal(h.api.state().cloudBaseId, 'local-1');
  assert.equal(h.caches[0]._cloudPending, false);
  assert.equal(h.status.at(-1), 'saved');
});

test('editing during publication retains newer draft and advances its base', async () => {
  let complete, start;
  const started = new Promise(resolve => start = resolve);
  const h = harness(() => new Promise(resolve => {complete = resolve; start();}));
  const saving = h.api.publishCloud();
  await started;
  h.api.change(); complete(); await saving;
  assert.equal(h.api.state().cloudPending, true);
  assert.equal(h.api.state().latestCloudDraft._syncId, 'local-2');
  assert.equal(h.caches[0]._syncId, 'local-2');
  assert.equal(h.caches[0]._cloudBaseId, 'local-1');
  assert.equal(h.scheduled.length, 1);
});

test('conflict keeps local edits and blocks automatic overwrite retries', async () => {
  const h = harness(() => {const error = Error('conflict'); error.code = 'conflict'; throw error;});
  await h.api.publishCloud(); await h.api.publishCloud();
  assert.equal(h.published.length, 1);
  assert.equal(h.api.state().cloudPending, true);
  assert.equal(h.api.state().cloudConflict, true);
  assert.equal(h.caches.length, 0);
});

test('network failure never labels an unsynced draft as synced', async () => {
  const h = harness(() => {throw Error('offline');});
  await h.api.publishCloud();
  assert.equal(h.api.state().cloudPending, true);
  assert.equal(h.api.state().cloudBusy, false);
  assert.equal(h.status.includes('saved'), false);
  assert.equal(h.errors[0], 'network');
});

test('public work copies resize inline uploads, preserve published references and fail closed',async()=>{
 const source=script.slice(script.indexOf('async function publicWorkCopy('),script.indexOf('async function optimizePublishedDraft('));
 const canvas={getContext:()=>({drawImage(){}}),toDataURL:()=>'data:image/webp;base64,YQ=='};
 const context=vm.createContext({Image:class{},waitForImageAfterSource:async image=>Object.assign(image,{naturalWidth:4000,naturalHeight:1000}),document:{createElement:()=>canvas}});
 vm.runInContext(source,context);
 const original={src:'data:image/jpeg;base64,Yg==',title:'Work'};
 const copy=await context.publicWorkCopy(original);
 assert.equal(canvas.width,1800);assert.equal(canvas.height,450);
 assert.equal(copy.title,original.title);assert.notEqual(copy.src,original.src);
 const published={src:'portfolio-images/existing.jpg'};assert.equal(await context.publicWorkCopy(published),published);
 canvas.toDataURL=()=>'data:,';
 await assert.rejects(context.publicWorkCopy(original),/Display copy unavailable/);
});
