// oauth.js —— 真 OAuth：本地回环回调服务 + 授权码换 token + GitHub 设备码
// 主进程 require 它，ipc 只是薄薄一层包装。
const http = require('http');
const crypto = require('crypto');

// 默认用 Node 的 fetch；主进程可以换成 Electron 的 net.fetch（走系统代理，GitHub 才能通）
let _fetch = (...a) => globalThis.fetch(...a);
function setFetch(fn){ _fetch = fn; }

const OAUTH_PORT = 51789;
const OAUTH_CB = 'http://127.0.0.1:' + OAUTH_PORT + '/callback';

let _srv = null;
let _pending = null;

const OK_PAGE = '<!doctype html><meta charset="utf-8"><title>引脉 · 授权</title>' +
  '<body style="font-family:system-ui,sans-serif;text-align:center;padding:60px">' +
  '<h2>授权完成</h2><p>可以关掉这个页面，回到引脉。</p></body>';
function badPage(t){
  return '<!doctype html><meta charset="utf-8"><title>引脉 · 授权</title>' +
    '<body style="font-family:system-ui,sans-serif;text-align:center;padding:60px">' +
    '<h2>授权没成功</h2><p>' + String(t).replace(/</g, '&lt;') + '</p></body>';
}

function ensureServer(){
  return new Promise((resolve, reject) => {
    if (_srv) return resolve(_srv);
    const srv = http.createServer((req, res) => {
      let u;
      try { u = new URL(req.url, 'http://127.0.0.1:' + OAUTH_PORT); } catch (e) { res.writeHead(400); res.end(); return; }
      if (u.pathname !== '/callback') { res.writeHead(404); res.end('not found'); return; }
      const err = u.searchParams.get('error');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(err ? badPage(err + ' ' + (u.searchParams.get('error_description') || '')) : OK_PAGE);
      if (_pending) {
        const p = _pending; _pending = null;
        if (err) p.reject(new Error(u.searchParams.get('error_description') || err));
        else if (p.state && u.searchParams.get('state') !== p.state) p.reject(new Error('state 不匹配'));
        else if (!u.searchParams.get('code')) p.reject(new Error('回调里没有 code'));
        else p.resolve(u.searchParams.get('code'));
      }
    });
    srv.on('error', (e) => {
      if (e && e.code === 'EADDRINUSE') reject(new Error('回调端口 ' + OAUTH_PORT + ' 被占用（可能另一个引脉窗口还开着），把它关掉再试'));
      else reject(e);
    });
    srv.listen(OAUTH_PORT, '127.0.0.1', () => { _srv = srv; resolve(srv); });
  });
}

// 授权码流程：开浏览器 → 本地 /callback 收 code → POST 换 token
function _b64url(buf){ return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, ''); }
async function codeFlow(opts) {
  const { authorizeUrl, tokenUrl, clientId, clientSecret, scope, open, timeoutMs = 1200000 } = opts;
  await ensureServer();
  const state = crypto.randomBytes(12).toString('hex');
  const u = new URL(authorizeUrl);
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('redirect_uri', OAUTH_CB);
  u.searchParams.set('state', state);
  if (scope) u.searchParams.set('scope', scope);
  // 公共客户端（没有 client_secret，比如 ORCID 直接用 client_id）→ PKCE S256，令牌交换用 code_verifier 代替 secret
  let pkceVerifier = '';
  if (opts.pkce || (opts.pkce !== false && !clientSecret)) {
    pkceVerifier = _b64url(crypto.randomBytes(32));
    const chal = _b64url(crypto.createHash('sha256').update(pkceVerifier).digest());
    u.searchParams.set('code_challenge', chal);
    u.searchParams.set('code_challenge_method', 'S256');
  }

  const codeP = new Promise((resolve, reject) => {
    _pending = { resolve, reject, state };
    setTimeout(() => {
      if (_pending && _pending.state === state) { _pending = null; reject(new Error('授权超时')); }
    }, timeoutMs);
  });
  if (typeof open === 'function') open(u.toString());

  const code = await codeP;
  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: OAUTH_CB,
  });
  if (clientSecret) body.set('client_secret', clientSecret);
  if (pkceVerifier) body.set('code_verifier', pkceVerifier);
  const r = await _fetch(tokenUrl, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const txt = await r.text();
  try { return JSON.parse(txt); } catch (e) { return { error: 'bad_response', error_description: txt.slice(0, 200) }; }
}

