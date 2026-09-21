// ==============================================================================
// OptiShade - Electron main process
//
// Two jobs:
//   1. The in-app preview capture (getDisplayMedia -> desktopCapturer picker).
//   2. The native D3D11 overlay: spawn it, feed it live settings, read status.
//
// The native overlay is what actually enhances the real screen. The Electron
// window is the control panel.
// ==============================================================================

const { app, BrowserWindow, session, desktopCapturer, ipcMain, dialog } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('enable-usermedia-screen-capturing');
app.commandLine.appendSwitch('allow-http-screen-capture');

let win = null;
let overlayProcess = null;
let statusTimer = null;
let commandSeq = 0;
let lastCommandState = null;

// ---------------------------------------------------------------------------
// Control channel paths (must match ControlChannel.cpp)
// ---------------------------------------------------------------------------
const CONTROL_DIR = path.join(process.env.LOCALAPPDATA || app.getPath('temp'), 'OptiShade');
const COMMAND_FILE = path.join(CONTROL_DIR, 'command.ini');
const COMMAND_TEMP = path.join(CONTROL_DIR, 'command.tmp');
const STATUS_FILE = path.join(CONTROL_DIR, 'status.ini');

function ensureControlDir() {
  try {
    fs.mkdirSync(CONTROL_DIR, { recursive: true });
  } catch (err) {
    console.error('[OptiShade] Cannot create control directory:', err);
  }
}

