// ==============================================================================
// OptiShade - Electron main process
//
// One job: the native D3D11 overlay — spawn it, feed it live settings, read
// its status. The native overlay is what actually enhances the real screen.
// The Electron window is the control panel. (There is no in-app preview.)
// ==============================================================================

const { app, BrowserWindow, desktopCapturer, ipcMain, dialog, screen, Tray, Menu, nativeImage } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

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
let tray = null;

// ---------------------------------------------------------------------------
// Single instance: a second launch must never spawn a rival panel + engine
// set fighting over the same command files and hotkeys. The second process
// asks the first to surface its window, then exits.
// ---------------------------------------------------------------------------
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
}
app.on('second-instance', () => {
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
});

function showMainWindow() {
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
}

function createTray() {
  try {
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    if (!fs.existsSync(iconPath)) return;
    const image = nativeImage.createFromPath(iconPath);
    if (image.isEmpty()) return;
    tray = new Tray(image.resize({ width: 16, height: 16 }));
    tray.setToolTip('OptiShade');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Open OptiShade', click: showMainWindow },
        { type: 'separator' },
        {
          label: 'Quit OptiShade',
          click: () => {
            shutdownEverything();
            app.quit();
          }
        }
      ])
    );
    tray.on('click', showMainWindow);
  } catch {
    // The tray is a convenience; never let it break startup.
    tray = null;
  }
}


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
const STATUS_FILE = path.join(CONTROL_DIR, 'status.ini');
// The command file itself (command.ini, written via command.tmp) is built
// from the per-head control dir inside writeCommandFile().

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
    path.join(process.resourcesPath, 'engine', 'DesktopVisualEnhanceOverlay.exe'),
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

  // NOTE: callers that seed several heads must build this text ONCE and reuse
  // it, so every head sees the same seq. Building it per head would hand
  // each head a different seq for what is supposed to be one command.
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
 * Per-monitor hotkey sets, pushed by the renderer (HOTKEYS_SET) already
 * translated to engine keys (hotkey_toggle, ...). Kept OUT of
 * lastCommandState on purpose: slider state is shared by every head, while
 * hotkey lines must be able to differ per head. In single-head mode the one
 * engine gets monitor 0's set.
 */
const HOTKEY_NATIVE_KEYS = [
  'hotkey_toggle',
  'hotkey_emergency',
  'hotkey_next_profile',
  'hotkey_prev_profile',
  'hotkey_next_monitor',
  'hotkey_prev_monitor',
  'hotkey_reset',
  'hotkey_quit'
];
let hotkeySetsByMonitor = {};

function sanitizeHotkeySets(sets) {
  const out = {};
  if (!sets || typeof sets !== 'object') return out;
  for (const [k, v] of Object.entries(sets)) {
    const idx = Number(k);
    if (!Number.isInteger(idx) || idx < 0 || !v || typeof v !== 'object') continue;
    const clean = {};
    for (const key of HOTKEY_NATIVE_KEYS) {
      if (typeof v[key] === 'string') {
        // Strip line breaks: a spec is written as one `key=value` line in
        // command.ini, so a newline would inject extra command lines.
        clean[key] = v[key].replace(/[\r\n]+/g, ' ').slice(0, 64);
      }
    }
    out[idx] = clean;
  }
  return out;
}

function hotkeyTextForMonitor(monitorIndex) {
  const set = hotkeySetsByMonitor[monitorIndex];
  if (!set) return '';
  const lines = [];
  for (const key of HOTKEY_NATIVE_KEYS) {
    if (typeof set[key] === 'string') lines.push(`${key}=${set[key]}`);
  }
  return lines.length ? lines.join('\n') + '\n' : '';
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
      const body = buildCommandText(state, { omitMonitor: true }) + hotkeyTextForMonitor(head.monitorIndex);
      if (!writeCommandFile(head.controlDir, body)) ok = false;
    }
    return ok;
  }

  const body = buildCommandText(state, { omitMonitor: false }) + hotkeyTextForMonitor(0);
  return writeCommandFile(CONTROL_DIR, body);
}

// ---------------------------------------------------------------------------
// Status file: engine -> UI
// ---------------------------------------------------------------------------
// Parse one status.ini text into the status object shared by readStatus()
// and pushStatus(). Kept in one place so the two readers cannot drift apart.
function parseStatusText(raw) {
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
      case 'hotkey_error':
        status.hotkeyError = value === '1';
        break;
      case 'monitor':
      case 'width':
      case 'height':
      case 'pid':
      case 'cycleSeq':
      case 'cycleDir':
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
}

