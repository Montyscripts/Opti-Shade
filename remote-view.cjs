// ==============================================================================
// OptiShade - remote-desktop visibility fix (main process)
//
// ROOT CAUSE: the control panel called win.setContentProtection(true), which
// sets WDA_EXCLUDEFROMCAPTURE. Windows then leaves the window OUT of every
// capture - including Remote Desktop, AnyDesk, Parsec, TeamViewer, Sunshine,
// Chrome Remote Desktop, OBS - so a remote user sees nothing where the panel is.
//
// The exclusion exists only to stop the local overlay capturing the panel
// (infinite mirror). A remote viewer needs the opposite. So:
//   mode "auto"    (default) protect locally; un-protect while a remote session
//                  or a known remote-control app is active
//   mode "visible" never protect (always viewable remotely)
//   mode "hidden"  always protect (previous behaviour)
// ==============================================================================

const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');

const REMOTE_PROCS = [
  'anydesk.exe', 'teamviewer_service.exe', 'teamviewer.exe', 'parsecd.exe', 'parsec.exe',
  'sunshine.exe', 'sunshinesvc.exe', 'rustdesk.exe', 'remoting_host.exe', 'splashtop', 'srserver.exe',
  'screenconnect.clientservice.exe', 'winvnc.exe', 'tvnserver.exe', 'vncserver.exe', 'uvnc_service.exe',
  'moonlight.exe', 'nvstreamer.exe', 'ammyy', 'dwagent', 'radmin', 'rfusclient.exe', 'logmein', 'gotohttp'
];

let mode = 'auto';            // auto | visible | hidden
let remoteActive = false;
let protectedNow = null;
let timer = null;
let cfgFile = null;
let getWin = () => null;
let onChange = () => {};

function loadMode() {
  try {
    const m = JSON.parse(fs.readFileSync(cfgFile, 'utf8')).mode;
    if (m === 'auto' || m === 'visible' || m === 'hidden') mode = m;
  } catch { /* first run */ }
}
function saveMode() {
  try { fs.mkdirSync(path.dirname(cfgFile), { recursive: true }); fs.writeFileSync(cfgFile, JSON.stringify({ mode })); } catch { /* ignore */ }
}

function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: 4000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => resolve(err ? '' : String(out || '')));
  });
}

let lastTasklistAt = 0;
let lastTasklistText = '';

async function detectRemote() {
  if (process.platform !== 'win32') return false;
  if (/^rdp-/i.test(process.env.SESSIONNAME || '')) return true;
  // Someone RDP'd into this (already running) session after OptiShade started.
  const sessions = await run('query', ['session']);
  if (/rdp-tcp#\d+\s+\S*\s+\d+\s+(active|activ)/i.test(sessions) || /\brdp-tcp#\d+.*\bactive\b/i.test(sessions)) return true;
  // tasklist spawns a child process: cache it for 30 s. Remote-control apps
  // do not appear and disappear within seconds, so re-spawning it on every
  // poll was pure overhead (two child processes every 3 s, forever).
  const now = Date.now();
  if (now - lastTasklistAt > 30000) {
    lastTasklistText = (await run('tasklist', ['/fo', 'csv', '/nh'])).toLowerCase();
    lastTasklistAt = now;
  }
  const tasks = lastTasklistText;
  return REMOTE_PROCS.some((p) => tasks.includes('"' + p) || tasks.includes(p + '"'));
}

function shouldProtect() {
  if (mode === 'visible') return false;
  if (mode === 'hidden') return true;
  return !remoteActive;
}

function apply(force = false) {
  const win = getWin();
  if (!win || win.isDestroyed()) return;
  const want = shouldProtect();
  if (!force && want === protectedNow) return;
  protectedNow = want;
  try { win.setContentProtection(want); } catch (e) { console.error('[OptiShade] setContentProtection failed:', e); }
  onChange();
}

async function refresh() {
  const r = await detectRemote();
  if (r !== remoteActive) { remoteActive = r; }
  apply();
}

function snapshot() {
  return { mode, remoteActive, panelCapturable: protectedNow === false };
}

function register({ ipcMain, app, getWindow, notify, controlDir }) {
  getWin = getWindow;
  onChange = () => notify && notify(snapshot());
  cfgFile = path.join(controlDir, 'remote-view.json');
  loadMode();
  ipcMain.handle('REMOTE_GET', async () => snapshot());
  ipcMain.handle('REMOTE_SET', async (_e, m) => {
    if (m === 'auto' || m === 'visible' || m === 'hidden') { mode = m; saveMode(); await refresh(); apply(true); }
    return snapshot();
  });
  // 10 s poll: remote sessions and remote-control apps do not appear and
  // disappear within seconds, and every poll spawns child processes (see
  // detectRemote's tasklist cache), so 3 s was pure overhead.
  timer = setInterval(refresh, 10000);
  app.on('before-quit', () => { if (timer) clearInterval(timer); });
  return { start: refresh, apply };
}

module.exports = { register, shouldProtect };
