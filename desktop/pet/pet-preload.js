'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('valleyPet', {
  talk: (message, image) => ipcRenderer.invoke('pet:talk', message, image),
  openMain: () => ipcRenderer.invoke('pet:open-main'),
  menu: () => ipcRenderer.invoke('pet:menu'),
  hide: () => ipcRenderer.invoke('pet:hide'),
  dragStart: (p) => ipcRenderer.invoke('pet:drag-start', p),
  dragMove: (p) => ipcRenderer.invoke('pet:drag-move', p),
  dragEnd: () => ipcRenderer.invoke('pet:drag-end'),
  ignoreMouse: (ignore) => ipcRenderer.invoke('pet:ignore-mouse', ignore),
  interact: () => ipcRenderer.invoke('pet:interact'),
  toggleMute: () => ipcRenderer.invoke('valley:toggle-mute'),
  voiceMuted: () => ipcRenderer.invoke('valley:voice-muted'),
  on: (channel, fn) => {
    const allowed = ['pet:state', 'pet:pose', 'pet:say', 'pet:face',
      'pet:focus-chat', 'pet:settings', 'pet:voice-muted', 'pet:update'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (e, p) => fn(p));
  },
});
