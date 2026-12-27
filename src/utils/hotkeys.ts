// =============================================================================
// OptiShade - hotkey sets: defaults, persistence, capture formatting, and the
// translation into the engine's command-file keys.
//
// A hotkey "spec" is a human string like "Ctrl+Alt+E" or "F5". The native
// engine parses the exact same format from command.ini (hotkey_* keys), so
// what the user presses here is what the engine registers with Windows.
// =============================================================================

import { HotkeyConfig, HotkeySets } from '../types';

export const DEFAULT_HOTKEYS: HotkeyConfig = {
  toggleKey: 'Ctrl+Alt+E',
  nextProfileKey: 'Ctrl+Alt+Right',
  prevProfileKey: 'Ctrl+Alt+Left',
  resetKey: 'Ctrl+Alt+R',
  emergencyKey: 'Ctrl+Alt+Esc',
  cycleMonitorKey: 'Ctrl+Alt+M',
  prevMonitorKey: 'Ctrl+Alt+Shift+M',
  quitKey: 'Ctrl+Alt+Q'
};

export const EMPTY_HOTKEYS: HotkeyConfig = {
  toggleKey: '',
  nextProfileKey: '',
  prevProfileKey: '',
  resetKey: '',
  emergencyKey: '',
  cycleMonitorKey: '',
  prevMonitorKey: '',
  quitKey: ''
};

/** Field order matches the engine's HotkeyAction list. */
export const HOTKEY_FIELDS: { field: keyof HotkeyConfig; label: string; nativeKey: string }[] = [
  { field: 'toggleKey', label: 'Toggle Enhancement', nativeKey: 'hotkey_toggle' },
  { field: 'emergencyKey', label: 'Emergency Disable', nativeKey: 'hotkey_emergency' },
  { field: 'nextProfileKey', label: 'Next Preset', nativeKey: 'hotkey_next_profile' },
  { field: 'prevProfileKey', label: 'Previous Preset', nativeKey: 'hotkey_prev_profile' },
  { field: 'cycleMonitorKey', label: 'Next Monitor', nativeKey: 'hotkey_next_monitor' },
  { field: 'prevMonitorKey', label: 'Previous Monitor', nativeKey: 'hotkey_prev_monitor' },
  { field: 'resetKey', label: 'Reset Preset', nativeKey: 'hotkey_reset' },
  { field: 'quitKey', label: 'Exit & Close', nativeKey: 'hotkey_quit' }
];

/** Human label for a spec, for hints/tooltips: arrows as glyphs, empty = unbound. */
export function specToLabel(spec: string | undefined): string {
  if (!spec) return 'not bound';
  return spec.replace(/Right/g, '→').replace(/Left/g, '←');
}

const STORAGE_KEY = 'optishade_hotkey_sets';

export function loadHotkeySets(): HotkeySets {
  const sets: HotkeySets = { 0: { ...DEFAULT_HOTKEYS } };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed as Record<string, Partial<HotkeyConfig>>)) {
          const idx = Number(k);
          if (!Number.isFinite(idx) || idx < 0) continue;
          // Merge over the right base so missing fields never become undefined.
          sets[idx] = { ...(idx === 0 ? DEFAULT_HOTKEYS : EMPTY_HOTKEYS), ...v };
        }
      }
    }
  } catch {
    /* corrupted storage -> defaults */
  }
  return sets;
}

export function saveHotkeySets(sets: HotkeySets): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sets));
  } catch {
    /* storage full/blocked: the in-memory sets still apply this session */
  }
}

export function getHotkeySet(sets: HotkeySets, monitorIndex: number): HotkeyConfig {
  return sets[monitorIndex] || (monitorIndex === 0 ? DEFAULT_HOTKEYS : EMPTY_HOTKEYS);
}

/** Translate one set into the flat key=value state the engine reads. Empty
 *  strings are sent on purpose: they tell the engine to unregister. */
export function hotkeysToNativeState(config: HotkeyConfig): Record<string, string> {
  const state: Record<string, string> = {};
  for (const { field, nativeKey } of HOTKEY_FIELDS) {
    state[nativeKey] = config[field] || '';
  }
  return state;
}

// --- capture: KeyboardEvent -> spec string ----------------------------------

const KEY_NAME_MAP: Record<string, string> = {
  ArrowRight: 'Right',
  ArrowLeft: 'Left',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Escape: 'Escape',
  Esc: 'Escape',
  ' ': 'Space',
  Spacebar: 'Space',
  Delete: 'Delete',
  Del: 'Delete',
  Insert: 'Insert',
  Ins: 'Insert',
  Enter: 'Enter',
  Return: 'Enter',
  Backspace: 'Backspace',
  Tab: 'Tab',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Home: 'Home',
  End: 'End'
};

export function normalizeKeyName(key: string): string {
  if (KEY_NAME_MAP[key]) return KEY_NAME_MAP[key];
  if (/^F\d{1,2}$/i.test(key)) return key.toUpperCase();
  if (key.length === 1) return key.toUpperCase();
  return key;
}

function modifiersFromEvent(e: KeyboardEvent): string[] {
  const mods: string[] = [];
  if (e.ctrlKey) mods.push('Ctrl');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  if (e.metaKey) mods.push('Win');
  return mods;
}

function isModifierKey(key: string): boolean {
  return key === 'Control' || key === 'Alt' || key === 'Shift' || key === 'Meta';
}

/**
 * Build a spec from a keydown event.
 * - Returns the spec string when a full combo was pressed.
 * - Returns null with `pending` set to the modifiers held so far when the
 *   user has only pressed modifiers (capture UIs show "Ctrl+Alt+...").
 * - Returns null with `pending` null for keys that cannot be bound.
 */
export function specFromKeyEvent(e: KeyboardEvent): { spec: string | null; pending: string | null } {
  if (isModifierKey(e.key)) {
    const mods = modifiersFromEvent(e);
    return { spec: null, pending: mods.length ? mods.join('+') + '+' : null };
  }
  const key = normalizeKeyName(e.key);
  if (!key || key === 'Dead') return { spec: null, pending: null };
  const mods = modifiersFromEvent(e);
  return { spec: [...mods, key].join('+'), pending: null };
}

/** True when a live keyboard event matches a stored spec (panel shortcuts). */
export function eventMatchesSpec(e: KeyboardEvent, spec: string | undefined): boolean {
  if (!spec) return false;
  const parts = spec.split('+').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  const key = parts[parts.length - 1];
  const mods = parts.slice(0, -1).map((m) => m.toLowerCase());
  if (e.ctrlKey !== mods.includes('ctrl')) return false;
  if (e.altKey !== mods.includes('alt')) return false;
  if (e.shiftKey !== mods.includes('shift')) return false;
  if (e.metaKey !== (mods.includes('win') || mods.includes('meta'))) return false;
  return normalizeKeyName(e.key).toLowerCase() === key.toLowerCase();
}
