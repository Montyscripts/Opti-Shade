// Persisted overlay routing choices (target monitor + click-through), shared
// by SettingsModal and HotkeyModal so both modals read and save the same
// values instead of each keeping a private copy that a save discards.

const MONITOR_KEY = 'optishade_selected_monitor';
const CLICK_THROUGH_KEY = 'optishade_click_through';

export function loadSelectedMonitor(): number {
  try {
    const v = Number(localStorage.getItem(MONITOR_KEY));
    return Number.isInteger(v) && v >= 0 && v <= 2 ? v : 0;
  } catch {
    return 0;
  }
}

export function loadClickThrough(): boolean {
  try {
    return localStorage.getItem(CLICK_THROUGH_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveMonitorSettings(selectedMonitor: number, clickThrough: boolean): void {
  try {
    localStorage.setItem(MONITOR_KEY, String(selectedMonitor));
    localStorage.setItem(CLICK_THROUGH_KEY, clickThrough ? '1' : '0');
  } catch {
    /* ignore */
  }
}
