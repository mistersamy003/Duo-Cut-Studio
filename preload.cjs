const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('duocut', {
  keepAwake: (on) => ipcRenderer.invoke('awake', on),
  keyStatus: () => ipcRenderer.invoke('keys:status'),
  saveKey: (name, key) => ipcRenderer.invoke('keys:save', name, key),
  removeKey: (name) => ipcRenderer.invoke('keys:remove', name),
});
