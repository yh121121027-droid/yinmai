// preload.js —— 只暴露 OAuth 需要的几个通道
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ymOAuth', {
  orcid: (p) => ipcRenderer.invoke('oauth:orcid', p),
  github: (p) => ipcRenderer.invoke('oauth:github', p),
  ghDeviceStart: (p) => ipcRenderer.invoke('oauth:github_device_start', p),
  ghDevicePoll: (p) => ipcRenderer.invoke('oauth:github_device_poll', p),
  open: (url) => ipcRenderer.invoke('oauth:open', url),
});
