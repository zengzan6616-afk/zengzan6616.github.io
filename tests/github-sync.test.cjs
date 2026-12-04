const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {createHash,webcrypto} = require('node:crypto');
const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'github-sync.js'), 'utf8');
const draft = {version: 1, updatedAt: 123, _syncId: 'revision-1', fields: {name: {zh: '曾赞', en: 'Zengzan'}}, hero: [{src: 'data:image/png;base64,AA=='}], categories: [], tiles: [], brands: []};
const contents = (sha = 'sha-1', value = draft) => ({sha, encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64')});
const auth = {body:{permissions:{push:true}}};
const gitHash=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const startPublish=expected=>[
  {body:{object:{sha:'parent'}}},
  expected===null?{status:404,body:{}}:{body:{sha:expected}},
  {body:{tree:{sha:'base-tree'}}}
];
function harness(replies) {
  const calls = [];
  const context = vm.createContext({
    TextEncoder, TextDecoder, Uint8Array, AbortController, clearTimeout,
    setTimeout(callback, delay) {return setTimeout(callback, delay <= 1000 ? 0 : delay);},
    btoa, atob, crypto:webcrypto,
    async fetch(url, options) {
      calls.push({url, options});
      assert.ok(replies.length, `Unexpected request: ${url}`);
      const reply = replies.shift();
      return new Response(JSON.stringify(reply.body), {status: reply.status || 200});
    }
  });
  vm.runInContext(source, context);
  return {cloud: context.PortfolioCloud, calls};
}
const blob = gitHash(Buffer.from([0]));
const asset = 'portfolio-images/'+blob+'-1.png';
const finishPublish = [{body:{sha:'tree-2'}},{body:{sha:'commit-2'}},{body:{object:{sha:'commit-2'}}}];
const body = call => JSON.parse(call.options.body);

test('uploads each unique image once and atomically publishes the manifest and image paths',async()=>{
  const {cloud,calls}=harness([auth,{body:contents()},...startPublish('sha-1'),{body:{sha:blob}},...finishPublish]);
  assert.deepEqual(JSON.parse(JSON.stringify(await cloud.connect('test-token'))),draft);
  const result=await cloud.save({...draft,tiles:[draft.hero[0]],token:'private',_cloudPending:true});
  assert.equal(result.commit,'commit-2');
  assert.equal(result.draft.hero[0].src,asset);
  assert.equal(result.draft.tiles[0].src,asset);
  const [putBlob,tree,commit,ref]=calls.slice(5);
  assert.ok(putBlob.url.endsWith('/git/blobs'));
  assert.deepEqual(body(putBlob),{content:'AA==',encoding:'base64'});
  assert.equal(body(tree).base_tree,'base-tree');
  assert.deepEqual(body(tree).tree[1],{path:asset,mode:'100644',type:'blob',sha:blob});
  const written=JSON.parse(body(tree).tree[0].content);
  assert.equal(written.hero[0].src,asset);
  assert.equal(written.fields.name.zh,'曾赞');
  assert.equal('token' in written,false);
  assert.equal('_cloudPending' in written,false);
  assert.deepEqual(body(commit).parents,['parent']);
  assert.deepEqual(body(ref),{sha:'commit-2',force:false});
});

test('existing image references are not uploaded again, even when text changes', async()=>{
  const current={...draft,hero:[{src:asset}]};
  const {cloud,calls}=harness([auth,{body:contents('sha-1',current)},...startPublish('sha-1'),...finishPublish]);
  await cloud.connect('test-token');
  const result=await cloud.save({...current,_syncId:'next'});
  assert.equal(result.draft.hero[0].src,asset);
  assert.ok(!calls.some(c=>c.options.method==='POST'&&c.url.endsWith('/git/blobs')));
  assert.equal(body(calls[5]).tree.length,1);
});

test('an empty repository data file can be published using its existing branch',async()=>{
  const {cloud,calls}=harness([auth,{status:404,body:{}},...startPublish(null),...finishPublish]);
  assert.equal(await cloud.connect('test-token'),null);
  await cloud.save({...draft,hero:[]});
  assert.deepEqual(body(calls.at(-1)),{sha:'commit-2',force:false});
});

test('a changed portfolio or ref cannot be overwritten',async()=>{
  const first=harness([auth,{body:contents()},...startPublish('different-sha')]);
  await first.cloud.connect('test-token');
  await assert.rejects(first.cloud.save(draft),e=>e.code==='conflict');
  assert.ok(!first.calls.some(c=>c.options.method==='POST'));
  const second=harness([auth,{body:contents()},...startPublish('sha-1'),{body:{sha:blob}},...finishPublish.slice(0,2),{status:422,body:{}}]);
  await second.cloud.connect('test-token');
  await assert.rejects(second.cloud.save(draft),e=>e.code==='conflict');
  assert.equal(body(second.calls.at(-1)).force,false);
});

test('an unsuccessful blob upload cannot update the branch or publish the manifest',async()=>{
  const {cloud,calls}=harness([auth,{body:contents()},...startPublish('sha-1'),{status:500,body:{}}]);
  await cloud.connect('test-token');
  await assert.rejects(cloud.save(draft),e=>e.code==='save');
  assert.ok(!calls.some(c=>c.options.method==='PATCH'||c.url.endsWith('/git/trees')));
});

test('100 MB of active images is accepted and a byte beyond is rejected before uploads',async()=>{
  const huge='portfolio-images/'+'1'.repeat(40)+'-100000000.jpg';
  const current={...draft,hero:[{src:huge}],tiles:[{src:huge}]};
  const {cloud,calls}=harness([auth,{body:contents('sha-1',current)},...startPublish('sha-1'),...finishPublish]);
  await cloud.connect('test-token');
  await assert.rejects(cloud.save({...current,tiles:[...current.tiles,{src:asset}]}),e=>e.code==='size');
  assert.equal(calls.length,2);
  assert.equal((await cloud.save(current)).draft.hero[0].src,huge);
});
test('invalid authorization cannot open an editor session', async () => {
  const {cloud} = harness([{status: 401, body: {}}]);
  await assert.rejects(cloud.connect('test-only-token'), error => error.code === 'auth');
  assert.equal(cloud.connected, false);
});

test('large content is loaded through raw media type', async () => {
  const {cloud, calls} = harness([
    {body: {permissions: {push: true}}},
    {body: {sha: 'large-sha', encoding: 'none', content: ''}},
    {body: draft}
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(await cloud.connect('test-only-token'))), draft);
  assert.equal(calls[2].options.headers.Accept, 'application/vnd.github.raw+json');
  assert.ok(calls[2].url.endsWith('/git/blobs/large-sha'));
});

test('page and adapter JavaScript parse', () => {
  new vm.Script(source);
  const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
  new vm.Script(html.match(/<script>([\s\S]*?)<\/script>/)[1]);
  assert.ok(html.includes('<script src="github-sync.js?v=creator-capacity"></script>'));
  assert.ok(!html.includes("pw.value==='99999999'"));
});

test('matching published snapshot skips a second download of the images', async () => {
  const {cloud, calls} = harness([
    {body: {permissions: {push: true}}},
    {body: {sha: 'published-sha', encoding: 'none', content: ''}}
  ]);
  const result = await cloud.connect('test-only-token',{snapshot:{sha:Promise.resolve('published-sha'),draft}});
  assert.equal(result,draft);
  assert.equal(calls.length,2);
});

test('cancelled authorization does not start or retain a session', async () => {
  const {cloud,calls}=harness([]);
  const controller=new AbortController();
  controller.abort();
  await assert.rejects(cloud.connect('test-only-token',{signal:controller.signal}),error=>error.code==='cancelled');
  assert.equal(calls.length,0);
  assert.equal(cloud.connected,false);
});


test('Git blob IDs match Git for the exact bytes', async()=>{
  const {cloud}=harness([]);
  const bytes=Buffer.from('作品集\r\n','utf8');
  assert.equal(await cloud.hashBlob(bytes),gitHash(bytes));
  assert.equal(cloud.isPublishedImage(asset),true);
  assert.equal(cloud.isPublishedImage('../'+asset),false);
});

test('GitHub rate limits keep staged photos available for retry without committing partial work',async()=>{
  const secondImage={src:'data:image/png;base64,AQ=='};
  const secondBlob=gitHash(Buffer.from([1]));
  const {cloud,calls}=harness([auth,{body:contents()},...startPublish('sha-1'),{body:{sha:blob}},{status:403,body:{message:'secondary rate limit'}},...startPublish('sha-1'),{body:{sha:secondBlob}},...finishPublish]);
  await cloud.connect('test-token');
  const next={...draft,tiles:[secondImage]};
  await assert.rejects(cloud.save(next),e=>e.code==='rate');
  assert.ok(!calls.some(c=>c.options.method==='PATCH'));
  await cloud.save(next);
  assert.equal(calls.filter(c=>c.options.method==='POST'&&c.url.endsWith('/git/blobs')&&body(c).content==='AA==').length,1);
  assert.equal(calls.filter(c=>c.options.method==='PATCH').length,1);
});

test('published capacity matches the write budget without network access', async () => {
  const legacy = {src:'data:image/svg+xml;base64,PHN2Zy8+'};
  const png = {src:'data:image/png;base64,AA=='};
  const jpg = {src:'portfolio-images/'+'a'.repeat(40)+'-12.jpg'};
  const current = {...draft,hero:[png],tiles:[{src:asset},jpg,{}],brands:[{logo:legacy}],avatar:legacy};
  const {cloud,calls} = harness([]);
  assert.equal(await cloud.measurePublishedImages(),null);
  const measured = await cloud.measurePublishedImages(current);
  assert.equal(measured.bytes,25);
  assert.equal(measured.limit,100_000_000);
  assert.equal(calls.length,0);
  assert.equal((await cloud.measurePublishedImages({...draft,hero:[{src:'portfolio-images/'+'a'.repeat(40)+'-100000000.jpg'}]})).bytes,100_000_000);
  const over = {...draft,hero:[{src:'portfolio-images/'+'a'.repeat(40)+'-100000001.jpg'}]};
  assert.equal((await cloud.measurePublishedImages(over)).bytes,100_000_001);
  const sync = harness([auth,{body:contents()}]);
  await sync.cloud.connect('test-token');
  await assert.rejects(sync.cloud.save(over),e=>e.code==='size');
  assert.equal(sync.calls.length,2);
});
