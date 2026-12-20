// Bridge for Settings page admin toggle. No Node access for the page;
// only these three calls. Enable shows benefits/risks dialog in main
// process first, and UAC only after explicit acknowledgement + click.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('valleyAdmin', {
  status: () => ipcRenderer.invoke('admin:status'),
  enable: () => ipcRenderer.invoke('admin:enable'),
  disable: () => ipcRenderer.invoke('admin:disable'),
});
contextBridge.exposeInMainWorld('valleyAuth', {
  status: () => ipcRenderer.invoke('auth:status'),
  openLogin: () => ipcRenderer.invoke('auth:open-login'),
  saveKey: (key) => ipcRenderer.invoke('auth:save-key', key),
  skip: () => ipcRenderer.invoke('auth:skip'),
});
