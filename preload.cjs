const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('duocut', {
  openFlow: () => ipcRenderer.invoke('flow:open'),
  watchDownloads: (on) => ipcRenderer.invoke('downloads:watch', on),
  onDownloadedImage: (run) => {
    const listener = (_e, url) => run(url);
    ipcRenderer.on('downloads:image', listener);
    return () => ipcRenderer.removeListener('downloads:image', listener);
  },
  getUpdateState: () => ipcRenderer.invoke('update:getState'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  startUpdate: () => ipcRenderer.invoke('update:start'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openReleases: () => ipcRenderer.invoke('update:openReleases'),
  onUpdate: (run) => {
    const listener = (_e, state) => run(state);
    ipcRenderer.on('update', listener);
    return () => ipcRenderer.removeListener('update', listener);
  },
  keepAwake: (on) => ipcRenderer.invoke('awake', on),
  keyStatus: () => ipcRenderer.invoke('keys:status'),
  saveKey: (name, key) => ipcRenderer.invoke('keys:save', name, key),
  removeKey: (name) => ipcRenderer.invoke('keys:remove', name),
});
