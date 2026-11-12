// OptiShade - NeuralScreen renderer bridge (loaded from preload.cjs).
const { ipcRenderer } = require('electron');

const listeners = new Set();
ipcRenderer.on('NS_STATUS', (_e, status) => {
  listeners.forEach((fn) => { try { fn(status); } catch (err) { console.warn('[NeuralScreen] listener failed:', err); } });
});

window.optiShade = window.optiShade || {};
window.optiShade.neuralScreen = {
  info: () => ipcRenderer.invoke('NS_INFO'),
  start: (state) => ipcRenderer.invoke('NS_START', state || {}),
  stop: () => ipcRenderer.invoke('NS_STOP'),
  windows: () => ipcRenderer.invoke('NS_WINDOWS'),
  apply: (state) => ipcRenderer.invoke('NS_APPLY', state || {}),
  onStatus: (fn) => { listeners.add(fn); return () => listeners.delete(fn); }
};