// ---------------------------------------------------------------------------
// Locate the compiled engine
// ---------------------------------------------------------------------------
function findOverlayExe() {
  const candidates = [
    path.join(__dirname, 'native-windows', 'build', 'Release', 'DesktopVisualEnhanceOverlay.exe'),
    path.join(__dirname, 'build', 'Release', 'DesktopVisualEnhanceOverlay.exe'),
    path.join(__dirname, 'DesktopVisualEnhanceOverlay.exe')
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

// ---------------------------------------------------------------------------
// Command file: UI -> engine
// ---------------------------------------------------------------------------
function writeCommand(state) {
  ensureControlDir();

  const merged = Object.assign({}, lastCommandState, state);
  lastCommandState = merged;

  const lines = [`seq=${++commandSeq}`];
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'boolean') {
      lines.push(`${key}=${value ? 1 : 0}`);
    } else if (typeof value === 'number') {
      lines.push(`${key}=${Number.isFinite(value) ? Math.round(value * 10000) / 10000 : 0}`);
    } else {
      lines.push(`${key}=${value}`);
    }
  }

  const text = lines.join('\n') + '\n';

  try {
    // Atomic replace so the engine never reads a half-written file
    fs.writeFileSync(COMMAND_TEMP, text, 'utf8');
    fs.renameSync(COMMAND_TEMP, COMMAND_FILE);
    return true;
  } catch (err) {
    console.error('[OptiShade] Failed to write command file:', err);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Status file: engine -> UI
// ---------------------------------------------------------------------------
function readStatus() {
  try {
    const raw = fs.readFileSync(STATUS_FILE, 'utf8');
    const status = { monitors: [] };

    for (const line of raw.split(/\r?\n/)) {
      const eq = line.indexOf('=');
      if (eq <= 0) continue;

      const key = line.slice(0, eq).trim();
      const value = line.slice(eq + 1).trim();

      const monitorMatch = /^monitor(\d+)$/.exec(key);
      if (monitorMatch) {
        const [name, resolution, primary] = value.split('|');
        status.monitors[Number(monitorMatch[1])] = {
          index: Number(monitorMatch[1]),
          name: name || `Display ${Number(monitorMatch[1]) + 1}`,
          resolution: resolution || '',
          isPrimary: primary === '1'
        };
        continue;
      }

      switch (key) {
        case 'running':
        case 'enabled':
        case 'presenting':
        case 'live':
          status[key] = value === '1';
          break;
        case 'monitor':
        case 'width':
        case 'height':
        case 'pid':
          status[key] = Number(value);
          break;
        case 'fps':
          status.fps = Number(value);
          break;
        default:
          break;
      }
    }

    status.monitors = status.monitors.filter(Boolean);
    return status;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Keep the control panel usable while the overlay is up
//
// The native overlay is a full-screen TOPMOST window that shows a capture of
// the desktop. This panel is deliberately excluded from that capture
// (setContentProtection), so if it sat BELOW the overlay it would be invisible
// - and since the overlay is click-through, every click aimed at what you can
// see would silently land on the invisible panel instead.
//
// While the overlay is presenting we therefore make the panel topmost as well
// and raise it once, so it draws above the overlay and remains fully
// interactive (sliders, "Stop overlay"). It is released again as soon as the
// overlay stops presenting, so the panel is a normal window the rest of the
// time. Minimize the panel to get it out of the way; restoring it from the
// taskbar activates it, which raises it above the overlay again.
// ---------------------------------------------------------------------------
let panelAboveOverlay = false;

function keepPanelAboveOverlay(overlayPresenting) {
  if (!win || win.isDestroyed()) return;

  if (overlayPresenting && !panelAboveOverlay) {
    win.setAlwaysOnTop(true);
    win.moveTop();
    panelAboveOverlay = true;
  } else if (!overlayPresenting && panelAboveOverlay) {
    win.setAlwaysOnTop(false);
    panelAboveOverlay = false;
  }
}

function pushStatus() {
  if (!win || win.isDestroyed()) return;

  const status = readStatus() || {};
  status.processAlive = !!overlayProcess;
  status.exeAvailable = !!findOverlayExe();
  if (!status.processAlive) status.running = false;

  // Rising edge of "overlay is on screen" raises the panel; falling edge
  // (bypassed, stopped, monitor switching, engine gone) releases it.
  keepPanelAboveOverlay(status.processAlive && !!status.running && !!status.presenting);

  win.webContents.send('OVERLAY_STATUS', status);
}

// ---------------------------------------------------------------------------
// Engine lifecycle
// ---------------------------------------------------------------------------
function startOverlay(initialState = {}) {
  if (overlayProcess) {
    // Already running: just apply the new state
    writeCommand(initialState);
    return { ok: true, alreadyRunning: true };
  }

  const exe = findOverlayExe();
  if (!exe) {
    return {
      ok: false,
      error:
        'DesktopVisualEnhanceOverlay.exe was not found. Build it first: run native-windows\\build.bat.'
    };
  }

  ensureControlDir();

  // Seed the command file so the engine picks up the current UI settings on its
  // very first poll instead of showing built-in profile defaults.
  lastCommandState = null;
  writeCommand(Object.assign({ enabled: true }, initialState));

  const args = ['--parent-pid', String(process.pid), '--control', CONTROL_DIR];
  if (Number.isInteger(initialState.monitor)) {
    args.push('--monitor', String(initialState.monitor));
  }

  try {
    overlayProcess = spawn(exe, args, {
      cwd: path.dirname(exe),
      detached: false,
      stdio: 'ignore',
      windowsHide: true
    });
  } catch (err) {
    overlayProcess = null;
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }

  overlayProcess.on('exit', (code) => {
    overlayProcess = null;
    console.log('[OptiShade] Overlay engine exited with code', code);
    pushStatus();
  });

  overlayProcess.on('error', (err) => {
    overlayProcess = null;
    console.error('[OptiShade] Overlay engine failed to start:', err);
    pushStatus();
  });

  return { ok: true, exe };
}

function stopOverlay() {
  if (!overlayProcess) return { ok: true };

  const child = overlayProcess;
  writeCommand({ quit: true, enabled: false });

  // Give it a moment to tear down its own overlay window and release the
  // duplication handle, then make sure it is really gone.
  setTimeout(() => {
    try {
      if (child && !child.killed) child.kill();
    } catch {
      /* already gone */
    }
  }, 400);

  // The next command must not keep quit=1 set
  lastCommandState = null;
  overlayProcess = null;
  keepPanelAboveOverlay(false);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------
app.whenReady().then(() => {
  ensureControlDir();

  // Fallback handler for getDisplayMedia calls that bypass the preload override
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer
      .getSources({ types: ['screen'] })
      .then((sources) => callback(sources.length ? { video: sources[0] } : null))
      .catch(() => callback(null));
  });

  win = new BrowserWindow({
    width: 1600,
    height: 1000,
    autoHideMenuBar: true,
    backgroundColor: '#07080c',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      // NOTE: package.json declares "type": "module", so a preload named
      // preload.js is parsed as an ES module and silently fails to load.
      // The .cjs extension is what makes this work.
      preload: path.join(__dirname, 'preload.cjs')
    }
  });

  // Keep the control panel out of any screen capture (including the native
  // overlay's own capture), so no infinite mirror appears.
  win.setContentProtection(true);

  win.loadURL('http://localhost:3000');

  statusTimer = setInterval(pushStatus, 500);

  win.on('closed', () => {
    win = null;
  });
});

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
ipcMain.handle('GET_SOURCES', async () => {
  return desktopCapturer.getSources({ types: ['screen', 'window'] });
});

ipcMain.handle('SHOW_SOURCE_PICKER', async () => {
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: 150, height: 150 }
  });

  if (sources.length === 0) return null;

  const choices = sources.map((s, i) => `${i + 1}. ${s.name}`);

  const result = await dialog.showMessageBox(win, {
    type: 'question',
    buttons: ['Cancel', ...choices],
    title: 'Select Screen for Preview Capture',
    message: 'Choose which monitor to preview inside OptiShade',
    detail:
      'This is the in-app preview only. To enhance the real screen, use "Enhance this screen" and the native GPU overlay.',
    cancelId: 0,
    defaultId: 1
  });

  if (result.response === 0) return null;
  return sources[result.response - 1].id;
});

ipcMain.handle('OVERLAY_START', async (_event, state) => startOverlay(state || {}));
ipcMain.handle('OVERLAY_STOP', async () => stopOverlay());
ipcMain.handle('OVERLAY_APPLY', async (_event, state) => ({ ok: writeCommand(state || {}) }));
ipcMain.handle('OVERLAY_INFO', async () => ({
  exe: findOverlayExe(),
  controlDir: CONTROL_DIR,
  running: !!overlayProcess,
  status: readStatus()
}));

// ---------------------------------------------------------------------------
// Shutdown
// ---------------------------------------------------------------------------
function shutdownEverything() {
  if (statusTimer) {
    clearInterval(statusTimer);
    statusTimer = null;
  }
  stopOverlay();
}

app.on('before-quit', shutdownEverything);

app.on('window-all-closed', () => {
  shutdownEverything();
  app.quit();
});
