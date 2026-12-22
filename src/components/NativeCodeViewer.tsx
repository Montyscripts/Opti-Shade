import React, { useState } from 'react';
import {
  Code2,
  FileCode,
  Folder,
  Download,
  Copy,
  Check
} from 'lucide-react';
import { NATIVE_FILES, NativeFile } from '../data/nativeSourceCode';

interface NativeCodeViewerProps {
  onDownloadProjectZip: () => void;
  isZipping: boolean;
}

export const NativeCodeViewer: React.FC<NativeCodeViewerProps> = ({
  onDownloadProjectZip,
  isZipping
}) => {
  const [selectedFile, setSelectedFile] = useState<NativeFile>(NATIVE_FILES[0]);
  const [copied, setCopied] = useState<boolean>(false);
  const [copyFailed, setCopyFailed] = useState<boolean>(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied (permissions, insecure context):
      // report the real failure instead of claiming success.
      setCopyFailed(true);
      setTimeout(() => setCopyFailed(false), 2000);
    }
  };

  const categories = ['Run Scripts', 'Web Studio', 'Build & Packaging', 'Core C++', 'Headers', 'HLSL Shaders', 'Config'] as const;

  return (
    <div className="flex flex-col gap-4 text-zinc-100">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#080b10]/90 border border-white/[0.08] p-4.5 rounded-2xl shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#00ff66]/10 border border-[#00ff66]/30 flex items-center justify-center text-[#00ff66] shadow-[0_0_12px_rgba(0,255,102,0.2)]">
            <Code2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white tracking-tight font-display flex items-center gap-2">
              Windows 11 Native Overlay &amp; Direct3D 11 Codebase
              <span className="text-[10px] font-mono text-[#00ff66] bg-[#00ff66]/10 border border-[#00ff66]/30 px-2 py-0.5 rounded-full shadow-[0_0_8px_rgba(0,255,102,0.15)]">
                MSVC / D3D11 Native
              </span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Production desktop overlay engine with <code className="text-[#00ff66] font-mono font-semibold bg-[#00ff66]/10 px-1.5 py-0.5 rounded border border-[#00ff66]/30">overlay.bat</code> for instant hardware activation and global hotkeys
            </p>
          </div>
        </div>

        <button
          onClick={onDownloadProjectZip}
          disabled={isZipping}
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-extrabold rounded-xl text-xs shadow-[0_0_15px_rgba(0,255,102,0.4)] border border-[#00ff66]/40 transition-all disabled:opacity-50 active:scale-[0.98]"
        >
          <Download className="w-3.5 h-3.5 stroke-[2.5]" />
          {isZipping ? 'Generating ZIP...' : 'Download Standalone Overlay (.ZIP)'}
        </button>
      </div>

      {/* Main Code Studio Split */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">
        {/* Left Sidebar */}
        <div className="bg-[#05070d]/80 border border-white/[0.06] rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
          <div className="text-xs font-semibold text-zinc-300 uppercase tracking-wider px-1 flex items-center gap-2 font-display">
            <Folder className="w-3.5 h-3.5 text-[#00ff66]" />
            Project Hierarchy
          </div>

          <div className="flex flex-col gap-3.5">
            {categories.map((cat) => {
              const filesInCat = NATIVE_FILES.filter((f) => f.category === cat);
              if (filesInCat.length === 0) return null;

              return (
                <div key={cat} className="flex flex-col gap-1">
                  <span className="text-[10px] font-semibold text-zinc-500 px-2 py-0.5 uppercase tracking-wider font-mono">
                    {cat}
                  </span>
                  {filesInCat.map((file) => {
                    const isSelected = selectedFile.path === file.path;
                    return (
                      <button
                        key={file.path}
                        onClick={() => setSelectedFile(file)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-mono transition-all text-left truncate ${
                          isSelected
                            ? 'bg-[#00ff66]/15 text-[#00ff66] border border-[#00ff66]/35 font-semibold shadow-[0_0_8px_rgba(0,255,102,0.2)]'
                            : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                        }`}
                      >
                        <FileCode className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-[#00ff66]' : 'text-zinc-500'}`} />
                        <span className="truncate">{file.name}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>

          <div className="mt-2 pt-3 border-t border-white/[0.06] text-[11px] text-zinc-400 leading-relaxed px-1">
            <span className="font-semibold text-zinc-200">Target Build Toolchain:</span>
            <ul className="mt-1 space-y-0.5 text-zinc-500 font-mono text-[10px]">
              <li>&gt; Windows 11 SDK 10.0.22621+</li>
              <li>&gt; MSVC C++20 Compiler</li>
              <li>&gt; CMake 3.20+</li>
              <li>&gt; Windows .NET csc.exe</li>
            </ul>
          </div>
        </div>

        {/* Right Code Display */}
        <div className="lg:col-span-3 bg-[#05070d] border border-white/[0.06] rounded-2xl overflow-hidden flex flex-col shadow-2xl">
          {/* File Tab Header */}
          <div className="bg-[#080b12] border-b border-white/[0.06] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="text-zinc-500">{selectedFile.category} /</span>
              <span className="text-[#00ff66] font-semibold">{selectedFile.path}</span>
            </div>

            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 hover:text-white rounded-xl text-xs font-medium transition-colors border border-white/[0.08]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#00ff66] stroke-[2.5]" />
                  <span className="text-[#00ff66] font-bold">Copied!</span>
                </>
              ) : copyFailed ? (
                <>
                  <Copy className="w-3.5 h-3.5 text-red-400" />
                  <span className="text-red-400 font-bold">Copy failed</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>

          {/* Code Content with Line Numbers */}
          <div className="p-4 overflow-x-auto font-mono text-xs text-zinc-300 max-h-[640px] leading-relaxed">
            <pre className="flex gap-4">
              <div className="text-zinc-700 select-none text-right font-mono pr-2 border-r border-white/[0.04]">
                {selectedFile.content.split('\n').map((_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <code className="text-zinc-200 whitespace-pre">
                {selectedFile.content}
              </code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