async function orcidLogin({ clientId, clientSecret, open, authorizeUrl, tokenUrl }) {
  const j = await codeFlow({
    authorizeUrl: authorizeUrl || 'https://orcid.org/oauth/authorize',
    tokenUrl: tokenUrl || 'https://orcid.org/oauth/token',
    clientId, clientSecret, scope: '/authenticate', open,
  });
  if (!j || !j.access_token) {
    return { ok: false, error: (j && (j.error_description || j.error)) || JSON.stringify(j).slice(0, 200) };
  }
  let nm = (j.name || '').trim();
  if (!nm) {
    // token 响应里没带名字（记录非公开）→ 用 ORCID 公开 API 取姓名
    try {
      const pr = await _fetch('https://pub.orcid.org/v3.0/' + j.orcid + '/person', { headers: { Accept: 'application/json' } });
      const pj = await pr.json();
      const g = pj && pj.name && pj.name['given-names'] && pj.name['given-names'].value;
      const f = pj && pj.name && pj.name['family-name'] && pj.name['family-name'].value;
      nm = [g, f].filter(Boolean).join(' ').trim();
    } catch (e) {}
  }
  return { ok: true, orcid: j.orcid, name: nm };
}

async function ghUser(token) {
  const ur = await _fetch('https://api.github.com/user', {
    headers: { Authorization: 'Bearer ' + token, 'User-Agent': 'yinmai-desktop', Accept: 'application/vnd.github+json' },
  });
  const u = await ur.json();
  if (!u || !u.login) throw new Error('取 GitHub 用户信息失败');
  return { login: u.login, name: u.name || '' };
}

async function githubLogin({ clientId, clientSecret, open, authorizeUrl, tokenUrl, userUrl }) {
  const j = await codeFlow({
    authorizeUrl: authorizeUrl || 'https://github.com/login/oauth/authorize',
    tokenUrl: tokenUrl || 'https://github.com/login/oauth/access_token',
    clientId, clientSecret, scope: 'read:user', open,
  });
  if (!j || !j.access_token) {
    return { ok: false, error: (j && (j.error_description || j.error)) || JSON.stringify(j).slice(0, 200) };
  }
  const u = userUrl ? (await (await _fetch(userUrl, { headers: { Authorization: 'Bearer ' + j.access_token, 'User-Agent': 'yinmai' } })).json())
                    : await ghUser(j.access_token);
  if (!u || !u.login) return { ok: false, error: '取 GitHub 用户信息失败' };
  return { ok: true, login: u.login, name: u.name || '' };
}

async function githubDeviceStart({ clientId, deviceUrl, scope }) {
  const r = await _fetch(deviceUrl || 'https://github.com/login/device/code', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, scope: scope || 'read:user' }),
  });
  return await r.json();
}

async function githubDevicePoll({ clientId, deviceCode, tokenUrl, userUrl }) {
  const r = await _fetch(tokenUrl || 'https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      device_code: deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    }),
  });
  const j = await r.json();
  if (j.error === 'authorization_pending' || j.error === 'slow_down') return { pending: true };
  if (j.access_token) {
    const u = userUrl
      ? await (await _fetch(userUrl, { headers: { Authorization: 'Bearer ' + j.access_token, 'User-Agent': 'yinmai' } })).json()
      : await ghUser(j.access_token);
    return { ok: true, login: u.login, name: u.name || '' };
  }
  return { ok: false, error: j.error_description || j.error || 'unknown' };
}

module.exports = { OAUTH_PORT, OAUTH_CB, ensureServer, orcidLogin, githubLogin, githubDeviceStart, githubDevicePoll, setFetch };
