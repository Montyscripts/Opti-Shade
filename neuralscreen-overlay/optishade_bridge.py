"""Opti-Shade <-> NeuralScreen live control bridge (added by Opti-Shade).

Inactive unless Opti-Shade launched us (env NS_BRIDGE_DIR is set), so a
standalone NeuralScreen behaves exactly as before.

Opti-Shade writes  <NS_BRIDGE_DIR>/command.ini  (key=value lines, seq=N).
We answer with    <NS_BRIDGE_DIR>/status.ini.
poll(st) is called from commands.drain_commands - the same place tray and
hotkey commands are handled - so everything runs on the main thread.
"""
from __future__ import annotations

import ctypes
import os
import sys
import time
from pathlib import Path

_BRIDGE_DIR = os.environ.get("NS_BRIDGE_DIR", "").strip()
_PARENT_PID = int(os.environ.get("NS_PARENT_PID", "0") or 0)

POLL_S = 0.10
APPLY_MIN_S = 0.30
STATUS_S = 0.50
PARENT_S = 1.00

_S = {
    "mtime": 0.0, "seq": -1, "t_poll": 0.0, "t_apply": 0.0,
    "t_status": 0.0, "t_parent": 0.0, "want": None, "sent_enabled": None,
    "win_want": None, "sent_window": None,
}


def active() -> bool:
    return bool(_BRIDGE_DIR)


def _parent_alive() -> bool:
    if not _PARENT_PID:
        return True
    try:
        k32 = ctypes.windll.kernel32
        h = k32.OpenProcess(0x00100000, False, _PARENT_PID)  # SYNCHRONIZE
        if not h:
            return False
        try:
            return k32.WaitForSingleObject(h, 0) == 0x102  # WAIT_TIMEOUT
        finally:
            k32.CloseHandle(h)
    except Exception:
        return True


def _read_command() -> dict | None:
    p = Path(_BRIDGE_DIR) / "command.ini"
    try:
        mt = p.stat().st_mtime
    except OSError:
        return None
    if mt == _S["mtime"]:
        return None
    try:
        raw = p.read_text(encoding="utf-8")
    except OSError:
        return None
    _S["mtime"] = mt
    out: dict = {}
    for line in raw.splitlines():
        k, eq, v = line.partition("=")
        if eq:
            out[k.strip()] = v.strip()
    try:
        seq = int(out.get("seq", "0"))
    except ValueError:
        seq = 0
    if seq == _S["seq"]:
        return None
    _S["seq"] = seq
    return out


def _f(d: dict, key: str):
    try:
        v = float(d[key])
        return v if v == v and abs(v) != float("inf") else None
    except (KeyError, ValueError):
        return None


def _merge_want(cmd: dict) -> None:
    w = dict(_S["want"] or {})
    for key in ("intensity", "local_tone", "local_structure", "skin_structure",
                "work_scale"):
        v = _f(cmd, key)
        if v is not None:
            w[key] = v
    if cmd.get("profile"):
        w["profile"] = cmd["profile"]
    _S["want"] = w


def _apply_want(st) -> None:
    import pipeline
    import settings_io
    from settings_io import PROFILES, PARAM_MIN, PARAM_MAX, SKIN_MIN

    want = _S["want"]
    if not want:
        return
    name = want.get("profile") or st.cfg.get("profile", "Natural")
    if name in PROFILES:
        base = dict(PROFILES[name])
    elif name in st.presets:
        base = dict(st.presets[name])
    else:
        name = st.cfg.get("profile", "Natural")
        base = dict(st.params)
    params = dict(base)
    for key in ("intensity", "local_tone", "local_structure", "skin_structure"):
        if key in want:
            lo = SKIN_MIN if key == "skin_structure" else PARAM_MIN
            params[key] = min(PARAM_MAX, max(lo, float(want[key])))

    scale = st.work_scale
    new_small = None
    if "work_scale" in want:
        target = min(1.0, max(settings_io.WORK_SCALE_MIN, float(want["work_scale"])))
        if abs(target - st.work_scale) > 1e-3:
            cap = settings_io.work_scale_cap(st)
            if target > cap + 1e-6:
                scale, new_small = 1.0, False
            else:
                scale, new_small = target, True

    same_params = all(abs(float(params[k]) - float(st.params.get(k, 0.0))) < 1e-3
                      for k in ("intensity", "local_tone", "local_structure",
                                "skin_structure"))
    if same_params and name == st.cfg.get("profile") and new_small is None:
        _S["want"] = None
        return
    pipeline.request_apply(st, scale, name, params, new_small=new_small)
    _S["want"] = None


