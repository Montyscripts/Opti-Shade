import React, { useState, useEffect } from 'react';
import { Power, RotateCcw, X, Monitor, CheckCircle2, AlertTriangle } from 'lucide-react';

interface ExitModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmExit: () => void;
  onResetGammaOnly: () => void;
}

export const ExitModal: React.FC<ExitModalProps> = ({
  isOpen,
  onClose,
  onConfirmExit,
  onResetGammaOnly
}) => {
  const [hasExited, setHasExited] = useState<boolean>(false);

  // Reset the success screen whenever the modal reopens, so a second open
  // starts from the confirm screen instead of the stale "terminated" one.
  useEffect(() => {
    if (isOpen) setHasExited(false);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleExit = () => {
    setHasExited(true);
    onConfirmExit();
  };

  const handleReset = () => {
    onResetGammaOnly();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xl animate-in fade-in duration-200">
      <div className="bg-[#0b0e14] border border-white/[0.1] rounded-2xl w-full max-w-lg p-6 shadow-[0_25px_60px_rgba(0,0,0,0.9),0_0_30px_rgba(239,68,68,0.15)] relative text-zinc-200">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-white/[0.06] transition-colors"
          title="Close dialog"
        >
          <X className="w-5 h-5" />
        </button>

        {!hasExited ? (
          <>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shadow-[0_0_15px_rgba(239,68,68,0.25)]">
                <Power className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white tracking-tight font-display">
                  Exit OptiShade Overlay
                </h3>
                <p className="text-xs text-zinc-400">
                  Restore hardware displays and terminate active overlay session
                </p>
              </div>
            </div>

            <div className="space-y-3 my-5 text-xs text-zinc-300 bg-black/40 border border-white/[0.06] rounded-xl p-4">
              <div className="flex items-start gap-2.5">
                <Monitor className="w-4 h-4 text-[#00ff66] shrink-0 mt-0.5" />
                <span>
                  <strong>Hardware Gamma Restore:</strong> All connected monitors will be cleanly restored to standard Windows factory gamma calibration.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Process Termination:</strong> Any background overlay processes or local listeners will be closed with zero leftover background tasks.
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2.5 mt-6 pt-4 border-t border-white/[0.06]">
              <button
                onClick={onClose}
                className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.05] transition-colors order-3 sm:order-1"
              >
                Cancel
              </button>

              <button
                onClick={handleReset}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.1] text-zinc-200 hover:text-white border border-white/[0.08] transition-all order-2"
                title="Reset display color ramps without closing the application"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                Reset Gamma Only
              </button>

              <button
                onClick={handleExit}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.4)] transition-all order-1 sm:order-3"
              >
                <Power className="w-3.5 h-3.5" />
                Exit & Restore Displays
              </button>
            </div>
          </>
        ) : (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#00ff66]/15 border border-[#00ff66]/40 flex items-center justify-center text-[#00ff66] mx-auto shadow-[0_0_20px_rgba(0,255,102,0.3)]">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-white">
              Overlay Terminated & Restored
            </h3>
            <p className="text-xs text-zinc-400 max-w-sm mx-auto">
              Hardware gamma ramps across all connected displays have been restored to standard factory calibration.
            </p>
            <div className="pt-2">
              <button
                onClick={() => {
                  window.close();
                  onClose();
                }}
                className="px-5 py-2 rounded-xl text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.12] text-white border border-white/[0.1] transition-all"
              >
                Close Window
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
