const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pet', {
  getConfig: () => ipcRenderer.invoke('get-config'),
  loadAsset: (name) => ipcRenderer.invoke('load-asset', name),
  getBounds: () => ipcRenderer.invoke('get-bounds'),
  getPos: () => ipcRenderer.invoke('get-pos'),
  setPos: (x, y) => ipcRenderer.send('set-pos', x, y),
  setIgnoreMouse: (ignore) => ipcRenderer.send('set-ignore-mouse', ignore),
  dragStart: (offX, offY) => ipcRenderer.send('drag-start', offX, offY),
  dragEnd: () => ipcRenderer.send('drag-end'),
  contextMenu: () => ipcRenderer.send('context-menu'),
  onMuted: (fn) => ipcRenderer.on('muted', (_e, v) => fn(v)),
  onRecenter: (fn) => ipcRenderer.on('recenter', () => fn()),
});
