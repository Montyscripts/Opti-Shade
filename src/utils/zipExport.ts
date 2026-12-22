import JSZip from 'jszip';
import { NATIVE_FILES } from '../data/nativeSourceCode';

// Include source files via glob patterns for whole folders (utils/, data/,
// native-windows/src/, native-windows/include/, ...) instead of naming
// files one by one, so the export list cannot drift out of date again when
// a file is added or renamed. Files that the app itself imports — the
// native-overlay bridge (src/utils/nativeOverlay.ts), the code-viewer data
// module (src/data/nativeSourceCode.ts), the Electron entry points
// (main.cjs, preload.cjs, remote-view*.cjs), the native control-channel and
// window-capture sources (ControlChannel.cpp, WgcWindowCapture.cpp and
// their headers, plus the other native sources), README, LICENSE and the
// launcher scripts — must all be in the ZIP, or the "runnable project"
// claim is false.
const srcModules = import.meta.glob<string>(
  [
    '../*.{ts,tsx,css,d.ts}',
    '../components/*.tsx',
    // Whole-folder globs: every current and future file under utils/ and data/
    '../utils/*.ts',
    '../data/*.ts',
    // Electron entry points and launchers at the repo root
    '../../*.{cjs,bat,md,json,html}',
    // Native engine: every source, header, shader, config and build file
    '../../native-windows/src/*.{cpp,h}',
    '../../native-windows/include/*.h',
    '../../native-windows/shaders/*',
    '../../native-windows/config/*',
    '../../native-windows/engine/*',
    '../../native-windows/*.{txt,bat,md}',
    '../../native-windows/installer/*'
    // NOTE: no '../../shaders/*' — the stale repo-root shader copy was
    // deleted (it had drifted from native-windows/shaders/); the build
    // no longer recreates it.
  ],
  { query: '?raw', import: 'default', eager: true }
);

// Files that MUST be present for the exported project to build and run.
// Verified after the ZIP is assembled; the export refuses to claim
// completeness (and refuses to download) if any of these are missing.
const REQUIRED_ZIP_PATHS = [
  'main.cjs',
  'preload.cjs',
  'remote-view.cjs',
  'remote-view-preload.cjs',
  'overlay.bat',
  'run_localhost.bat',
  'Rebuild_And_Start_OptiShade.bat',
  'package.json',
  'index.html',
  'vite.config.ts',
  'tsconfig.json',
  'README.md',
  'LICENSE',
  'custom_profile.json',
  'src/utils/nativeOverlay.ts',
  'src/utils/zipExport.ts',
  'src/data/nativeSourceCode.ts',
  'src/data/defaultProfiles.ts',
  'native-windows/CMakeLists.txt',
  'native-windows/build.bat',
  'native-windows/README.md',
  'native-windows/installer/installer.iss',
  'native-windows/src/ControlChannel.cpp',
  'native-windows/src/WgcWindowCapture.cpp',
  'native-windows/src/main.cpp',
  'native-windows/src/App.cpp',
  'native-windows/include/ControlChannel.h',
  'native-windows/include/WgcWindowCapture.h',
  'native-windows/include/App.h'
];

export async function downloadNativeProjectZip(): Promise<void> {
  const zip = new JSZip();

  // Add files to root of the ZIP so overlay.bat and run_localhost.bat are immediately visible
  for (const file of NATIVE_FILES) {
    zip.file(file.path, file.content);
  }

  // Add all src/ files and the repo-root / native files above, so
  // npm install && npm run build works out-of-the-box from a clean download.
  for (const [filePath, content] of Object.entries(srcModules)) {
    // Normalize relative path: "../components/Header.tsx" -> "src/components/Header.tsx",
    // "../../native-windows/src/App.cpp" -> "native-windows/src/App.cpp"
    const cleanPath = filePath.replace(/^(\.\.\/)+/, '');
    const zipPath = filePath.startsWith('../../') ? cleanPath : `src/${cleanPath}`;
    zip.file(zipPath, content);
  }

  // Verify completeness before claiming anything: every required path must
  // actually be in the ZIP. If one is missing, fail loudly instead of
  // handing the user an incomplete project labelled "complete".
  const missing = REQUIRED_ZIP_PATHS.filter((p) => !zip.files[p]);
  if (missing.length > 0) {
    throw new Error(
      `OptiShade project export is incomplete — missing from the ZIP: ${missing.join(', ')}. ` +
      'The download was cancelled so no incomplete project is handed out as "complete".'
    );
  }

  // Generate binary blob
  const content = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 }
  });

  // Trigger download in browser
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'OptiShade-DesktopVisualEnhancement.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
