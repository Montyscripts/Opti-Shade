import JSZip from 'jszip';
import { NATIVE_FILES } from '../data/nativeSourceCode';

// Include all source files under src/ so that a downloaded ZIP is a 100% complete, runnable project
const srcModules = import.meta.glob<string>(
  [
    '../*.{ts,tsx,css,d.ts}',
    '../components/*.tsx',
    '../data/defaultProfiles.ts',
    '../utils/testSources.ts',
    '../utils/webglShaderPipeline.ts',
    '../utils/zipExport.ts'
  ],
  { query: '?raw', import: 'default', eager: true }
);

export async function downloadNativeProjectZip(): Promise<void> {
  const zip = new JSZip();

  // Add files to root of the ZIP so overlay.bat and run_localhost.bat are immediately visible
  for (const file of NATIVE_FILES) {
    zip.file(file.path, file.content);
  }

  // Add all src/ files so npm install && npm run dev works out-of-the-box from clean download
  for (const [filePath, content] of Object.entries(srcModules)) {
    // Normalize relative path: "../components/Header.tsx" -> "src/components/Header.tsx"
    const cleanPath = filePath.replace(/^\.\.\//, '');
    zip.file(`src/${cleanPath}`, content);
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
