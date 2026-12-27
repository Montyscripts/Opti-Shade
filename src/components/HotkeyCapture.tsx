import React, { useEffect, useRef, useState } from 'react';
import { specFromKeyEvent } from '../utils/hotkeys';

interface HotkeyCaptureProps {
  value: string;
  onChange: (spec: string) => void;
  /** Tailwind text colour class for the resting value, e.g. 'text-[#00ff66]'. */
  valueClassName?: string;
}

/**
 * Press-to-set hotkey field. Click it, then press the actual keys — the
 * combo is recorded into the field. Nobody should have to type "Ctrl+Alt+E"
 * by hand and hope the spelling is one the engine understands.
 *
 * While capturing:
 * - pressing a full combo saves it
 * - Escape (alone) cancels and restores the old value
 * - Backspace / Delete (alone) clears the binding ("None")
 * - clicking away cancels
 */
export const HotkeyCapture: React.FC<HotkeyCaptureProps> = ({
  value,
  onChange,
  valueClassName = 'text-zinc-200'
}) => {
  const [capturing, setCapturing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!capturing) return;

    const stop = (commit: string | null) => {
      if (commit !== null) onChange(commit);
      setCapturing(false);
      setPending(null);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      // Cancel / clear only when pressed with NO modifiers held, so
      // Ctrl+Alt+Esc and Ctrl+Alt+Del-style combos can still be captured.
      const noMods = !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
      if (noMods && e.key === 'Escape') {
        stop(null);
        return;
      }
      if (noMods && (e.key === 'Backspace' || e.key === 'Delete')) {
        stop('');
        return;
      }

      const { spec, pending: held } = specFromKeyEvent(e);
      if (spec) {
        stop(spec);
      } else {
        setPending(held);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      // Released everything without ever pressing a main key: cancel.
      if (!e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
        setCapturing(false);
        setPending(null);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [capturing, onChange]);

  const display = capturing ? pending || 'Press a key…' : value || 'None';

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={() => setCapturing(true)}
      onBlur={() => {
        setCapturing(false);
        setPending(null);
      }}
      title="Click, then press the key combination"
      className={`w-full bg-[#07080d] border rounded-xl px-3 py-2 font-mono font-semibold text-left outline-none transition-colors ${
        capturing
          ? 'border-[#00ff66] text-[#00ff66] shadow-[0_0_10px_rgba(0,255,102,0.25)]'
          : `border-white/[0.08] hover:border-white/25 ${value ? valueClassName : 'text-zinc-500'}`
      }`}
    >
      {display}
    </button>
  );
};
