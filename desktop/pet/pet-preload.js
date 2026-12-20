'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('valleyPet', {
  talk: (message) => ipcRenderer.invoke('pet:talk', message),
  openMain: () => ipcRenderer.invoke('pet:open-main'),
  menu: () => ipcRenderer.invoke('pet:menu'),
  hide: () => ipcRenderer.invoke('pet:hide'),
  dragStart: (p) => ipcRenderer.invoke('pet:drag-start', p),
  dragMove: (p) => ipcRenderer.invoke('pet:drag-move', p),
  dragEnd: () => ipcRenderer.invoke('pet:drag-end'),
  interact: () => ipcRenderer.invoke('pet:interact'),
  on: (channel, fn) => {
    const allowed = ['pet:state', 'pet:pose', 'pet:say', 'pet:face',
      'pet:focus-chat', 'pet:settings'];
    if (allowed.includes(channel)) ipcRenderer.on(channel, (e, p) => fn(p));
  },
});
