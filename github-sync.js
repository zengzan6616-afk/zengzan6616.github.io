/* Repository-scoped credentials stay in memory and are never included in drafts. */
(function (root) {
  'use strict';
  const owner = 'zengzan6616-afk';
  const repository = 'zengzan6616.github.io';
  const branch = 'main';
  const path = 'portfolio-data.json';
  const api = `https://api.github.com/repos/${owner}/${repository}`;
  const publicURL = `https://raw.githubusercontent.com/${owner}/${repository}/refs/heads/${branch}/${path}`;
  let token = '', sha = null, connected = false;

  function validDraft(value) {
    return value?.version === 1 && ['hero', 'categories', 'tiles', 'brands'].every(key => Array.isArray(value[key]));
  }
  function problem(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }
  async function request(url, options = {}, authenticated = false) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      return await fetch(url, {
        ...options,
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          ...(url.startsWith('https://api.github.com/') ? {Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'} : {}),
          ...options.headers,
          ...(authenticated ? {Authorization: `Bearer ${token}`} : {})
        }
      });
    } finally { clearTimeout(timer); }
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
  async function loadForEditor() {
    const response = await request(`${api}/contents/${path}?ref=${branch}`, {}, true);
    if (response.status === 404) { sha = null; return null; }
    if (!response.ok) throw problem('read', 'Cannot read repository content');
    const file = await response.json();
    let draft;
    if (file.encoding === 'base64') draft = decode(file.content);
    else {
      const raw = await request(`${api}/contents/${path}?ref=${branch}`, {headers: {Accept: 'application/vnd.github.raw+json'}}, true);
      if (!raw.ok) throw problem('read', 'Cannot read portfolio data');
      draft = await raw.json();
    }
    if (!validDraft(draft)) throw problem('format', 'Invalid portfolio data');
    sha = file.sha;
    return draft;
  }
  async function readPublic() {
    const response = await request(`${publicURL}?v=${Date.now()}`, {headers: {Accept: 'application/json'}});
    if (response.status === 404) return null;
    if (!response.ok) throw problem('read', 'Cannot load published content');
    const draft = await response.json();
    if (!validDraft(draft)) throw problem('format', 'Invalid portfolio data');
    return draft;
  }
  async function connect(value) {
    token = String(value || '').trim(); connected = false;
    if (!token) throw problem('auth', 'Authorization is required');
    try {
      const response = await request(api, {}, true);
      if (!response.ok) throw problem('auth', 'Check repository access and token expiration');
      const repositoryInfo = await response.json();
      if (!repositoryInfo.permissions?.push) throw problem('auth', 'Repository write access is required');
      const draft = await loadForEditor();
      connected = true;
      return draft;
    } catch (error) { token = ''; sha = null; throw error; }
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
    }, true);
    if (response.status === 409 || response.status === 422) throw problem('conflict', 'Another device changed this portfolio');
    if (response.status === 401 || response.status === 403) throw problem('auth', 'Token needs Contents read and write permission');
    if (!response.ok) throw problem('save', 'GitHub did not accept the update');
    const result = await response.json();
    sha = result.content.sha;
    return result.commit.sha;
  }
  root.PortfolioCloud = Object.freeze({
    readPublic, connect, save,
    refresh: loadForEditor,
    disconnect() { token = ''; sha = null; connected = false; },
    get connected() { return connected; }
  });
})(globalThis);
