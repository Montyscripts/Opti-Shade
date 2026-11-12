// ==============================================================================
// OptiShade preload
//
// Must be named .cjs: package.json sets "type": "module", so a preload.js is
// treated as an ES module, `require` is undefined, and the whole preload fails
// silently. That is why the earlier getDisplayMedia override never ran.
// ==============================================================================

const { ipcRenderer } = require('electron');

// ---------------------------------------------------------------------------
// 1. In-app preview capture: route getDisplayMedia through the native picker
// ---------------------------------------------------------------------------
if (navigator.mediaDevices) {
  navigator.mediaDevices.getDisplayMedia = async function () {
    const selectedId = await ipcRenderer.invoke('SHOW_SOURCE_PICKER');
    if (!selectedId) {
      throw new DOMException('User cancelled source selection', 'NotAllowedError');
    }

    return navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        mandatory: {
          chromeMediaSource: 'desktop',
          chromeMediaSourceId: selectedId,
          minWidth: 1280,
          maxWidth: 4096,
          minHeight: 720,
          maxHeight: 2160,
          maxFrameRate: 60
        }
      }
    });
  };
}

// ---------------------------------------------------------------------------
// 2. Native D3D11 overlay control surface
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

window.optiShade = {
  isElectron: true,

  info: () => ipcRenderer.invoke('OVERLAY_INFO'),
  start: (state) => ipcRenderer.invoke('OVERLAY_START', state || {}),
  stop: () => ipcRenderer.invoke('OVERLAY_STOP'),
  apply: (state) => ipcRenderer.invoke('OVERLAY_APPLY', state || {}),
  windows: () => ipcRenderer.invoke('OVERLAY_WINDOWS'),  // remote-desktop fix

  onStatus: (fn) => {
    statusListeners.add(fn);
    return () => statusListeners.delete(fn);
  }
};

require('./remote-view-preload.cjs');
