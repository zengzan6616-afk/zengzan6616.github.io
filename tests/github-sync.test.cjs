const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'github-sync.js'), 'utf8');
const draft = {version: 1, updatedAt: 123, _syncId: 'revision-1', fields: {name: {zh: '曾赞', en: 'Zengzan'}}, hero: [{src: 'data:image/png;base64,AA=='}], categories: [], tiles: [], brands: []};
const contents = (sha = 'sha-1', value = draft) => ({sha, encoding: 'base64', content: Buffer.from(JSON.stringify(value)).toString('base64')});
function harness(replies) {
  const calls = [];
  const context = vm.createContext({
    TextEncoder, TextDecoder, Uint8Array, AbortController, setTimeout, clearTimeout,
    btoa, atob,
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

test('authenticated Unicode/image round trip and exact SHA write', async () => {
  const {cloud, calls} = harness([
    {body: {permissions: {push: true}}}, {body: contents()},
    {body: {content: {sha: 'sha-2'}, commit: {sha: 'commit-2'}}}
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(await cloud.connect('test-only-token'))), draft);
  assert.equal(await cloud.save({...draft, token: 'must-not-publish', _cloudPending: true}), 'commit-2');
  const put = calls[2];
  assert.equal(put.options.method, 'PUT');
  const body = JSON.parse(put.options.body);
  assert.equal(body.sha, 'sha-1');
  assert.equal(body.branch, 'main');
  const uploaded = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
  assert.deepEqual(uploaded, draft);
  assert.ok(!put.options.body.includes('test-only-token'));
  assert.ok(!JSON.stringify(uploaded).includes('must-not-publish'));
  cloud.disconnect();
  assert.equal(cloud.connected, false);
  await assert.rejects(cloud.save(draft), error => error.code === 'auth');
});

test('first publication creates a file without an existing SHA', async () => {
  const {cloud, calls} = harness([
    {body: {permissions: {push: true}}}, {status: 404, body: {}},
    {body: {content: {sha: 'first-sha'}, commit: {sha: 'first-commit'}}}
  ]);
  assert.equal(await cloud.connect('test-only-token'), null);
  await cloud.save(draft);
  assert.equal('sha' in JSON.parse(calls[2].options.body), false);
});

test('a concurrent write is rejected instead of automatically overwriting', async () => {
  const {cloud, calls} = harness([
    {body: {permissions: {push: true}}}, {body: contents()},
    {status: 409, body: {message: 'SHA changed'}}
  ]);
  await cloud.connect('test-only-token');
  await assert.rejects(cloud.save(draft), error => error.code === 'conflict');
  assert.equal(calls.length, 3);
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
  assert.ok(html.includes('<script src="github-sync.js?v=creator-connection"></script>'));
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

test('public snapshot hashes the exact Git blob bytes', async () => {
  const {createHash,webcrypto}=require('node:crypto');
  const html=fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
  const script=html.slice(html.indexOf('async function gitBlobSHA('),html.indexOf('async function readPublishedPortfolio('));
  const hash=vm.runInNewContext(script+';gitBlobSHA',{crypto:webcrypto,TextEncoder,Uint8Array});
  const bytes=Buffer.from('作品集\r\n','utf8');
  const expected=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(await hash(bytes),expected);
});
