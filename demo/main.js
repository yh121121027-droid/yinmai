const { app, BrowserWindow, Menu, shell, ipcMain, net, dialog, session, safeStorage } = require('electron');
const oauth = require('./oauth');
// 让 OAuth 的 HTTP 走 Chromium 网络栈（会用系统代理，GitHub 才连得上）
try { oauth.setFetch((u, opt) => net.fetch(u, opt)); } catch (e) {}
const { spawnSync } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const _gotLock = app.requestSingleInstanceLock();
if (!_gotLock) app.quit();
app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0];
  if (w) { if (w.isMinimized()) w.restore(); w.show(); w.focus(); }
});

app.commandLine.appendSwitch('enable-precise-memory-info');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

function createWindow() {
  const win = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1000,
    minHeight: 620,
    title: '引脉 · 文献关系图谱 Demo',
    backgroundColor: '#ffffff',
    show: false,
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, experimentalFeatures: false, devTools: !!process.env.YM_DEV, preload: path.join(__dirname, 'preload.js') },
  });

  // 生产态屏蔽开发者工具快捷键
  win.webContents.on('before-input-event', (ev, input) => {
    if (input.type !== 'keyDown') return;
    const k = String(input.key || '').toLowerCase();
    if (k === 'f12' || (input.control && input.shift && (k === 'i' || k === 'j' || k === 'c')) || (input.control && k === 'u')) ev.preventDefault();
  });
  win.once('ready-to-show', () => { win.show(); });
  win.loadFile(path.join(__dirname, 'index.html'));

  // 禁止页面被导航到外部（外链一律走系统浏览器）
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win.webContents.getURL()) {
      e.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  // 外链用系统浏览器打开
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) { shell.openExternal(url); }
    return { action: 'deny' };
  });

  // 可选：自检脚本（YM_EVAL=js 或 YM_EVAL_FILE=文件 时，加载 2.5 秒后执行并打印结果；无 YM_SHOT 则退出）
  const evalSrc = process.env.YM_EVAL
    || (process.env.YM_EVAL_FILE ? fs.readFileSync(path.resolve(process.env.YM_EVAL_FILE), 'utf8') : null);
  if (evalSrc) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const r = await win.webContents.executeJavaScript(evalSrc);
          console.log('EVAL_RESULT ' + JSON.stringify(r));
        } catch (e) {
          console.log('EVAL_FAIL ' + String(e));
        }
        if (!process.env.YM_SHOT) app.quit();
      }, 2500);
    });
  }

  // 可选：截图自检（YM_SHOT=路径 时，加载 4 秒后截图并退出）
  if (process.env.YM_SHOT) {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        try {
          const img = await win.webContents.capturePage();
          console.log('shot info', img.isEmpty(), JSON.stringify(img.getSize()), 'visible', win.isVisible());
          fs.writeFileSync(process.env.YM_SHOT, img.toPNG());
          console.log('shot saved', process.env.YM_SHOT);
        } catch (e) {
          console.log('shot fail', e);
        }
        app.quit();
      }, parseInt(process.env.YM_SHOT_AT || '4000', 10));
    });
  }
}


