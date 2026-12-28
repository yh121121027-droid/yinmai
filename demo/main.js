const { app, BrowserWindow, Menu, shell, ipcMain } = require('electron');
const oauth = require('./oauth');
const path = require('path');
const fs = require('fs');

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
