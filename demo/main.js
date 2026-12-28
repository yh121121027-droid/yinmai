const { app, BrowserWindow, Menu, shell, ipcMain, net, dialog } = require('electron');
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
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.js') },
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
ipcMain.handle('oauth:orcid', async (_e, { clientId, clientSecret }) => {
  try { return await oauth.orcidLogin({ clientId, clientSecret, open: _open }); }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
});
ipcMain.handle('oauth:github', async (_e, { clientId, clientSecret }) => {
  try { return await oauth.githubLogin({ clientId, clientSecret, open: _open }); }
  catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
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
function runNative(args){
  const r = spawnSync(nativeExe(), args, { encoding: 'utf8', timeout: 20000, windowsHide: true });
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
  const r = runNative(['hash', String(pw || ''), String(salt || ''), '120000']);
  if (r.code !== 0) return { ok: false, error: r.err || ('exit ' + r.code) };
  return { ok: true, hash: r.out };
});
ipcMain.handle('auth:verify', (_e, { pw, salt, hash }) => {
  const r = runNative(['verify', String(pw || ''), String(salt || ''), String(hash || ''), '120000']);
  return { ok: r.code === 0 };
});
ipcMain.on('auth:seal', (e, txt) => {
  const r = runNative(['seal', String(txt == null ? '' : txt), devKey()]);
  e.returnValue = r.code === 0 ? r.out : '';
});
ipcMain.on('auth:open', (e, hex) => {
  const r = runNative(['open', String(hex || ''), devKey()]);
  e.returnValue = r.code === 0 ? r.out : '';
});

// ---------- oauth.json 配置（放到安装目录 / %APPDATA%\引脉 / 程序目录 均可） ----------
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

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
