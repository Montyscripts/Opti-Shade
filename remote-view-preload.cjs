// OptiShade remote-view preload API.
//
// SECURITY: main.cjs runs the window with contextIsolation ON, so this file
// must NOT assign to `window` directly — that would land in the preload's
// isolated world and never reach the page. Instead it exports a factory;
// preload.cjs merges the returned object into the single
// contextBridge.exposeInMainWorld('optiShade', ...) call (exposing the same
// key twice is not allowed).
const { ipcRenderer } = require('electron');

function createRemoteViewApi() {
  const listeners = new Set();
  ipcRenderer.on('REMOTE_STATUS', (_event, status) => {
    listeners.forEach((fn) => {
      try {
        fn(status);
      } catch {
        /* ignore listener errors */
      }
    });
  });

  return {
    get: () => ipcRenderer.invoke('REMOTE_GET'),
    set: (mode) => ipcRenderer.invoke('REMOTE_SET', mode),
    onStatus: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
}

module.exports = { createRemoteViewApi };
