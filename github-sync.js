/* Repository-scoped credentials stay in memory and are never included in drafts. */
(function (root) {
  'use strict';
  const owner = 'zengzan6616-afk';
  const repository = 'zengzan6616.github.io';
  const branch = root.location?.hostname?.endsWith('.zengzan6616-github-io.pages.dev') ? 'testing' : 'main';
  const path = 'portfolio-data.json';
  const api = `https://api.github.com/repos/${owner}/${repository}`;
  const imageBudget = 100_000_000;
  const assetPath = /^portfolio-images\/[a-f0-9]{40}-([1-9]\d{0,8})\.(jpg|png|gif|webp|avif|bmp|apng|ico)$/;
  const imageTypes = new Map([
    ['jpeg','jpg'], ['jpg','jpg'], ['png','png'], ['gif','gif'], ['webp','webp'],
    ['avif','avif'], ['bmp','bmp'], ['apng','apng'], ['x-icon','ico'], ['vnd.microsoft.icon','ico']
  ]);
  let token = '', sha = null, connected = false, publishedAssets = new Set();
  let publishedDraft = null, publishedMeasurement = null;
  const stagedBlobs = new Set();
  let lastMutationAt = 0;

  function validDraft(value) {
    return value?.version === 1 && ['hero', 'categories', 'tiles', 'brands'].every(key => Array.isArray(value[key]));
  }
  function problem(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }
  async function request(url, options = {}, credential = token, signal) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) throw problem('cancelled', 'Connection cancelled');
    signal?.addEventListener('abort', cancel, {once: true});
    const timer = setTimeout(cancel, options.method ? 60000 : 20000);
    try {
      const response = await fetch(url, {
        ...options, cache: 'no-store', signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...options.headers,
          Authorization: `Bearer ${credential}`
        }
      });
      const data = response.ok ? await response.json() : null;
      const refusal = response.status === 403 ? await response.json().catch(() => null) : null;
      const rateLimited = !response.ok && (response.status === 429 || Boolean(response.headers.get('retry-after')) || response.headers.get('x-ratelimit-remaining') === '0' || /rate limit|abuse detection/i.test(refusal?.message || ''));
      return {ok: response.ok, status: response.status, rateLimited, data};
    } catch (error) {
      if (signal?.aborted) throw problem('cancelled', 'Connection cancelled');
      if (controller.signal.aborted) throw problem('timeout', 'GitHub request timed out');
      if (error instanceof SyntaxError) throw problem('format', 'Invalid GitHub response');
      throw problem('network', 'Cannot reach GitHub');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  }
  function base64Bytes(value) {
    return Uint8Array.from(atob(value), char => char.charCodeAt(0));
  }
  function decode(value) {
    return JSON.parse(new TextDecoder().decode(base64Bytes(value.replace(/\s/g, ''))));
  }
  async function hashBlob(bytes) {
    const prefix = new TextEncoder().encode('blob '+bytes.byteLength+'\0');
    const payload = new Uint8Array(prefix.byteLength + bytes.byteLength);
    payload.set(prefix);
    payload.set(bytes, prefix.byteLength);
    const digest = await root.crypto.subtle.digest('SHA-1', payload);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  function imagesIn(draft) {
    return draft ? [...draft.hero, ...draft.tiles, ...draft.brands.map(brand => brand.logo), draft.avatar] : [];
  }
  function readPublishedAssets(draft) {
    return new Set(imagesIn(draft).map(card => card?.src).filter(source => assetPath.test(source)));
  }
  function rememberPublished(draft) {
    publishedDraft = draft;
    publishedMeasurement = null;
    publishedAssets = readPublishedAssets(draft);
  }
  function checkRead(response, message) {
    if (response.rateLimited) throw problem('rate', 'GitHub temporarily limited requests');
    if (response.status === 401 || response.status === 403) throw problem('auth', 'Check repository access and token expiration');
    if (!response.ok) throw problem('read', message);
  }
  async function loadForEditor(credential, {snapshot, signal, onRead} = {}) {
    const response = await request(`${api}/contents/${path}?ref=${branch}`, {headers: {Accept: 'application/vnd.github.object+json'}}, credential, signal);
    if (response.status === 404) return {sha: null, draft: null};
    checkRead(response, 'Cannot read repository content');
    const file = response.data;
    let draft;
    if (file.sha && file.sha === await snapshot?.sha) draft = snapshot.draft;
    else if (file.encoding === 'base64') draft = decode(file.content);
    else {
      onRead?.();
      const raw = await request(`${api}/git/blobs/${encodeURIComponent(file.sha)}`, {headers: {Accept: 'application/vnd.github.raw+json'}}, credential, signal);
      checkRead(raw, 'Cannot read portfolio data');
      draft = raw.data;
    }
    if (!validDraft(draft)) throw problem('format', 'Invalid portfolio data');
    return {sha: file.sha, draft};
  }
  async function connect(value, options = {}) {
    const credential = String(value || '').trim();
    if (!credential) throw problem('auth', 'Authorization is required');
    const response = await request(api, {}, credential, options.signal);
    checkRead(response, 'Cannot read repository settings');
    if (!response.data.permissions?.push) throw problem('auth', 'Repository write access is required');
    const result = await loadForEditor(credential, options);
    if (options.signal?.aborted) throw problem('cancelled', 'Connection cancelled');
    token = credential;
    sha = result.sha;
    connected = true;
    rememberPublished(result.draft);
    return result.draft;
  }
  async function refresh(options = {}) {
    if (!connected) throw problem('auth', 'Connect before refreshing');
    const result = await loadForEditor(token, options);
    if (options.signal?.aborted) throw problem('cancelled', 'Connection cancelled');
    sha = result.sha;
    rememberPublished(result.draft);
    return result.draft;
  }
  async function prepareImages(draft, {measureOnly = false} = {}) {
    const used = new Set(), assets = new Map();
    let total = 0;
    function countBytes(bytes) {
      total += bytes;
      if (!measureOnly && total > imageBudget) throw problem('size', 'Portfolio images exceed 100 MB');
    }
    function countAsset(source, bytes) {
      if (used.has(source)) return;
      used.add(source);
      countBytes(bytes);
    }
    async function prepareCard(card) {
      if (!card?.src) return card;
      const existing = assetPath.exec(card.src);
      if (existing) {
        countAsset(card.src, Number(existing[1]));
        return card;
      }
      const image = /^data:image\/([a-z0-9.+-]+);base64,([a-z0-9+/=]+)$/i.exec(card.src);
      if (!image) throw problem('format', 'Unsupported image source');
      const [, mediaType, content] = image;
      const padding = content.endsWith('==') ? 2 : content.endsWith('=') ? 1 : 0;
      const bytes = content.length * .75 - padding;
      if (bytes <= 0 || bytes % 1 !== 0) throw problem('format', 'Invalid image data');
      if (!measureOnly && bytes > imageBudget) throw problem('size', 'Portfolio images exceed 100 MB');
      const extension = imageTypes.get(mediaType.toLowerCase());
      if (!extension) {
        // Keep legacy formats embedded so they do not become active documents on the public site.
        countBytes(bytes);
        return card;
      }
      const blob = await hashBlob(base64Bytes(content));
      const source = `portfolio-images/${blob}-${bytes}.${extension}`;
      countAsset(source, bytes);
      if (!measureOnly && !publishedAssets.has(source)) assets.set(source, {blob, content});
      return {...card, src: source};
    }
    const output = {...draft, hero: [], tiles: [], brands: []};
    for (const card of draft.hero) output.hero.push(await prepareCard(card));
    for (const card of draft.tiles) output.tiles.push(await prepareCard(card));
    for (const brand of draft.brands) output.brands.push({...brand, logo: await prepareCard(brand.logo)});
    if (Object.hasOwn(draft, 'avatar')) output.avatar = await prepareCard(draft.avatar);
    return {draft: output, assets, total};
  }
  async function writeGit(route, method, body) {
    const delay = 1000 - (Date.now() - lastMutationAt);
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    lastMutationAt = Date.now();
    const response = await request(`${api}${route}`, {
      method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)
    });
    if (response.rateLimited) throw problem('rate', 'GitHub temporarily limited uploads');
    if (response.status === 401 || response.status === 403) throw problem('auth', 'Token needs Contents read and write permission');
    if (method === 'PATCH' && (response.status === 409 || response.status === 422)) throw problem('conflict', 'The branch changed during publication');
    if (response.status === 413) throw problem('file-size', 'GitHub rejected a file because it was too large');
    if (!response.ok) throw problem('save', 'GitHub did not accept the update');
    return response.data;
  }
  async function uploadBlobs(assets, onProgress) {
    const blobs = new Map();
    for (const {blob, content} of assets.values()) {
      if (!stagedBlobs.has(blob)) blobs.set(blob, content);
    }
    let uploaded = 0;
    if (blobs.size) onProgress?.(uploaded, blobs.size);
    for (const [blob, content] of blobs) {
      const result = await writeGit('/git/blobs', 'POST', {content, encoding: 'base64'});
      if (result.sha !== blob) throw problem('save', 'GitHub returned an unexpected image ID');
      stagedBlobs.add(blob);
      onProgress?.(++uploaded, blobs.size);
    }
  }
  async function save(draft, {onProgress} = {}) {
    if (!connected) throw problem('auth', 'Connect before publishing');
    if (!validDraft(draft)) throw problem('format', 'Invalid portfolio data');
    const publicDraft = Object.fromEntries(['version', 'updatedAt', '_syncId', 'fields', 'hero', 'categories', 'tiles', 'brands', 'avatar'].filter(key => key in draft).map(key => [key, draft[key]]));
    const prepared = await prepareImages(publicDraft);
    const manifest = JSON.stringify(prepared.draft);
    const bytes = new TextEncoder().encode(manifest);
    if (bytes.byteLength > 5_000_000) throw problem('file-size', 'Portfolio text or legacy inline images are too large');
    const nextSHA = await hashBlob(bytes);

    const branchRef = await request(`${api}/git/ref/heads/${branch}`);
    checkRead(branchRef, 'Cannot read the publication branch');
    const parent = branchRef.data.object.sha;
    const [existing, baseCommit] = await Promise.all([
      request(`${api}/contents/${path}?ref=${parent}`, {headers: {Accept: 'application/vnd.github.object+json'}}),
      request(`${api}/git/commits/${parent}`)
    ]);
    if (existing.status !== 404) checkRead(existing, 'Cannot verify the latest portfolio version');
    if ((existing.data?.sha??null) !== sha) throw problem('conflict', 'Another device changed this portfolio');
    checkRead(baseCommit, 'Cannot read the publication base');
    await uploadBlobs(prepared.assets, onProgress);
    const tree = [{path, mode: '100644', type: 'blob', content: manifest}];
    for (const [asset, {blob}] of prepared.assets) tree.push({path: asset, mode: '100644', type: 'blob', sha: blob});
    const nextTree = await writeGit('/git/trees', 'POST', {base_tree: baseCommit.data.tree.sha, tree});
    const commit = await writeGit('/git/commits', 'POST', {message: 'Update portfolio content', tree: nextTree.sha, parents: [parent]});
    await writeGit(`/git/refs/heads/${branch}`, 'PATCH', {sha: commit.sha, force: false});
    sha = nextSHA;
    rememberPublished(prepared.draft);
    publishedMeasurement = Promise.resolve({bytes: prepared.total, limit: imageBudget});
    stagedBlobs.clear();
    return {commit: commit.sha, draft: prepared.draft};
  }
  async function measurePublishedImages(draft = publishedDraft) {
    if (!validDraft(draft)) return null;
    const measure = () => prepareImages(draft, {measureOnly: true})
      .then(({total}) => ({bytes: total, limit: imageBudget}));
    if (draft !== publishedDraft) return measure();
    return publishedMeasurement ??= measure();
  }
  root.PortfolioCloud = Object.freeze({
    connect, save, refresh, hashBlob, measurePublishedImages,
    isPublishedImage(source) { return assetPath.test(source); },
    disconnect() { token = ''; sha = null; connected = false; rememberPublished(null); stagedBlobs.clear(); },
    get connected() { return connected; }
  });
})(globalThis);
