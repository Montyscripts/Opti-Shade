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

const { app, BrowserWindow, session, desktopCapturer, ipcMain, dialog, screen } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('enable-usermedia-screen-capturing');
app.commandLine.appendSwitch('allow-http-screen-capture');

let win = null;
/** @type {import('child_process').ChildProcess | null} */
let overlayProcess = null;
/** @type {{ proc: import('child_process').ChildProcess, controlDir: string, monitorIndex: number }[]} */
let overlayHeads = [];
let statusTimer = null;
let commandSeq = 0;
let lastCommandState = null;
let coverAllMonitors = false;
let remoteView = null;


// ---------------------------------------------------------------------------
// Display list from Electron (available before the native engine starts)
// ---------------------------------------------------------------------------
function listElectronDisplays() {
  try {
    const primary = screen.getPrimaryDisplay();
    const all = screen.getAllDisplays();
    // Put primary first so a default monitor index of 0 targets the primary
    // display before the engine publishes its DXGI-ordered list.
    const ordered = [
      primary,
      ...all.filter((d) => d.id !== primary.id)
    ];
    return ordered.map((d, index) => ({
      index,
      name: d.label || `Display ${index + 1}`,
      resolution: `${d.bounds.width}x${d.bounds.height}`,
      isPrimary: d.id === primary.id,
      bounds: { x: d.bounds.x, y: d.bounds.y, width: d.bounds.width, height: d.bounds.height }
    }));
  } catch (err) {
    console.error('[OptiShade] listElectronDisplays failed:', err);
    return [];
  }
}

function primaryMonitorIndex(monitors) {
  if (!monitors || monitors.length === 0) return 0;
  const primary = monitors.find((m) => m.isPrimary);
  return primary ? primary.index : 0;
}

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
function buildCommandText(state, { omitMonitor = false } = {}) {
  const merged = Object.assign({}, lastCommandState, state);
  if (omitMonitor) delete merged.monitor;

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
  return lines.join('\n') + '\n';
}

function writeCommandFile(controlDir, text) {
  try {
    fs.mkdirSync(controlDir, { recursive: true });
    const tmp = path.join(controlDir, 'command.tmp');
    const dest = path.join(controlDir, 'command.ini');
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, dest);
    return true;
  } catch (err) {
    console.error('[OptiShade] Failed to write command file:', err);
    return false;
  }
}

/**
 * Push settings to the engine(s).
 * - cover-all mode: every head gets the same settings (no monitor switch).
 * - single mode: default control dir only.
 * - optional targetMonitor: only that head (per-monitor preset edits).
 */
function writeCommand(state, { targetMonitor = null } = {}) {
  ensureControlDir();
  lastCommandState = Object.assign({}, lastCommandState, state);

  if (overlayHeads.length > 0) {
    let ok = true;
    for (const head of overlayHeads) {
      if (targetMonitor !== null && head.monitorIndex !== targetMonitor) continue;
      // Each head is locked to its --monitor; never send monitor switches.
      const body = buildCommandText(state, { omitMonitor: true });
      if (!writeCommandFile(head.controlDir, body)) ok = false;
    }
    return ok;
  }

  const body = buildCommandText(state, { omitMonitor: false });
  return writeCommandFile(CONTROL_DIR, body);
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

  // Prefer status from the primary head (index 0) when covering all monitors.
  let status = null;
  if (overlayHeads.length > 0) {
    const primaryHead = overlayHeads.find((h) => h.monitorIndex === 0) || overlayHeads[0];
    try {
      const raw = fs.readFileSync(path.join(primaryHead.controlDir, 'status.ini'), 'utf8');
      // Reuse parser via temp read — inline minimal parse by swapping STATUS path
      const prev = STATUS_FILE;
      // readStatus always uses STATUS_FILE; parse manually here
      status = { monitors: [] };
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
      // Any head presenting counts as presenting
      status.presenting = overlayHeads.some((h) => {
        try {
          const s = fs.readFileSync(path.join(h.controlDir, 'status.ini'), 'utf8');
          return /presenting=1/.test(s);
        } catch { return false; }
      });
      status.running = overlayHeads.some((h) => {
        try {
          const s = fs.readFileSync(path.join(h.controlDir, 'status.ini'), 'utf8');
          return /running=1/.test(s);
        } catch { return false; }
      });
      status.coverAll = true;
      status.activeHeads = overlayHeads.length;
    } catch {
      status = readStatus() || {};
    }
  } else {
    status = readStatus() || {};
  }
  if (!status) status = {};
  status.processAlive = overlayHeads.length > 0 || !!overlayProcess;
  status.exeAvailable = !!findOverlayExe();
  if (!status.processAlive) status.running = false;
  status.coverAll = coverAllMonitors && overlayHeads.length > 0;
  status.activeHeads = overlayHeads.length || (overlayProcess ? 1 : 0);

  // Before the engine has published its DXGI monitor list, fall back to the
  // Electron display list so the user can pick the primary monitor and press
  // "Enhance this screen" on first launch.
  if (!status.monitors || status.monitors.length === 0) {
    status.monitors = listElectronDisplays();
    if (typeof status.monitor !== 'number') {
      status.monitor = primaryMonitorIndex(status.monitors);
    }
  }

  // Rising edge of "overlay is on screen" raises the panel; falling edge
  // (bypassed, stopped, monitor switching, engine gone) releases it.
  keepPanelAboveOverlay(status.processAlive && !!status.running && !!status.presenting);

  win.webContents.send('OVERLAY_STATUS', status);
}

