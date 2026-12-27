# Opti-Shade — Fix & Audit Log

## Dec 27, 2026 — Full-application audit (v1.0.7)

A three-pass audit of the whole product (control panel UI, native C++ engine,
build/installer/packaging) after repeated rounds of small patches. Everything
below was found by tracing code end-to-end and fixed in one round.

### Fake or lying UI — removed or made real
- **Click-Through toggle did nothing** (wrote localStorage only). Removed —
  the overlay is click-through by design; the Settings panel now says so.
- **"Reset Gamma Only" claimed a factory gamma restore no code performed.**
  Opti-Shade never touches Windows gamma ramps. The button is now
  "Reset Settings" (restores the active profile's values), and the exit
  dialog describes honestly what quitting does.
- **Bloom** had no working path to any shader and no panel control — the
  last copy claiming it (a performance-mode description, page metadata)
  was corrected; the dormant engine fields are documented as round-trip
  only.
- **"Fastest" mode silently disabled the Clarity slider group** in the
  engine. Settings now states this plainly when Fastest is selected.
- **Hotkey hints were hardcoded** (`Ctrl+Alt+…`) and went stale after any
  rebind. All hints, tooltips and toasts now read the user's actual
  bindings and say "not bound" when a key is cleared.
- **Latency copy** claimed "< 0.5 ms / Zero Latency" end-to-end, which the
  panel's own update batching contradicts. Copy now describes the shader
  pass honestly.
- **HotkeyModal** was an unreachable duplicate of the Settings hotkeys tab
  with invented monitor specs and a "routing" selector that routed
  nothing. Deleted. **DesktopLaunchBanner** (dead code carrying the
  removed ZIP feature and the legacy launcher) deleted.

### Panel ↔ engine agreement
- **Two divergent profile lists unified.** The engine's built-ins
  (HDR Dynamic Expand, Cinema 4K, …) now match the panel's eight
  (Faithful … Night / Eye Care) — same names, order and values — in
  `ProfileManager.cpp` and `config/default_profiles.json`.
- **Active profile persistence fixed:** the id was read at startup but
  never written, and params always initialized from the HDR profile. The
  id is now saved, validated, and used to initialize the sliders.
- **Enabled state syncs back:** toggling/emergency-disabling from a
  global hotkey while the panel is unfocused no longer gets silently
  re-enabled by the panel's next slider move.
- **"Enhancement is live"** now accounts for the bypassed state in both
  the status card and the overlay bar.
- **Preset-scope toggle rebuilds the engine topology while running**
  (previously it changed local state only), and a monitor picked before
  starting is honored in per-monitor mode. The shared-mode "Overlay
  moved" toast (nothing moves in shared mode) was corrected.
- **Hotkey registration failures surface:** the engine publishes
  `hotkey_error` in its status; the panel warns once per failure instead
  of leaving a binding silently dead.

### Engine robustness
- **ResizeBuffers failure** could leave the renderer with no render
  targets (permanent black/frozen overlay). Targets are now rebuilt at
  the old size on failure, with a rollback path.
- **Monitor hotplug handled:** WM_DISPLAYCHANGE now triggers monitor
  re-enumeration, target clamping and re-aim; frame pacing is recomputed
  on every monitor switch (previously set once at startup).
- **Control-channel init failure** aborts startup instead of running an
  uncontrollable overlay; a fresh engine deletes stale `command.ini`
  leftovers, and command sequence numbers are honored so a duplicated
  write can't be applied twice.
- **D3D11 debug layer** is no longer requested unconditionally in
  Release (it taxed every frame on machines with Graphics Tools
  installed); opt in with `OPTISHADE_D3D_DEBUG=1`.
- Dead code removed (unused capture setters/members, a dead timeout in
  the WGC path); empty-list guards added in ProfileManager; the stale
  "not yet compiled" note on the WGC header corrected.

### Build, packaging, repo
- **make-installer.bat no longer skips the engine build** when a staged
  exe exists (the stale-engine trap behind several "the fix didn't make
  it in" rounds). It always builds (CMake is incremental), stages
  shaders **and** `config/`, and now runs `typecheck` + `check:settings`
  before building, so type errors and settings regressions fail loudly.
- **`build/installer.nsh` was gitignored and untracked** while
  electron-builder requires it — clean clones failed at packaging.
  `.gitignore` fixed.
- **Window icon** pointed at a blank PNG; now the real app icon. Window
  title set ("Opti-Shade"), navigation/popup guards added, hotkey-spec
  sanitizing strips newlines. (Sandbox mode was enabled and immediately
  reverted the same day: the preload `require()`s a sibling module,
  which sandboxed preloads cannot load — it killed the bridge.)
- **Legacy C# overlay retired** (`WindowsOverlay.cs`, `overlay.bat`'s
  `[F]` option, the Inno Setup script): a second, gamma-ramp product
  under the same name. The C++ engine is the only overlay.
- Removed: `run_localhost.bat`, the stray tracked `custom_profile.json`,
  the dead `jszip` dependency. Added `@types/react` /
  `@types/react-dom`. CMake now copies `config/` next to the built exe
  and its stale shader comment was corrected; `build.bat` rejects
  Visual Studio 2017 explicitly (the engine needs C++20).
- This file replaced a stale Dec 15 snapshot that predated customizable
  hotkeys, the OSD, the tray and single-instance handling.

## Dec 15, 2026 — Security & correctness review (v1.0.1 era)

Renderer Node access locked down, the unbuildable 3D LUT feature deleted,
HDR flag initialization fixed, per-slider state resets fixed, the broken
in-app ZIP export removed, TypeScript checking restored. (Details in git
history.)
