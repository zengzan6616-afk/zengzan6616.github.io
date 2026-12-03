/* Repository-scoped credentials stay in memory and are never included in drafts. */
(function (root) {
  'use strict';
  const owner = 'zengzan6616-afk';
  const repository = 'zengzan6616.github.io';
  const branch = 'main';
  const path = 'portfolio-data.json';
  const api = `https://api.github.com/repos/${owner}/${repository}`;
  let token = '', sha = null, connected = false;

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
    const timer = setTimeout(cancel, options.method === 'PUT' ? 60000 : 20000);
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
      return {ok: response.ok, status: response.status, data: response.ok ? await response.json() : null};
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
  function encode(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    let binary = '';
    for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    return btoa(binary);
  }
  function decode(value) {
    const bytes = Uint8Array.from(atob(value.replace(/\s/g, '')), char => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  function checkRead(response, message) {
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
    return result.draft;
  }
  async function refresh(options = {}) {
    if (!connected) throw problem('auth', 'Connect before refreshing');
    const result = await loadForEditor(token, options);
    if (options.signal?.aborted) throw problem('cancelled', 'Connection cancelled');
    sha = result.sha;
    return result.draft;
  }
  async function save(draft) {
    if (!connected) throw problem('auth', 'Connect before publishing');
    if (!validDraft(draft)) throw problem('format', 'Invalid portfolio data');
    const publicDraft = Object.fromEntries(['version', 'updatedAt', '_syncId', 'fields', 'hero', 'categories', 'tiles', 'brands', 'avatar'].filter(key => key in draft).map(key => [key, draft[key]]));
    const content = encode(publicDraft);
    if (content.length > 36 * 1024 * 1024) throw problem('size', 'Portfolio images are too large');
    const response = await request(`${api}/contents/${path}`, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({message: 'Update portfolio content', branch, content, ...(sha ? {sha} : {})})
    });
    if (response.status === 409 || response.status === 422) throw problem('conflict', 'Another device changed this portfolio');
    if (response.status === 401 || response.status === 403) throw problem('auth', 'Token needs Contents read and write permission');
    if (!response.ok) throw problem('save', 'GitHub did not accept the update');
    const result = response.data;
    sha = result.content.sha;
    return result.commit.sha;
  }
  root.PortfolioCloud = Object.freeze({
    connect, save,
    refresh,
    disconnect() { token = ''; sha = null; connected = false; },
    get connected() { return connected; }
  });
})(globalThis);
