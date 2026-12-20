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
  loginPassword: (email, password) => ipcRenderer.invoke('auth:login-password', email, password),
  openOAuth: () => ipcRenderer.invoke('auth:open-oauth'),
  skip: () => ipcRenderer.invoke('auth:skip'),
});
contextBridge.exposeInMainWorld('valleyDesktop', {
  voiceMuted: () => ipcRenderer.invoke('valley:voice-muted'),
  toggleMute: () => ipcRenderer.invoke('valley:toggle-mute'),
  setMuted: (muted) => ipcRenderer.invoke('valley:set-muted', !!muted),
  updateStatus: () => ipcRenderer.invoke('valley:update-status'),
  checkUpdates: () => ipcRenderer.invoke('valley:update-check'),
  installUpdate: () => ipcRenderer.invoke('valley:update-install'),
  rollbackUpdate: () => ipcRenderer.invoke('valley:update-rollback'),
  openCall: () => ipcRenderer.invoke('valley:open-call'),
  uninstall: () => ipcRenderer.invoke('valley:uninstall'),
  onVoiceMuted: (fn) => ipcRenderer.on('valley:voice-muted', (e, v) => fn(v)),
});

contextBridge.exposeInMainWorld('valleyGiveGigs', {
  status: () => ipcRenderer.invoke('givegigs:status'),
  catalog: () => ipcRenderer.invoke('givegigs:catalog'),
  request: (method, path, body) => ipcRenderer.invoke('givegigs:request', method, path, body),
  quick: (name) => ipcRenderer.invoke('givegigs:quick', name),
  openWeb: (url) => ipcRenderer.invoke('givegigs:open-web', url),
});
