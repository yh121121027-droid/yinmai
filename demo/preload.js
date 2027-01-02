// preload.js —— 只暴露 OAuth 与原生认证核心需要的那几个通道
const { contextBridge, ipcRenderer, webUtils, webFrame } = require('electron');

contextBridge.exposeInMainWorld('ymOAuth', {
  orcid: (p) => ipcRenderer.invoke('oauth:orcid', p),
  github: (p) => ipcRenderer.invoke('oauth:github', p),
  ghDeviceStart: (p) => ipcRenderer.invoke('oauth:github_device_start', p),
  ghDevicePoll: (p) => ipcRenderer.invoke('oauth:github_device_poll', p),
  open: (url) => ipcRenderer.invoke('oauth:open', url),
  config: () => ipcRenderer.invoke('oauth:config'),
});

contextBridge.exposeInMainWorld('ymAuth', {
  hash: (p) => ipcRenderer.invoke('auth:hash', p),
  verify: (p) => ipcRenderer.invoke('auth:verify', p),
  seal: (s) => ipcRenderer.sendSync('auth:seal', s),
  open: (s) => ipcRenderer.sendSync('auth:open', s),
});

contextBridge.exposeInMainWorld('ymFile', {
  save: (p) => ipcRenderer.invoke('file:save', p),
  download: (p) => ipcRenderer.invoke('file:download', p),
  reveal: (p) => ipcRenderer.invoke('file:reveal', p),
  read: (p) => ipcRenderer.invoke('file:read', p),
  savePdfAs: (p) => ipcRenderer.invoke('file:savepdfas', p),
  saveTransPdf: (p) => ipcRenderer.invoke('file:savetranspdf', p),
  saveTransInplace: (p) => ipcRenderer.invoke('file:savetransinplace', p),
  storePdf: (p) => ipcRenderer.invoke('file:storepdf', p),
  pathForFile: (f) => { try { return webUtils.getPathForFile(f) || ''; } catch (e) { return ''; } },
  fetchBytes: (u) => ipcRenderer.invoke('file:fetchbytes', u),
  onFetchProgress: (cb) => { ipcRenderer.on('file:fetchProgress', (_e, p) => { try { cb(p); } catch (e) {} }); },
});

contextBridge.exposeInMainWorld('ymZoom', {
  set: (z) => { try { webFrame.setZoomFactor(z); return true; } catch (e) { return false; } },
});

contextBridge.exposeInMainWorld('ymApp', {
  getVersion: () => ipcRenderer.invoke('app:version'),
  checkUpdate: () => ipcRenderer.invoke('app:update'),
  downloadUpdate: (p) => ipcRenderer.invoke('app:downloadUpdate', p),
  runInstaller: (p) => ipcRenderer.invoke('app:runInstaller', p),
  backupState: (p) => ipcRenderer.invoke('app:backupState', p),
  onUpdateProgress: (cb) => { ipcRenderer.on('app:updateProgress', (_e, p) => { try { cb(p); } catch (e) {} }); },
});

contextBridge.exposeInMainWorld('ymAI', {
  chat: (p) => ipcRenderer.invoke('ai:chat', p),
  cfgLoad: () => ipcRenderer.invoke('ai:cfgload'),
});

contextBridge.exposeInMainWorld('ymOaCache', {
  load: () => ipcRenderer.invoke('oacache:load'),
  save: (o) => ipcRenderer.invoke('oacache:save', o),
  clear: () => ipcRenderer.invoke('oacache:clear'),
});

contextBridge.exposeInMainWorld('ymTrCache', {
  load: () => ipcRenderer.invoke('trcache:load'),
  put: (o) => ipcRenderer.invoke('trcache:put', o),
  clear: () => ipcRenderer.invoke('trcache:clear'),
});
