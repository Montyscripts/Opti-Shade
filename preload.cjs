// ==============================================================================
// OptiShade preload
//
// Must be named .cjs: package.json sets "type": "module", so a preload.js is
// treated as an ES module, `require` is undefined, and the whole preload fails
// silently. That is why the earlier getDisplayMedia override never ran.
//
// SECURITY: main.cjs runs this window with nodeIntegration OFF and
// contextIsolation ON, so NOTHING here may touch `window` directly — a
// `window.optiShade = ...` assignment in the preload would land in the
// preload's isolated world and never reach the page. Everything the page
// needs is exposed through contextBridge.exposeInMainWorld() below, and
// privileged work stays behind ipcRenderer.invoke() calls.
//
// NOTE: there is no in-app preview or screen capture anymore — OptiShade is
// the control panel for the native overlay, so this preload only bridges the
// overlay controls and the remote-view surface.
// ==============================================================================

const { contextBridge, ipcRenderer } = require('electron');
const { createRemoteViewApi } = require('./remote-view-preload.cjs');

// ---------------------------------------------------------------------------
// Native D3D11 overlay control surface
// ---------------------------------------------------------------------------
const statusListeners = new Set();

ipcRenderer.on('OVERLAY_STATUS', (_event, status) => {
  statusListeners.forEach((fn) => {
    try {
      fn(status);
    } catch (err) {
      console.warn('[OptiShade] status listener failed:', err);
    }
  });
});

contextBridge.exposeInMainWorld('optiShade', {
  isElectron: true,

  info: () => ipcRenderer.invoke('OVERLAY_INFO'),
  start: (state) => ipcRenderer.invoke('OVERLAY_START', state || {}),
  stop: () => ipcRenderer.invoke('OVERLAY_STOP'),
  apply: (state) => ipcRenderer.invoke('OVERLAY_APPLY', state || {}),
  setHotkeys: (sets) => ipcRenderer.invoke('HOTKEYS_SET', sets || {}),
  showProfileOSD: (name) => ipcRenderer.send('OSD_SHOW', String(name || '')),
  quitApp: () => ipcRenderer.send('APP_QUIT'),
  windows: () => ipcRenderer.invoke('OVERLAY_WINDOWS'), // remote-desktop fix

  onStatus: (fn) => {
    statusListeners.add(fn);
    return () => statusListeners.delete(fn);
  },

  remoteView: createRemoteViewApi()
});