def _apply_window(st) -> None:
    """Remote-visible mode: capture ONE window instead of the whole screen.

    In whole-screen mode the overlay must be hidden from capture (otherwise it
    would capture itself) - which also hides it from Remote Desktop/AnyDesk/
    Parsec. In window mode NeuralScreen lifts that exclusion, so remote viewers
    see the enhanced window. Same code path as picking the window in the menu.
    """
    hw = _S["win_want"]
    if hw is None:
        return
    if getattr(st, "frame_index", 0) < 3 or getattr(st, "worker_failed", False):
        return  # wait for the first real frames after start-up
    import commands
    cur = int(getattr(st, "window_hwnd", None) or 0)
    if hw == 0:
        if cur:
            commands.apply_menu_action(st, ("button", "window_mode"))
    elif hw != cur:
        if ctypes.windll.user32.IsWindow(ctypes.c_void_p(hw)):
            commands.apply_menu_action(st, ("window", f"{hw:x}: window"))
        else:
            print(f"[bridge] window 0x{hw:X} is gone", file=sys.stderr)
    _S["win_want"] = None


def _write_status(st) -> None:
    p = Path(_BRIDGE_DIR)
    lines = [
        "alive=1",
        f"pid={os.getpid()}",
        f"nr={0 if getattr(st, 'paused', False) else 1}",
        f"profile={st.cfg.get('profile', '')}",
        f"work_scale={getattr(st, 'work_scale', 0):.3f}",
        f"frames={getattr(st, 'frame_index', 0)}",
        f"window_hwnd={int(getattr(st, 'window_hwnd', None) or 0)}",
    ]
    for k in ("intensity", "local_tone", "local_structure", "skin_structure"):
        lines.append(f"{k}={float(st.params.get(k, 0.0)):.3f}")
    try:
        tmp = p / "status.tmp"
        tmp.write_text("\n".join(lines) + "\n", encoding="utf-8")
        os.replace(tmp, p / "status.ini")
    except OSError:
        pass


def poll(st) -> None:
    if not _BRIDGE_DIR:
        return
    now = time.monotonic()

    if now - _S["t_parent"] >= PARENT_S:
        _S["t_parent"] = now
        if not _parent_alive():
            print("[bridge] Opti-Shade is gone - exiting", file=sys.stderr)
            st.running = False
            return

    if now - _S["t_poll"] >= POLL_S:
        _S["t_poll"] = now
        cmd = _read_command()
        if cmd:
            if cmd.get("quit") == "1":
                print("[bridge] quit requested by Opti-Shade")
                st.running = False
                return
            if "enabled" in cmd:
                want_on = cmd["enabled"] == "1"
                if want_on != _S["sent_enabled"]:
                    _S["sent_enabled"] = want_on
                    if want_on == bool(getattr(st, "paused", False)):
                        st.tray_commands.put("toggle")
            sp = _f(cmd, "split")
            if sp is not None:
                st.split_pos = min(1.0, max(0.0, sp))
            _merge_want(cmd)
            if "window_hwnd" in cmd:
                try:
                    hw = int(float(cmd["window_hwnd"]))
                except ValueError:
                    hw = None
                if hw is not None and hw != _S["sent_window"]:
                    _S["sent_window"] = hw
                    _S["win_want"] = hw

    if _S["want"] and now - _S["t_apply"] >= APPLY_MIN_S:
        _S["t_apply"] = now
        try:
            _apply_want(st)
        except Exception as exc:  # never let the bridge break the render loop
            print(f"[bridge] apply failed: {exc}", file=sys.stderr)
            _S["want"] = None

    if _S["win_want"] is not None:
        try:
            _apply_window(st)
        except Exception as exc:
            print(f"[bridge] window switch failed: {exc}", file=sys.stderr)
            _S["win_want"] = None

    if now - _S["t_status"] >= STATUS_S:
        _S["t_status"] = now
        _write_status(st)


class NullTray:
    """Stand-in for TrayController when launched from Opti-Shade.

    Opti-Shade's own section 6 is the control surface in that case, so
    NeuralScreen's own tray icon and right-click menu (branded with the
    perseval_BLR logo) would just be a second, redundant app appearing on
    screen - this keeps every call site working with no icon shown.
    """
    def _set_state(self, **_kw): pass
    def start(self): pass
    def stop(self): pass


class NullTaskbar:
    """Stand-in for TaskbarWindow when launched from Opti-Shade (see NullTray)."""
    def start(self): pass
    def stop(self): pass