// ---------- OAuth（真授权：浏览器 + 本地回环回调） ----------
const _open = (url) => { if (!/^https?:/i.test(url || '')) return; if (!process.env.YM_NO_BROWSER) shell.openExternal(url); };
// 站内登录窗：授权页直接在引脉里打开（持久化会话分区，下次少输一次）；用户在里面输 GitHub / ORCID 账号密码即可
function _authWin(url) {
  try {
    const { BrowserWindow } = require('electron');
    const win = new BrowserWindow({
      width: 520, height: 760, autoHideMenuBar: true, title: '引脉 · 登录授权',
      webPreferences: { partition: 'persist:yinmai-auth', sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    try { win.setMenuBarVisibility(false); } catch (e) {}
    try {
      win.webContents.setWindowOpenHandler(({ url: u2 }) => {
        try { if (/^https?:/i.test(u2)) win.loadURL(u2); } catch (e) {}
        return { action: 'deny' };
      });
    } catch (e) {}
    win.loadURL(url);
    return win;
  } catch (e) { _open(url); return null; }
}
ipcMain.handle('oauth:orcid', async (_e, { clientId, clientSecret, embedded }) => {
  let win = null;
  const open = embedded ? (u) => { win = _authWin(u); } : _open;
  try { return await oauth.orcidLogin({ clientId, clientSecret, open }); }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  finally { try { if (win && !win.isDestroyed()) win.destroy(); } catch (e) {} }
});
ipcMain.handle('oauth:github', async (_e, { clientId, clientSecret, embedded }) => {
  let win = null;
  const open = embedded ? (u) => { win = _authWin(u); } : _open;
  try { return await oauth.githubLogin({ clientId, clientSecret, open }); }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  finally { try { if (win && !win.isDestroyed()) win.destroy(); } catch (e) {} }
});
ipcMain.handle('oauth:github_device_start', async (_e, { clientId }) => {
  try { return await oauth.githubDeviceStart({ clientId }); }
  catch (e) { return { error: 'request_failed', error_description: String((e && e.message) || e) }; }
});
ipcMain.handle('oauth:github_device_poll', async (_e, { clientId, deviceCode }) => {
  try { return await oauth.githubDevicePoll({ clientId, deviceCode }); }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});
ipcMain.handle('oauth:open', (_e, url) => { _open(url); return true; });


// ---------- 原生认证核心：C (PBKDF2) + Fortran (RC4 加密流) ----------
function nativeExe(){
  let p = path.join(__dirname, 'native', 'ym_auth.exe');
  if (p.indexOf('app.asar') >= 0) p = p.replace('app.asar', 'app.asar.unpacked');
  return p;
}
function runNative(args, input){
  const ob = { encoding: 'utf8', timeout: 20000, windowsHide: true };
  if (input !== undefined) ob.input = String(input);
  const r = spawnSync(nativeExe(), args, ob);
  return { code: r.status, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
let _devKey = null;
function devKey(){
  if (_devKey) return _devKey;
  const f = path.join(app.getPath('userData'), 'ykey.txt');
  try { const k = fs.readFileSync(f, 'utf8').trim(); if (k.length >= 16) { _devKey = k; return k; } } catch (e) {}
  _devKey = crypto.randomBytes(16).toString('hex');
  try { fs.writeFileSync(f, _devKey); } catch (e) {}
  return _devKey;
}
ipcMain.handle('auth:hash', (_e, { pw, salt }) => {
  const r = runNative(['hash', '-', String(salt || ''), '120000'], String(pw || '') + '\n');
  if (r.code !== 0) return { ok: false, error: r.err || ('exit ' + r.code) };
  return { ok: true, hash: r.out };
});
ipcMain.handle('auth:verify', (_e, { pw, salt, hash }) => {
  const r = runNative(['verify', '-', String(salt || ''), String(hash || ''), '120000'], String(pw || '') + '\n');
  return { ok: r.code === 0 };
});
// 落盘加密：优先系统钥匙串/DPAPI（Electron safeStorage），不可用时退回原生 RC4 流
function sealStr(txt){
  const t = String(txt == null ? '' : txt);
  try { if (safeStorage.isEncryptionAvailable()) return 'S2' + safeStorage.encryptString(t).toString('base64'); } catch (e) {}
  // safeStorage 不可用：用 AES-256-GCM（带认证标签），不再回退到 RC4
  try {
    const key = crypto.createHash('sha256').update(String(devKey())).digest();
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const ct = Buffer.concat([c.update(t, 'utf8'), c.final()]);
    return 'S3' + Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
  } catch (e) { return ''; }
}
function openStr(hex){
  const s = String(hex || '');
  if (s.slice(0, 2) === 'S2') {
    try { return safeStorage.decryptString(Buffer.from(s.slice(2), 'base64')); } catch (e) { return ''; }
  }
  if (s.slice(0, 2) === 'S3') {
    try {
      const raw = Buffer.from(s.slice(2), 'base64');
      const key = crypto.createHash('sha256').update(String(devKey())).digest();
      const d = crypto.createDecipheriv('aes-256-gcm', key, raw.slice(0, 12));
      d.setAuthTag(raw.slice(12, 28));
      return Buffer.concat([d.update(raw.slice(28)), d.final()]).toString('utf8');
    } catch (e) { return ''; }
  }
  // 老数据（无前缀的 RC4 hex）：原生 open，密钥与密文走 stdin，不出现在命令行里
  const r = runNative(['open', '-', '-'], String(devKey()) + '\n' + s);
  return r.code === 0 ? r.out : '';
}
ipcMain.on('auth:seal', (e, txt) => { e.returnValue = sealStr(txt); });
ipcMain.on('auth:open', (e, hex) => { e.returnValue = openStr(hex); });

// ---------- oauth.json 配置（放到安装目录 / %APPDATA%\yinmai-demo / 程序目录 均可） ----------
ipcMain.handle('oauth:config', () => {
  const cands = [
    path.join(app.getPath('userData'), 'oauth.json'),
    path.join(path.dirname(app.getPath('exe')), 'oauth.json'),
    path.join(__dirname, 'oauth.json'),
  ];
  for (const f of cands) {
    try { if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {}
  }
  return null;
});

// ---------- 保存文件（导出参考文献等） ----------
ipcMain.handle('file:save', async (_e, payload) => {
  try {
    const p = payload || {};
    const opts = { defaultPath: p.name || 'export.txt', filters: p.filters || undefined };
    const win = BrowserWindow.getFocusedWindow();
    const r = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts);
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(r.filePath, String(p.text || ''), 'utf8');
    return { ok: true, path: r.filePath };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
});

// ---------- 联网下载缓存（自动存本地：userData/oa_cache.json） ----------
const _oaCachePath = () => path.join(app.getPath('userData'), 'oa_cache.json');
ipcMain.handle('oacache:load', async () => {
  try { return JSON.parse(fs.readFileSync(_oaCachePath(), 'utf8')); } catch (e) { return {}; }
});
ipcMain.handle('oacache:save', async (_e, obj) => {
  try {
    const p = _oaCachePath();
    fs.writeFileSync(p + '.tmp', JSON.stringify(obj || {}));
    fs.renameSync(p + '.tmp', p);
    return true;
  } catch (e) { return false; }
});
ipcMain.handle('oacache:clear', async () => {
  try { fs.unlinkSync(_oaCachePath()); return true; } catch (e) { return false; }
});

// ---------- 全文翻译缓存（落盘：userData/tr_cache.json，长文断点续翻） ----------
const _trCachePath = () => path.join(app.getPath('userData'), 'tr_cache.json');
let _trCacheBuf = null, _trCacheFlushT = 0;
function _trCacheFlush() {
  if (!_trCacheBuf) return;
  try {
    const p = _trCachePath();
    fs.writeFileSync(p + '.tmp', JSON.stringify(_trCacheBuf));
    fs.renameSync(p + '.tmp', p);
  } catch (e) {}
}
ipcMain.handle('trcache:load', async () => {
  try {
    const j = JSON.parse(fs.readFileSync(_trCachePath(), 'utf8'));
    _trCacheBuf = (j && typeof j === 'object') ? j : {};
    return { ok: true, data: _trCacheBuf };
  } catch (e) { _trCacheBuf = {}; return { ok: true, data: {} }; }
});
ipcMain.handle('trcache:put', async (_e, items) => {
  try {
    if (!_trCacheBuf) _trCacheBuf = {};
    const o = items || {};
    for (const k of Object.keys(o)) _trCacheBuf[k] = { v: String(o[k].v || ''), at: o[k].at || Date.now() };
    if (!_trCacheFlushT) _trCacheFlushT = setTimeout(() => { _trCacheFlushT = 0; _trCacheFlush(); }, 1500);
    return { ok: true, n: Object.keys(_trCacheBuf).length };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});
ipcMain.handle('trcache:clear', async () => {
  try { _trCacheBuf = {}; fs.unlinkSync(_trCachePath()); return true; } catch (e) { return false; }
});

// ---------- 免费下载全文 PDF 到本地（Downloads/引脉文献） ----------
ipcMain.handle('file:download', async (_e, payload) => {
  try {
    const p = payload || {};
    const url = String(p.url || '');
    if (!/^https?:\/\//i.test(url)) return { ok: false, error: '链接不对' };
    if (!_urlOk(url)) return { ok: false, error: '只允许公网 http(s) 链接' };
    const dir = path.join(app.getPath('downloads'), '引脉文献');
    fs.mkdirSync(dir, { recursive: true });
    let fn = String(p.name || 'paper.pdf').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').slice(0, 110);
    if (!/\.pdf$/i.test(fn)) fn += '.pdf';
    let fp = path.join(dir, fn), k = 1;
    while (fs.existsSync(fp) && k < 500) { fp = path.join(dir, fn.replace(/\.pdf$/i, '') + '_' + (++k) + '.pdf'); }
    if (fs.existsSync(fp)) fp = path.join(dir, fn.replace(/\.pdf$/i, '') + '_' + Date.now().toString(36) + '.pdf');
    const res = await _fetchT(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', 'Accept': 'application/pdf,*/*' } }, 60000);
    if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
    if (!_urlOk(res.url || url)) return { ok: false, error: '跳到内网地址了，已拒绝' };
    const cl = Number(res.headers.get('content-length') || 0) || 0;
    if (cl > 80 * 1024 * 1024) return { ok: false, error: '文件太大（>80MB）' };
    let buf;
    if (res.body && typeof res.body.getReader === 'function') {
      const rd = res.body.getReader(); const ch = []; let got = 0;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        if (value && value.length) {
          got += value.length;
          if (got > 80 * 1024 * 1024) { try { await rd.cancel(); } catch (e) {} return { ok: false, error: '文件太大（>80MB）' }; }
          ch.push(Buffer.from(value));
        }
      }
      buf = Buffer.concat(ch);
    } else {
      buf = Buffer.from(await res.arrayBuffer());
    }
    if (buf.length > 80 * 1024 * 1024) return { ok: false, error: '文件太大（>80MB）' };
    if (buf.slice(0, 5).toString() !== '%PDF-') return { ok: false, error: '返回的不是 PDF（出版商拦了/是网页），可点 DOI 链接手动下' };
    fs.writeFileSync(fp, buf);
    return { ok: true, path: fp, bytes: buf.length };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});
ipcMain.handle('file:reveal', (_e, p) => { try { shell.showItemInFolder(String(p)); return true; } catch (e) { return false; } });

// ---------- 左侧 PDF 预览取字节 ----------
// 译文 PDF「另存到…」：让用户自选保存位置（默认给出原文件名）
ipcMain.handle('file:savepdfas', async (_e, payload) => {
  try {
    const q = payload || {};
    const src = String(q.src || '');
    if (!src || !fs.existsSync(src)) return { ok: false, error: '找不到译文文件：' + src };
    const win = BrowserWindow.getFocusedWindow();
    const def = q.name || path.basename(src);
    const r = win ? await dialog.showSaveDialog(win, { defaultPath: def, filters: [{ name: 'PDF', extensions: ['pdf'] }] })
                  : await dialog.showSaveDialog({ defaultPath: def, filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    if (path.resolve(r.filePath) !== path.resolve(src)) fs.copyFileSync(src, r.filePath);
    return { ok: true, path: r.filePath };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});
// 只许读内容文件（pdf/txt/md/json），系统目录、其它 AppData 一律不读
function _readPathOk(p){
  const s = path.resolve(String(p || ''));
  if (!/\.(pdf|txt|md|json)$/i.test(s)) return false;
  const low = s.toLowerCase();
  const deny = [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData, process.env.ALLUSERSPROFILE].filter(Boolean);
  if (deny.some(d => low.startsWith(path.resolve(String(d)).toLowerCase() + path.sep))) return false;
  const ad = path.resolve(app.getPath('appData')).toLowerCase();
  const ud = path.resolve(app.getPath('userData')).toLowerCase();
  if (low.startsWith(ad + path.sep) && !low.startsWith(ud)) return false;
  return true;
}
ipcMain.handle('file:read', async (_e, p) => {
  try {
    if (!_readPathOk(p)) return { ok: false, error: '这个路径不在允许读取的范围里' };
    const b = fs.readFileSync(String(p)); return { ok: true, data: new Uint8Array(b) };
  }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});
// SSRF 防护：只抓公网 http(s)，localhost / 内网段 / IPv6 字面量一律挡
function _hostBlocked(h){
  h = String(h || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || /\.(local|internal|localhost)$/.test(h)) return true;
  if (h.indexOf(':') >= 0) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const p = h.split('.').map(Number);
    if (p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    return false;
  }
  return false;
}
function _urlOk(u){
  try { const x = new URL(String(u)); if (!/^https?:$/.test(x.protocol)) return false; return !_hostBlocked(x.hostname); }
  catch (e) { return false; }
}
ipcMain.handle('file:fetchbytes', async (_e, url) => {
  try {
    const u = String(url || '');
    if (!/^https?:\/\//i.test(u)) return { ok: false, error: '链接不对' };
    if (!_urlOk(u)) return { ok: false, error: '只允许公网 http(s) 链接' };
    const res = await _fetchT(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', 'Accept': 'application/pdf,*/*' } }, 180000);
    if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
    if (!_urlOk(res.url || u)) return { ok: false, error: '跳到内网地址了，已拒绝' };
    const total = Number(res.headers.get('content-length') || 0) || 0;
    let buf;
    if (res.body && typeof res.body.getReader === 'function') {
      const rd = res.body.getReader(); const chunks = []; let got = 0, last = 0;
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        if (value && value.length) {
          got += value.length; chunks.push(Buffer.from(value));
          if (got > 80 * 1024 * 1024) { try { await rd.cancel(); } catch (e) {} return { ok: false, error: '文件太大（>80MB）' }; }
          const now = Date.now();
          if (now - last > 250) { last = now; try { _e.sender.send('file:fetchProgress', { got, total }); } catch (e) {} }
        }
      }
      try { _e.sender.send('file:fetchProgress', { got, total, done: true }); } catch (e) {}
      buf = Buffer.concat(chunks);
    } else {
      buf = Buffer.from(await res.arrayBuffer());
    }
    if (buf.length > 80 * 1024 * 1024) return { ok: false, error: '文件太大（>80MB）' };
    if (buf.slice(0, 5).toString() !== '%PDF-') return { ok: false, error: '返回的不是 PDF（出版商拦了/是网页）' };
    return { ok: true, data: new Uint8Array(buf) };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});

// ---------- AI 翻译（OpenAI 兼容 /chat/completions） ----------
// 本机配置文件兜底：userData\ai_cfg.json（{base,model,key,vision}），渲染层 localStorage 没配时用它
ipcMain.handle('ai:cfgload', async () => {
  try {
    const fp = path.join(app.getPath('userData'), 'ai_cfg.json');
    if (!fs.existsSync(fp)) return null;
    const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
    return (j && j.base && j.model) ? j : null;
  } catch (e) { return null; }
});
ipcMain.handle('ai:chat', async (_e, payload) => {
  try {
    const p = payload || {};
    let base = String(p.base || '').replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) return { ok: false, error: 'Base URL 要以 http(s):// 开头' };
    // 免 key providers / 完整端点也能用：已经是 /chat/completions 或 /openai 结尾就不再拼
    if (!/\/chat\/completions$/.test(base) && !/\/openai$/.test(base)) base += '/chat/completions';
    const _hdrs = { 'Content-Type': 'application/json' };
    // 只给 Pollinations 带 Referer/Origin（绕过它的匿名 402 限速）；别的中转站带 Origin 会被 CORS/风控挡成 net::ERR_FAILED
    if (/pollinations\.ai/i.test(base)) { _hdrs['Referer'] = 'https://yinmai.app'; _hdrs['Origin'] = 'https://yinmai.app'; }
    if (p.key) _hdrs['Authorization'] = 'Bearer ' + String(p.key);
    const r = await _fetchT(base, {
      method: 'POST',
      headers: _hdrs,
      body: JSON.stringify({ model: p.model, messages: p.messages || [], temperature: typeof p.temperature === 'number' ? p.temperature : 0.2, stream: false })
    }, 180000);
    const t = await r.text();
    if (!r.ok) {
      // 免费通道会 402 FREE_LIMIT（"1 reply every 45 seconds" / "Retry after Ns"）：把等待秒数带回渲染层
      let ra = 0;
      try { const j2 = JSON.parse(t); ra = Number(j2.retry_after || (j2.error && j2.error.retry_after) || 0) || 0; } catch (_) {}
      const m = /Retry after (\d+)\s*s/i.exec(t); if (!ra && m) ra = Number(m[1]) || 0;
      if (!ra && r.status === 402) ra = 45;
      const freeLimit = /FREE_LIMIT/i.test(t);
      // 402 且带等待时间 → 主进程按等待时间自动重拨一次，省得渲染层白判失败
      if (freeLimit && ra > 0 && ra <= 70) {
        await new Promise(res => setTimeout(res, (ra + 1) * 1000));
        const r2b = await _fetchT(base, { method: 'POST', headers: _hdrs, body: JSON.stringify({ model: p.model, messages: p.messages || [], temperature: typeof p.temperature === 'number' ? p.temperature : 0.2, stream: false }) }, 180000);
        const t2b = await r2b.text();
        if (r2b.ok) {
          try { const j2b = JSON.parse(t2b); const m2b = (((j2b.choices || [])[0] || {}).message || {}).content || ''; if (m2b) return { ok: true, text: String(m2b) }; } catch (_) {}
        }
        return { ok: false, error: 'HTTP ' + r2b.status + ' ' + t2b.slice(0, 200), retryAfter: ra };
      }
      return { ok: false, error: 'HTTP ' + r.status + ' ' + t.slice(0, 200), retryAfter: ra };
    }
    let j = null; try { j = JSON.parse(t); } catch (e) { return { ok: false, error: '返回的不是 JSON' }; }
    const msg = (((j.choices || [])[0] || {}).message || {}).content || '';
    if (!msg) return { ok: false, error: '返回里没有内容' };
    return { ok: true, text: String(msg) };
  } catch (e) { return { ok: false, error: (e && e.name === 'AbortError') ? '请求超时（180 秒）' : String((e && e.message) || e) }; }
});

// ---------- 译文 PDF：存到原 PDF 同目录的 译文\ 子文件夹 ----------
ipcMain.handle('file:savetranspdf', async (_e, payload) => {
  try {
    const q = payload || {};
    const baseDir = q.dir ? String(q.dir) : path.join(app.getPath('downloads'), '引脉文献');
    const outDir = path.join(baseDir, '译文');
    fs.mkdirSync(outDir, { recursive: true });
    let name = String(q.name || 'paper').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').slice(0, 110).replace(/\.pdf$/i, '');
    let fp = path.join(outDir, name + '.pdf');
    let k = 1;
    while (fs.existsSync(fp) && k < 500) { fp = path.join(outDir, name + ' (' + (++k) + ').pdf'); }
    if (fs.existsSync(fp)) fp = path.join(outDir, name + ' (' + Date.now().toString(36) + ').pdf');
    const tmp = path.join(app.getPath('temp'), 'ym_trans_' + Date.now() + '.html');
    fs.writeFileSync(tmp, String(q.html || ''), 'utf8');
    const w2 = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { sandbox: true, javascript: false } });
    await w2.loadFile(tmp);
    const po = { printBackground: true, pageSize: 'A4', margins: { top: 0.55, bottom: 0.55, left: 0.6, right: 0.6 } };
    if (q.pw && q.ph) {
      // 版式保持：纸张尺寸由 CSS 里的 @page{size:Wmm Hmm} 决定（Electron 的 pageSize 对象在本版本会 Printing failed）
      po.preferCSSPageSize = true;
      po.margins = { top: 0, bottom: 0, left: 0, right: 0 };
    }
    const buf = await w2.webContents.printToPDF(po);
    try { w2.destroy(); } catch (e) {}
    try { fs.unlinkSync(tmp); } catch (e) {}
    // 方案 A：原文页 + 译文页 交替装订（原文页 100% 原样：公式、上标、链接都在）
    if (q.orig && q.pair) {
      try {
        const { PDFDocument } = require('pdf-lib');
        const oDoc = await PDFDocument.load(fs.readFileSync(String(q.orig)), { ignoreEncryption: true });
        const tDoc = await PDFDocument.load(buf, { ignoreEncryption: true });
        const out = await PDFDocument.create();
        const on = oDoc.getPageCount(), tn = tDoc.getPageCount();
        const n = Math.min(on, tn);
        for (let i = 0; i < n; i++) {
          const [op] = await out.copyPages(oDoc, [i]); out.addPage(op);
          const [tp] = await out.copyPages(tDoc, [i]); out.addPage(tp);
        }
        for (let i = n; i < on; i++) { const [op] = await out.copyPages(oDoc, [i]); out.addPage(op); }
        for (let i = n; i < tn; i++) { const [tp] = await out.copyPages(tDoc, [i]); out.addPage(tp); }
        const m = await out.save();
        fs.writeFileSync(fp, m);
        return { ok: true, path: fp, bytes: m.length, pages: out.getPageCount(), paired: true };
      } catch (e) { /* 合并失败就退回纯译文 */ }
    }
    fs.writeFileSync(fp, buf);
    return { ok: true, path: fp, bytes: buf.length };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});

// ---------- 原位译文 PDF（pdf2zh 式：白底盖原文 + 原框重排译文；图、公式、表格原样保留） ----------
function _ipWrap(font, text, size, maxW) {
  const out = []; let cur = '';
  const s = String(text || '').replace(/\s+/g, ' ');
  for (const ch of s) {
    if (ch === '\n') { out.push(cur); cur = ''; continue; }
    const t = cur + ch;
    if (cur && font.widthOfTextAtSize(t, size) > maxW) {
      if ('，。、；：？！）》】”’,.;:?!)]}'.indexOf(ch) >= 0) { out.push(t); cur = ''; continue; }
      out.push(cur); cur = ch;
    } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}
function _ipAtoms(s) {
  const atoms = []; let i = 0;
  while (i < s.length) {
    if ((s[i] === '^' || s[i] === '_') && s[i + 1] === '{') {
      const j = s.indexOf('}', i + 2);
      if (j > 0) { const k = s[i] === '^' ? 'sup' : 'sub';
        for (const ch of s.slice(i + 2, j)) atoms.push({ ch, k }); i = j + 1; continue; }
    }
    atoms.push({ ch: s[i], k: 'n' }); i++;
  }
  return atoms;
}
function _ipAtomW(font, a, size) { return font.widthOfTextAtSize(a.ch, a.k === 'n' ? size : size * 0.66); }
function _ipWrapAtoms(font, atoms, size, maxW) {
  const lines = []; let cur = [], w = 0;
  for (const a of atoms) {
    const aw = _ipAtomW(font, a, size);
    if (cur.length && w + aw > maxW) { lines.push(cur); cur = []; w = 0; }
    cur.push(a); w += aw;
  }
  if (cur.length) lines.push(cur);
  return lines;
}
function _ipDrawLine(page, font, line, x, base, size, col) {
  let cx = x, i = 0;
  while (i < line.length) {
    const k = line[i].k; let str = '';
    while (i < line.length && line[i].k === k) { str += line[i].ch; i++; }
    const fs = k === 'n' ? size : size * 0.66;
    const dy = k === 'sup' ? size * 0.34 : (k === 'sub' ? -size * 0.16 : 0);
    page.drawText(str, { x: cx, y: base + dy, size: fs, font, color: col });
    cx += font.widthOfTextAtSize(str, fs);
  }
}
ipcMain.handle('file:savetransinplace', async (_e, payload) => {
  try {
    const q = payload || {};
    const { PDFDocument, rgb } = require('pdf-lib');
    const fontkit = require('@pdf-lib/fontkit');
    const src = String(q.orig || '');
    if (!src || !fs.existsSync(src)) return { ok: false, error: '找不到原 PDF' };
    const doc = await PDFDocument.load(fs.readFileSync(src), { ignoreEncryption: true });
    doc.registerFontkit(fontkit);
    const cands = [q.font, path.join(__dirname, 'fonts', 'NotoSansSC-Regular.ttf'), 'C:/Windows/Fonts/Deng.ttf', 'C:/Windows/Fonts/simhei.ttf'];
    const fpath = cands.find(p => p && fs.existsSync(p));
    if (!fpath) return { ok: false, error: '没找到中文字体（Deng.ttf / simhei.ttf）' };
    const font = await doc.embedFont(fs.readFileSync(fpath), { subset: true });
    let nText = 0, nRect = 0, nPages = 0, nSkip = 0;
    for (const pgd of (q.pages || [])) {
      const pi = pgd.i | 0;
      if (pi < 0 || pi >= doc.getPageCount()) continue;
      const page = doc.getPage(pi); nPages++;
      const ops = pgd.ops || [];
      for (const op of ops) {
        if (op.t === 'rect') { page.drawRectangle({ x: op.x, y: op.y, width: op.w, height: op.h, color: rgb(1, 1, 1) }); nRect++; }
      }
      for (const op of ops) {
        if (op.t !== 'text') continue;
        const base0 = op.size || 10;
        const maxW = Math.max(20, op.w), maxH = Math.max(base0, op.h);
        const atoms = _ipAtoms(String(op.text || ''));
        if (!atoms.length) { nText++; continue; }
        let best = null;
        for (let sz = base0; sz >= base0 * 0.40; sz *= 0.95) {
          const lines = _ipWrapAtoms(font, atoms, sz, maxW);
          for (const lm of [1.22, 1.14, 1.06, 1.0]) {
            if (lines.length * sz * lm <= maxH + sz * 0.20) { best = { sz, lines, lead: sz * lm }; break; }
          }
          if (best) break;
        }
        if (!best) {
          const sz = base0 * 0.40;
          best = { sz, lines: _ipWrapAtoms(font, atoms, sz, maxW), lead: sz * 1.0 };
        }
        let base = op.yTop - best.sz * 0.92;
        for (const ln of best.lines) {
          if (base < op.yTop - maxH - best.sz * 0.12) { nSkip++; break; }   // 压到底仍放不下 → 多余的行不画
          _ipDrawLine(page, font, ln, op.x, base, best.sz, rgb(0.05, 0.05, 0.05));
          base -= best.lead;
        }
        nText++;
      }
    }
    const buf = await doc.save();
    const baseDir = q.dir ? String(q.dir) : path.dirname(src);
    const outDir = path.join(baseDir, '译文');
    fs.mkdirSync(outDir, { recursive: true });
    const nm = String(q.name || 'paper').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').slice(0, 110).replace(/\.pdf$/i, '') + '原位译文.pdf';
    let fp = path.join(outDir, nm), k2 = 1;
    while (fs.existsSync(fp) && k2 < 500) { fp = path.join(outDir, nm.replace(/\.pdf$/i, '') + ' (' + (++k2) + ').pdf'); }
    fs.writeFileSync(fp, buf);
    return { ok: true, path: fp, bytes: buf.length, pages: nPages, texts: nText, rects: nRect, skipped: nSkip, font: fpath };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});

// ---------- 文库导入的 PDF 存档（userData/pdfstore），供后面整篇翻译 ----------
ipcMain.handle('file:storepdf', async (_e, payload) => {
  try {
    const p = payload || {};
    const buf = Buffer.from(p.data || []);
    if (buf.length < 5 || buf.slice(0, 5).toString() !== '%PDF-') return { ok: false, error: '不是 PDF' };
    const dir = path.join(app.getPath('userData'), 'pdfstore');
    fs.mkdirSync(dir, { recursive: true });
    const nm = String(p.name || 'p').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').replace(/\.pdf$/i, '').slice(0, 60) || 'p';
    const fp = path.join(dir, nm + '_' + Date.now().toString(36) + '.pdf');
    fs.writeFileSync(fp, buf);
    return { ok: true, path: fp };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});

// 带超时的 net.fetch（防网络挂死；AbortError 会走 catch）
function _fetchT(url, opt, ms) {
  const ac = new AbortController();
  const t = setTimeout(() => { try { ac.abort(); } catch (e) {} }, ms || 60000);
  return net.fetch(url, Object.assign({}, opt || {}, { signal: ac.signal })).finally(() => clearTimeout(t));
}

// 版本比较 a > b ?
function _cmpVer(a, b) {
  const pa = String(a || '').split(/[.-]/).map(x => parseInt(x, 10) || 0);
  const pb = String(b || '').split(/[.-]/).map(x => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0, y = pb[i] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}
// 检查更新（GitHub Releases，公开仓库）
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('app:update', async () => {
  const cur = app.getVersion();
  const OWNER = 'yh121121027-droid', REPO = 'yinmai';
  const RELBASE = 'https://github.com/' + OWNER + '/' + REPO;
  const RELPAGE = RELBASE + '/releases';
  const UA = { 'User-Agent': 'Mozilla/5.0' };
  const esc = t => String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parseTag = txt => {
    let m = String(txt).match(/\/releases\/tag\/(v?[0-9][0-9A-Za-z.\-]*)/);
    if (m) return m[1];
    m = String(txt).match(/Repository\/\d+\/(v?[0-9][0-9A-Za-z.\-]*)/);
    if (m) return m[1];
    return '';
  };
  const assetsFromHtml = (html, tagRaw) => {
    const out = [], seen = new Set();
    const re = new RegExp('href="(/[^"]*/releases/download/' + esc(tagRaw) + '/([^"?#]+))"', 'g');
    let m;
    while ((m = re.exec(html))) {
      if (seen.has(m[2])) continue;
      seen.add(m[2]);
      out.push({ name: decodeURIComponent(m[2]), url: 'https://github.com' + m[1], size: 0 });
    }
    return out;
  };
  const pack = (tagRaw, assets, url) => ({ ok: true, newer: _cmpVer(tagRaw.replace(/^v/i, ''), cur) > 0, current: cur, latest: tagRaw.replace(/^v/i, ''), url: url || (RELPAGE + '/tag/' + tagRaw), notes: '', assets: assets || [] });
  const viaWeb = async () => {
    // 1) releases.atom（不依赖重定向，也不需要 API 额度）
    try {
      const ra = await _fetchT(RELPAGE + '.atom', { headers: UA }, 15000);
      if (ra.ok) {
        const tagRaw = parseTag(await ra.text());
        if (tagRaw) {
          let assets = [];
          try {
            const re = await _fetchT(RELBASE + '/releases/expanded_assets/' + encodeURIComponent(tagRaw), { headers: UA }, 15000);
            if (re.ok) assets = assetsFromHtml(await re.text(), tagRaw);
          } catch (_) { }
          return pack(tagRaw, assets);
        }
      }
    } catch (_) { }
    // 2) releases 网页
    try {
      const r2 = await _fetchT(RELPAGE, { headers: UA }, 15000);
      if (r2.ok) {
        const tagRaw = parseTag(await r2.text());
        if (tagRaw) return pack(tagRaw, []);
      }
    } catch (_) { }
    return { ok: false, error: '检查更新失败（网络不通或被拦）', current: cur };
  };
  try {
    const r = await _fetchT('https://api.github.com/repos/' + OWNER + '/' + REPO + '/releases/latest', { headers: { 'User-Agent': 'yinmai', 'Accept': 'application/vnd.github+json' } }, 15000);
    if (r.ok) {
      try {
        const j = await r.json();
        const tagRaw = String(j.tag_name || '');
        if (tagRaw) {
          const assets = (j.assets || []).map(a => ({ name: a.name, url: a.browser_download_url, size: a.size || 0 }));
          return pack(tagRaw, assets, j.html_url);
        }
      } catch (_) { }
    }
    return await viaWeb();   // 403/404/解析失败 → 走网页兜底
  } catch (e) {
    const w = await viaWeb();
    if (w.ok) return w;
    return { ok: false, error: (e && e.name === 'AbortError') ? '超时' : String((e && e.message) || e), current: cur };
  }
});
// 下载更新安装包到 下载\引脉更新\，然后启动安装器
const _dlOk = new Map();   // 本进程下载并通过 SHA-256 校验的安装包：绝对路径 → sha256
// 更新包下载：直连 GitHub release-assets 在某些网络是 0 字节/卡死 → 失败或 25 秒没新数据就换镜像源重试
ipcMain.handle('app:downloadUpdate', async (_e, payload) => {
  try {
    const q = payload || {};
    const u = String(q.url || '');
    if (!/^https:\/\/(github\.com|objects\.githubusercontent\.com|release-assets\.githubusercontent\.com)\//i.test(u)) return { ok: false, error: '只允许 GitHub Release 下载地址' };
    const dir = path.join(app.getPath('downloads'), '引脉更新');
    fs.mkdirSync(dir, { recursive: true });
    const fn = String(q.name || 'yinmai-setup.exe').replace(/[\\/:*?"<>|\r\n\t]+/g, '_').slice(0, 80) || 'yinmai-setup.exe';
    const fp = path.join(dir, fn);
    const MIRRORS = ['https://gh-proxy.com/', 'https://ghproxy.net/'];
    const srcs = [u].concat(MIRRORS.map(m => m + u));
    let lastErr = '下载失败';
    let ok = null;
    for (let si = 0; si < srcs.length && !ok; si++) {
      const src = srcs[si];
      const ac = new AbortController();
      let timer = setTimeout(() => { try { ac.abort(); } catch (e) {} }, 25000);
      try {
        const r = await net.fetch(src, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: ac.signal });
        if (!r.ok) { lastErr = 'HTTP ' + r.status; clearTimeout(timer); continue; }
        const total = Number(r.headers.get('content-length') || 0) || Number(q.size || 0) || 0;
        const h = crypto.createHash('sha256');
        let got = 0, last = 0;
        let buf = null;
        if (r.body && typeof r.body.getReader === 'function') {
          const reader = r.body.getReader();
          const chunks = [];
          let over = false;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.length) {
              clearTimeout(timer); timer = setTimeout(() => { try { ac.abort(); } catch (e) {} }, 25000);
              got += value.length; chunks.push(Buffer.from(value)); h.update(value);
              if (got > 600 * 1024 * 1024) { try { await reader.cancel(); } catch (e) {} lastErr = '更新包太大（>600MB）'; over = true; break; }
              const now = Date.now();
              if (now - last > 250) { last = now; try { _e.sender.send('app:updateProgress', { got, total, src: si }); } catch (e) {} }
            }
          }
          clearTimeout(timer);
          if (!over) buf = Buffer.concat(chunks);
        } else {
          buf = Buffer.from(await r.arrayBuffer());
          clearTimeout(timer);
        }
        if (!buf) continue;
        if (buf.length < 1024 * 1024) { lastErr = '文件不对（' + buf.length + ' 字节）'; continue; }
        if (buf.length > 600 * 1024 * 1024) { lastErr = '更新包太大（>600MB）'; continue; }
        if (buf.slice(0, 2).toString() !== 'MZ') { lastErr = '不是 Windows 安装包'; continue; }
        try { _e.sender.send('app:updateProgress', { got: buf.length, total: total || buf.length, done: true }); } catch (e) {}
        ok = { buf, sha: h.digest('hex'), total, src: si };
      } catch (e) {
        clearTimeout(timer);
        lastErr = (e && e.name === 'AbortError') ? ('源 ' + si + ' 卡住（25 秒没新数据）') : String((e && e.message) || e);
        try { _e.sender.send('app:updateProgress', { got: 0, total: 0, retry: si + 1 }); } catch (e2) {}
      }
    }
    if (!ok) return { ok: false, error: lastErr || '下载失败' };
    // SHA-256：同目录同名 .sha256（有就强制校验，没有就标 unverified）—— 直连取不到也走镜像
    let verified = false;
    for (let si = 0; si < srcs.length; si++) {
      try {
        const sr = await _fetchT(srcs[si] + '.sha256', { headers: { 'User-Agent': 'Mozilla/5.0' } }, 20000);
        if (!sr.ok) continue;
        const txt = String(await sr.text());
        const m = txt.match(/([0-9a-fA-F]{64})/);
        if (m) {
          if (ok.sha !== m[1].toLowerCase()) return { ok: false, error: 'SHA-256 不匹配，安装包可能被篡改（已丢弃）' };
          verified = true;
          break;
        }
      } catch (e) {}
    }
    fs.writeFileSync(fp, ok.buf);
    if (!verified) return { ok: false, error: '没拿到 .sha256 校验文件，安装包已存到 ' + fp + '，没有自动运行' };
    _dlOk.set(path.resolve(fp), ok.sha);
    return { ok: true, path: fp, bytes: ok.buf.length, verified, total: ok.total, viaMirror: ok.src > 0 };
  } catch (e) { return { ok: false, error: (e && e.name === 'AbortError') ? '下载超时' : String((e && e.message) || e) }; }
});
ipcMain.handle('app:runInstaller', async (_e, p) => {
  try {
    const rp = path.resolve(String(p || ''));
    const want = _dlOk.get(rp);
    if (!want) return { ok: false, error: '拒绝运行：只运行刚下载并校验过 SHA-256 的更新包' };
    if (!/\.exe$/i.test(rp)) return { ok: false, error: '拒绝运行：不是 exe 安装包' };
    const dir = path.resolve(path.join(app.getPath('downloads'), '引脉更新'));
    if (rp.toLowerCase().indexOf((dir + path.sep).toLowerCase()) !== 0) return { ok: false, error: '拒绝运行：不在 下载\\引脉更新 目录里' };
    if (!fs.existsSync(rp)) return { ok: false, error: '安装包不在了：' + rp };
    const h2 = crypto.createHash('sha256').update(fs.readFileSync(rp)).digest('hex');
    if (h2 !== want) return { ok: false, error: '安装包下载后被改动过，拒绝运行（请重新检查更新）' };
    const err = await shell.openPath(rp);
    if (err) return { ok: false, error: err };
    setTimeout(() => { try { app.quit(); } catch (e) {} }, 1200);   // 让安装器能替换文件
    return { ok: true };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});
// 更新前把渲染层本地数据（账号/文库/配置）快照到 userDataackup，只增不删
ipcMain.handle('app:backupState', async (_e, payload) => {
  try {
    const dir = path.join(app.getPath('userData'), 'backup');
    fs.mkdirSync(dir, { recursive: true });
    const fp = path.join(dir, 'preupdate-' + Date.now() + '.json');
    fs.writeFileSync(fp, JSON.stringify(payload || {}, null, 1));
    const old = fs.readdirSync(dir).filter(x => /^preupdate-.*\.json$/.test(x)).sort();
    while (old.length > 5) { try { fs.unlinkSync(path.join(dir, old.shift())); } catch (e) {} }
    return { ok: true, path: fp };
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});

app.whenReady().then(() => {
  try {
    // 权限一律拒绝（不需要摄像头/麦克风/通知/剪贴板写入等）
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
  } catch (e) {}
  app.on('web-contents-created', (_e, contents) => {
    contents.on('will-attach-webview', (ev) => ev.preventDefault());
    contents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url || '')) shell.openExternal(url); return { action: 'deny' }; });
  });
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
