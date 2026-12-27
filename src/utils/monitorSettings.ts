// Remembers which display's hotkey set the Settings form last edited, so
// reopening Settings returns to the same set. This is a form preference
// only — it does not route the overlay anywhere. (The old click-through
// value that lived here was removed: the overlay window is click-through
// by design, and the toggle that wrote it controlled nothing.)

const MONITOR_KEY = 'optishade_selected_monitor';

export function loadSelectedMonitor(): number {
  try {
    const v = Number(localStorage.getItem(MONITOR_KEY));
    return Number.isInteger(v) && v >= 0 && v <= 2 ? v : 0;
  } catch {
    return 0;
  }
}

export function saveSelectedMonitor(selectedMonitor: number): void {
  try {
    localStorage.setItem(MONITOR_KEY, String(selectedMonitor));
  } catch {
    /* ignore */
  }
}