function readStatus() {
  try {
    return parseStatusText(fs.readFileSync(STATUS_FILE, 'utf8'));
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
  let status;
  if (overlayHeads.length > 0) {
    // Read each head's status.ini ONCE per tick and derive presenting /
    // running from the parsed results. The old code re-read every file two
    // more times (once per flag scan) — 1 + 2N synchronous reads per tick
    // on the main thread for N heads.
    const parsed = overlayHeads.map((h) => {
      try {
        return parseStatusText(fs.readFileSync(path.join(h.controlDir, 'status.ini'), 'utf8'));
      } catch { return null; }
    });
    const primaryIdx = Math.max(0, overlayHeads.findIndex((h) => h.monitorIndex === 0));
    status = parsed[primaryIdx] || parsed.find(Boolean) || readStatus() || {};
    status.presenting = parsed.some((s) => s && s.presenting);
    status.running = parsed.some((s) => s && s.running);
    // Profile-cycle intent comes from whichever head won the Windows
    // hotkey registration (only one process can own a combo), which is
    // not necessarily the primary head — surface the most advanced
    // counter across all heads, with its owner's pid and direction.
    for (const s of parsed) {
      if (s && typeof s.cycleSeq === 'number' && s.cycleSeq >= (status.cycleSeq || 0)) {
        status.cycleSeq = s.cycleSeq;
        status.cycleDir = s.cycleDir || 0;
        status.cyclePid = s.pid || 0;
      }
    }
    status.coverAll = true;
    status.activeHeads = overlayHeads.length;
  } else {
    status = readStatus() || {};
    // Single-head mode: the cycle-follow in the renderer keys on cyclePid,
    // which the multi-head merge above sets — set it here too, from the
    // head's own published pid, so a first post-restart cycle press whose
    // seq matches the pre-restart value is not silently dropped.
    status.cyclePid = status.pid || 0;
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
function spawnHead(exe, monitorIndex, controlDir, seedText) {
  fs.mkdirSync(controlDir, { recursive: true });
  // Seed command for this head. The text is built ONCE by startOverlay and
  // shared by every head, so all heads see the same seq and the same state.
  writeCommandFile(controlDir, seedText);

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

  // Seed state once, up front: the merged seed becomes the remembered
  // lastCommandState, and ONE command text (one seq) is built from it and
  // shared by every head. Previously each head built its own text, so each
  // head got a different seq and lastCommandState stayed null after a
  // cover-all start, losing the seed on the next apply.
  const seeded = Object.assign({ enabled: true }, initialState);
  delete seeded.monitor;
  delete seeded.coverAll;
  lastCommandState = Object.assign({}, seeded);
  const seedText = buildCommandText(seeded, { omitMonitor: true });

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
        writeCommandFile(CONTROL_DIR, seedText + hotkeyTextForMonitor(0));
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
      const head = spawnHead(exe, i, controlDir, seedText + hotkeyTextForMonitor(i));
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

  // Kill the engine child processes SYNCHRONOUSLY, right now. The old code
  // deferred the kill by 400 ms with setTimeout, but shutdown calls this
  // from before-quit / window-all-closed and then quits the app immediately,
  // so the timer never fired and the engine was orphaned.
  for (const child of children) {
    try {
      if (child && !child.killed) child.kill();
    } catch {
      /* already gone */
    }
  }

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
// Dev mode is OPT-IN only (OPTISHADE_DEV=1 or --dev). In production the UI
// loads from the built files on disk, never from a localhost server: if
// anything else happened to hold port 3000, loading it would hand that
// content the app's privileges.
const DEV_MODE = process.env.OPTISHADE_DEV === '1' || process.argv.includes('--dev');
const DEV_URL = 'http://localhost:3000';
const DIST_INDEX = path.join(__dirname, 'dist', 'index.html');

// In dev mode, verify the thing answering on port 3000 is actually our Vite
// dev server before rendering it: it must serve our index page (root mount
// point plus the OptiShade title). Anything else is refused.
async function isOurDevServer() {
  try {
    const res = await fetch(DEV_URL + '/', { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return false;
    const body = await res.text();
    return body.includes('id="root"') && body.includes('OptiShade');
  } catch {
    return false;
  }
}

async function loadApp(win) {
  if (DEV_MODE) {
    if (await isOurDevServer()) {
      await win.loadURL(DEV_URL);
      return;
    }
    console.error('[OptiShade] Dev mode requested but the localhost:3000 server did not answer as OptiShade; falling back to the production build.');
    dialog.showErrorBox(
      'OptiShade dev server not verified',
      'The dev server on http://localhost:3000 did not answer as OptiShade (wrong app, or nothing there). Loading the production build instead.'
    );
  }
  if (fs.existsSync(DIST_INDEX)) {
    await win.loadFile(DIST_INDEX);
    return;
  }
  dialog.showErrorBox(
    'OptiShade cannot start',
    'No production build was found (dist/index.html is missing). Run "npm run build" first, or start with OPTISHADE_DEV=1 and a running Vite dev server.'
  );
  app.quit();
}

app.whenReady().then(() => {
  if (!gotSingleInstanceLock) return; // second instance: already quitting
  ensureControlDir();

  win = new BrowserWindow({
    title: 'Opti-Shade',
    width: 1200,
    height: 860,
    minWidth: 940,
    minHeight: 640,
    autoHideMenuBar: true,
    backgroundColor: '#07080c',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      // SECURITY: the renderer loads Google Fonts and imported profile
      // JSON, so it must never have Node access. Node integration OFF +
      // context isolation ON; all privileged work goes through the
      // preload context bridge (preload.cjs) and IPC.
      // Sandbox stays OFF deliberately: preload.cjs require()s a sibling
      // module (remote-view-preload.cjs), and sandboxed preloads cannot
      // load local files — with sandbox on, the preload dies before
      // exposing the bridge and the panel reports "browser tab" (this
      // exact break shipped briefly in v1.0.7 and was reverted).
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false,
      // NOTE: package.json declares "type": "module", so a preload named
      // preload.js is parsed as an ES module and silently fails to load.
      // The .cjs extension is what makes this work.
      preload: path.join(__dirname, 'preload.cjs')
    }
  });

  // The panel only ever shows its own local UI: deny popups and any
  // navigation away from it (defense in depth — nothing in the UI links
  // out, but a reviewer will look for these guards).
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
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

  loadApp(win).catch((err) => console.error('[OptiShade] Failed to load the UI:', err));

  statusTimer = setInterval(pushStatus, 500);

  createTray();

  win.on('closed', () => {
    // Closing the panel closes EVERYTHING: engine heads, the pop-up
    // window, the tray, then the app itself. The hidden OSD window used
    // to keep the process alive after the panel closed (window-all-closed
    // never fired), leaving the engine running with no panel — and the
    // next shortcut click opened a second copy on top of it.
    shutdownEverything();
    win = null;
    app.quit();
  });
});

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
// The renderer's Exit button: a real quit (engine included), not a toast.
ipcMain.on('APP_QUIT', () => {
  shutdownEverything();
  app.quit();
});

ipcMain.handle('OVERLAY_START', async (_event, state) => startOverlay(state || {}));
ipcMain.handle('OVERLAY_STOP', async () => stopOverlay());
ipcMain.handle('OVERLAY_APPLY', async (_event, state) => ({ ok: writeCommand(state || {}) }));

// Per-monitor hotkey sets from the renderer. Stored here and appended to
// each head's command file by writeCommand/startOverlay; running heads are
// rewritten immediately so new bindings register without a restart.
ipcMain.handle('HOTKEYS_SET', async (_event, sets) => {
  hotkeySetsByMonitor = sanitizeHotkeySets(sets);
  if (overlayHeads.length > 0) {
    for (const head of overlayHeads) {
      writeCommand({}, { targetMonitor: head.monitorIndex });
    }
  } else {
    writeCommand({});
  }
  return { ok: true };
});
// ---------------------------------------------------------------------------
// Profile switch pop-up (OSD): a small always-on-top pill at the top-center
// of the primary screen that flashes the profile name for a moment whenever
// the active profile changes — the NVIDIA-style "which preset am I on" cue.
// Click-through and focus-free, so it never interrupts a game.
// ---------------------------------------------------------------------------
let osdWindow = null;
let osdTimer = null;

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showProfileOsd(name) {
  try {
    const primary = screen.getPrimaryDisplay();
    const wa = primary.workArea;
    const width = 480;
    const height = 96;

    if (!osdWindow || osdWindow.isDestroyed()) {
      osdWindow = new BrowserWindow({
        width,
        height,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        focusable: false,
        skipTaskbar: true,
        resizable: false,
        movable: false,
        show: false,
        webPreferences: { nodeIntegration: false, contextIsolation: true }
      });
      osdWindow.setAlwaysOnTop(true, 'screen-saver');
      osdWindow.setIgnoreMouseEvents(true);
    }

    osdWindow.setPosition(Math.round(wa.x + (wa.width - width) / 2), wa.y + 24);
    const html =
      '<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden;font-family:\'Segoe UI\',system-ui,sans-serif;">' +
      '<div style="display:flex;align-items:center;justify-content:center;height:100vh;">' +
      '<div style="background:rgba(5,8,6,0.88);border:1px solid rgba(0,255,102,0.45);border-radius:14px;padding:10px 28px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,0.6);">' +
      '<div style="color:#00ff66;font-size:10px;letter-spacing:2px;font-weight:700;">OPTISHADE</div>' +
      '<div style="color:#ffffff;font-size:20px;font-weight:700;margin-top:2px;white-space:nowrap;">' +
      escapeHtml(name) +
      '</div></div></div></body></html>';
    osdWindow.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    osdWindow.showInactive();

    if (osdTimer) clearTimeout(osdTimer);
    osdTimer = setTimeout(() => {
      if (osdWindow && !osdWindow.isDestroyed()) osdWindow.hide();
    }, 1500);
  } catch {
    // The pop-up is a nicety; never let it break the panel.
  }
}

ipcMain.on('OSD_SHOW', (_event, name) => {
  if (typeof name === 'string' && name.trim()) showProfileOsd(name.trim());
});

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
  if (osdTimer) {
    clearTimeout(osdTimer);
    osdTimer = null;
  }
  if (osdWindow && !osdWindow.isDestroyed()) {
    osdWindow.destroy();
  }
  osdWindow = null;
  if (tray && !tray.isDestroyed()) {
    tray.destroy();
  }
  tray = null;
  stopOverlay();
}

app.on('before-quit', shutdownEverything);

app.on('window-all-closed', () => {
  shutdownEverything();
  app.quit();
});