// ---------------------------------------------------------------------------
// Engine lifecycle
// ---------------------------------------------------------------------------
function spawnHead(exe, monitorIndex, controlDir, initialState) {
  fs.mkdirSync(controlDir, { recursive: true });
  const seeded = Object.assign({ enabled: true }, initialState);
  delete seeded.monitor;
  delete seeded.coverAll;
  // Write seed command into this head's control dir only
  const body = buildCommandText(seeded, { omitMonitor: true });
  // buildCommandText mutates lastCommandState via caller — write raw:
  writeCommandFile(controlDir, body);

  const args = [
    '--parent-pid', String(process.pid),
    '--control', controlDir,
    '--monitor', String(monitorIndex)
  ];

  const proc = spawn(exe, args, {
    cwd: path.dirname(exe),
    detached: false,
    stdio: 'ignore',
    windowsHide: true
  });

  proc.on('exit', (code) => {
    console.log(`[OptiShade] Overlay head ${monitorIndex} exited with code`, code);
    overlayHeads = overlayHeads.filter((h) => h.proc !== proc);
    if (overlayProcess === proc) overlayProcess = null;
    pushStatus();
  });
  proc.on('error', (err) => {
    console.error(`[OptiShade] Overlay head ${monitorIndex} failed:`, err);
    overlayHeads = overlayHeads.filter((h) => h.proc !== proc);
    if (overlayProcess === proc) overlayProcess = null;
    pushStatus();
  });

  return { proc, controlDir, monitorIndex };
}

function startOverlay(initialState = {}) {
  if (overlayHeads.length > 0 || overlayProcess) {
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
  lastCommandState = null;
  coverAllMonitors = !!initialState.coverAll;

  // Cover-all: one engine process per DXGI-style index 0..N-1 (Electron count
  // is a safe upper bound; each process binds --monitor i). Shared settings
  // are mirrored into every head's command.ini so every screen is enhanced
  // at once with the same preset — no cycling required for coverage.
  const displayCount = Math.max(1, screen.getAllDisplays().length);
  const headCount = coverAllMonitors ? displayCount : 1;

  try {
    for (let i = 0; i < headCount; i++) {
      const controlDir = coverAllMonitors
        ? path.join(CONTROL_DIR, `head_${i}`)
        : CONTROL_DIR;
      // Single-head mode: let the engine pick primary (no --monitor).
      if (!coverAllMonitors) {
        const seeded = Object.assign({ enabled: true }, initialState);
        delete seeded.monitor;
        delete seeded.coverAll;
        writeCommand(seeded);
        const args = ['--parent-pid', String(process.pid), '--control', CONTROL_DIR];
        overlayProcess = spawn(exe, args, {
          cwd: path.dirname(exe),
          detached: false,
          stdio: 'ignore',
          windowsHide: true
        });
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
        break;
      }
      const head = spawnHead(exe, i, controlDir, initialState);
      overlayHeads.push(head);
    }
  } catch (err) {
    stopOverlay();
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }

  return { ok: true, exe, heads: coverAllMonitors ? overlayHeads.length : 1 };
}

function stopOverlay() {
  writeCommand({ quit: true, enabled: false });

  const children = [
    ...overlayHeads.map((h) => h.proc),
    ...(overlayProcess ? [overlayProcess] : [])
  ];

  setTimeout(() => {
    for (const child of children) {
      try {
        if (child && !child.killed) child.kill();
      } catch {
        /* already gone */
      }
    }
  }, 400);

  lastCommandState = null;
  overlayProcess = null;
  overlayHeads = [];
  coverAllMonitors = false;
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
  // Remote-desktop fix: protection is now decided by remote-view.cjs (auto: off while a
  // remote session is active, so the panel is visible remotely). Starts protected
  // only when no remote session is detected.
  remoteView = require('./remote-view.cjs').register({
    ipcMain, app, controlDir: CONTROL_DIR, getWindow: () => win,
    notify: (s) => { if (win && !win.isDestroyed()) win.webContents.send('REMOTE_STATUS', s); }
  });
  win.setContentProtection(false); // remote-view.cjs takes over within ms
  remoteView.start();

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
ipcMain.handle('OVERLAY_INFO', async () => {
  const status = readStatus() || {};
  if (!status.monitors || status.monitors.length === 0) {
    status.monitors = listElectronDisplays();
    if (typeof status.monitor !== 'number') {
      status.monitor = primaryMonitorIndex(status.monitors);
    }
  }
  return {
    exe: findOverlayExe(),
    controlDir: CONTROL_DIR,
    running: overlayHeads.length > 0 || !!overlayProcess,
    status
  };
});

// Remote-desktop fix: window picker for OptiShade's OWN native overlay.
ipcMain.handle('OVERLAY_WINDOWS', async () => {
  try {
    const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false });
    const out = [];
    for (const src of sources) {
      const m = /^window:(\d+):/.exec(src.id);
      const name = (src.name || '').trim();
      if (!m || !name || /opti-?shade/i.test(name)) continue;
      out.push({ hwnd: Number(m[1]), name });
    }
    return out;
  } catch { return []; }
});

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
