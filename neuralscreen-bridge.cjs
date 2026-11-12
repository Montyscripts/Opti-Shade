// ==============================================================================
// OptiShade - NeuralScreen integration (main process)
//
// Additive module: launches the bundled NeuralScreen engine, feeds it live
// settings through a command file and reads its status file. Nothing here
// touches the native OptiShade overlay code paths.
// ==============================================================================

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const BRIDGE_DIR = path.join(process.env.LOCALAPPDATA || require('os').tmpdir(), 'OptiShade', 'neuralscreen');

let proc = null;
let seq = 0;
let lastState = {};
let timer = null;
let getWindow = () => null;

function findDir() {
  const candidates = [
    process.env.OPTISHADE_NEURALSCREEN_DIR,
    path.join(__dirname, 'neuralscreen'),
    path.join(__dirname, 'NeuralScreen'),
    path.join(__dirname, '..', 'NeuralScreen')
  ].filter(Boolean);
  return candidates.find((d) => fs.existsSync(path.join(d, 'main.py'))) || null;
}

function missingFiles(dir) {
  const need = [
    path.join('native', 'nvngx_dlssnr.dll'),
    path.join('native', 'nvngx.dll'),
    'optishade_bridge.py'
  ];
  return need.filter((f) => !fs.existsSync(path.join(dir, f)));
}

function pythonFor(dir) {
  const bundled = path.join(dir, 'runtime', 'pythonw.exe');
  return fs.existsSync(bundled) ? bundled : 'pythonw';
}

function writeCommand(state) {
  try {
    fs.mkdirSync(BRIDGE_DIR, { recursive: true });
    lastState = Object.assign({}, lastState, state);
    const lines = [`seq=${++seq}`];
    for (const [k, v] of Object.entries(lastState)) {
      if (v === undefined || v === null) continue;
      if (typeof v === 'boolean') lines.push(`${k}=${v ? 1 : 0}`);
      else if (typeof v === 'number') lines.push(`${k}=${Number.isFinite(v) ? Math.round(v * 10000) / 10000 : 0}`);
      else lines.push(`${k}=${String(v).replace(/[\r\n]/g, ' ')}`);
    }
    const tmp = path.join(BRIDGE_DIR, 'command.tmp');
    fs.writeFileSync(tmp, lines.join('\n') + '\n', 'utf8');
    fs.renameSync(tmp, path.join(BRIDGE_DIR, 'command.ini'));
    return true;
  } catch (err) {
    console.error('[OptiShade/NeuralScreen] command write failed:', err);
    return false;
  }
}

function readStatus() {
  const status = { alive: false };
  try {
    const raw = fs.readFileSync(path.join(BRIDGE_DIR, 'status.ini'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const k = line.slice(0, eq).trim();
      const v = line.slice(eq + 1).trim();
      if (k === 'profile') status.profile = v;
      else if (k === 'alive' || k === 'nr') status[k] = v === '1';
      else status[k] = Number(v);
    }
  } catch { /* not written yet */ }
  return status;
}

function snapshot() {
  const dir = findDir();
  const status = proc ? readStatus() : { alive: false };
  return {
    found: !!dir,
    dir,
    missing: dir ? missingFiles(dir) : [],
    processAlive: !!proc,
    ...status,
    alive: !!proc && !!status.alive
  };
}

function updateConfig(dir, state) {
  // Keep the in-overlay menu closed at start (Opti-Shade is the control panel)
  // and start at the processing resolution chosen in the UI.
  const file = path.join(dir, 'config.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { cfg = {}; }
  cfg.open_menu_on_start = false;
  if (typeof state.work_scale === 'number') {
    cfg.work_scale = Math.min(1, Math.max(0.1, state.work_scale));
  }
  if (typeof state.profile === 'string' && state.profile) cfg.profile = state.profile;
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function start(state = {}) {
  if (proc) { writeCommand(Object.assign({ enabled: true }, state)); return { ok: true, alreadyRunning: true }; }

  const dir = findDir();
  if (!dir) return { ok: false, error: 'NeuralScreen folder not found. Run Setup-NeuralScreen.bat once (see README-NEURALSCREEN.txt).' };
  const missing = missingFiles(dir);
  if (missing.length) return { ok: false, error: 'NeuralScreen is missing: ' + missing.join(', ') + '. Run Setup-NeuralScreen.bat.' };

  try {
    fs.mkdirSync(BRIDGE_DIR, { recursive: true });
    for (const f of ['status.ini', 'command.ini']) { try { fs.unlinkSync(path.join(BRIDGE_DIR, f)); } catch { /* none */ } }
    lastState = {};
    seq = 0;
    updateConfig(dir, state);
    writeCommand(Object.assign({ enabled: true }, state));

    const logFd = fs.openSync(path.join(BRIDGE_DIR, 'neuralscreen.log'), 'a');
    proc = spawn(pythonFor(dir), ['-u', path.join(dir, 'main.py')], {
      cwd: dir,
      detached: false,
      windowsHide: true,
      stdio: ['ignore', logFd, logFd],
      env: Object.assign({}, process.env, {
        NS_BRIDGE_DIR: BRIDGE_DIR,
        NS_PARENT_PID: String(process.pid)
      })
    });
    const me = proc;
    me.on('exit', (code) => { if (proc === me) proc = null; console.log('[OptiShade/NeuralScreen] exited', code); push(); });
    me.on('error', (err) => { if (proc === me) proc = null; console.error('[OptiShade/NeuralScreen] failed:', err); push(); });
  } catch (err) {
    proc = null;
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return { ok: true, dir };
}

function stop() {
  if (!proc) return { ok: true };
  writeCommand({ quit: true, enabled: false });
  const child = proc;
  setTimeout(() => { try { if (child && child.exitCode === null) child.kill(); } catch { /* gone */ } }, 1500);
  return { ok: true };
}

function push() {
  const win = getWindow();
  if (win && !win.isDestroyed()) win.webContents.send('NS_STATUS', snapshot());
}

async function listWindows(excludePattern) {
  const { desktopCapturer } = require('electron');
  const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false });
  const out = [];
  for (const s of sources) {
    const m = /^window:(\d+):/.exec(s.id);
    const name = (s.name || '').trim();
    if (!m || !name) continue;
    if (excludePattern && excludePattern.test(name)) continue;
    out.push({ hwnd: Number(m[1]), name });
  }
  return out;
}

function register({ ipcMain, app, getWin }) {
  getWindow = getWin;
  ipcMain.handle('NS_WINDOWS', async () => { try { return await listWindows(/opti-?shade/i); } catch { return []; } });
  ipcMain.handle('NS_INFO', async () => snapshot());
  ipcMain.handle('NS_START', async (_e, state) => start(state || {}));
  ipcMain.handle('NS_STOP', async () => stop());
  ipcMain.handle('NS_APPLY', async (_e, state) => ({ ok: proc ? writeCommand(state || {}) : false }));
  timer = setInterval(push, 700);
  app.on('before-quit', () => {
    if (timer) { clearInterval(timer); timer = null; }
    if (proc) { try { writeCommand({ quit: true }); proc.kill(); } catch { /* gone */ } }
  });
}

module.exports = { register, listWindows };
