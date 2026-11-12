const { ipcRenderer } = require('electron');
const ls = new Set();
ipcRenderer.on('REMOTE_STATUS', (_e, s) => ls.forEach((fn) => { try { fn(s); } catch { /* ignore */ } }));
window.optiShade = window.optiShade || {};
window.optiShade.remoteView = {
  get: () => ipcRenderer.invoke('REMOTE_GET'),
  set: (mode) => ipcRenderer.invoke('REMOTE_SET', mode),
  onStatus: (fn) => { ls.add(fn); return () => ls.delete(fn); }
};
