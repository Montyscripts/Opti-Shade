import overlayBat from '../../overlay.bat?raw';
import runLocalhostBat from '../../run_localhost.bat?raw';
import serveLocalhostPs1 from '../../serve_localhost.ps1?raw';
import readmeWindowsTxt from '../../README_WINDOWS.txt?raw';
import windowsOverlayCs from '../../engine/WindowsOverlay.cs?raw';
import customProfileJson from '../../custom_profile.json?raw';
import packageJson from '../../package.json?raw';
import indexHtml from '../../index.html?raw';
import viteConfigTs from '../../vite.config.ts?raw';
import tsConfigJson from '../../tsconfig.json?raw';

import cmakeListsTxt from '../../native-windows/CMakeLists.txt?raw';
import nativeBuildBat from '../../native-windows/build.bat?raw';
import nativeReadmeMd from '../../native-windows/README.md?raw';
import installerIss from '../../native-windows/installer/installer.iss?raw';

import mainCpp from '../../native-windows/src/main.cpp?raw';
import appCpp from '../../native-windows/src/App.cpp?raw';
import captureManagerCpp from '../../native-windows/src/CaptureManager.cpp?raw';
import d3d11RendererCpp from '../../native-windows/src/D3D11Renderer.cpp?raw';
import shaderPipelineCpp from '../../native-windows/src/ShaderPipeline.cpp?raw';
import overlayWindowCpp from '../../native-windows/src/OverlayWindow.cpp?raw';
import hotkeyManagerCpp from '../../native-windows/src/HotkeyManager.cpp?raw';
import profileManagerCpp from '../../native-windows/src/ProfileManager.cpp?raw';
import cubeLutParserCpp from '../../native-windows/src/CubeLutParser.cpp?raw';
import profilerCpp from '../../native-windows/src/Profiler.cpp?raw';

import appH from '../../native-windows/include/App.h?raw';
import typesH from '../../native-windows/include/Types.h?raw';
import captureManagerH from '../../native-windows/include/CaptureManager.h?raw';
import d3d11RendererH from '../../native-windows/include/D3D11Renderer.h?raw';
import shaderPipelineH from '../../native-windows/include/ShaderPipeline.h?raw';
import overlayWindowH from '../../native-windows/include/OverlayWindow.h?raw';
import hotkeyManagerH from '../../native-windows/include/HotkeyManager.h?raw';
import profileManagerH from '../../native-windows/include/ProfileManager.h?raw';
import cubeLutParserH from '../../native-windows/include/CubeLutParser.h?raw';
import profilerH from '../../native-windows/include/Profiler.h?raw';

import commonHlsli from '../../native-windows/shaders/Common.hlsli?raw';
import adaptiveSharpenPS from '../../native-windows/shaders/AdaptiveSharpenPS.hlsl?raw';
import clarityPS from '../../native-windows/shaders/ClarityPS.hlsl?raw';
import colorGradingPS from '../../native-windows/shaders/ColorGradingPS.hlsl?raw';
import lut3DPS from '../../native-windows/shaders/Lut3DPS.hlsl?raw';
import defaultProfilesJson from '../../native-windows/config/default_profiles.json?raw';

export interface NativeFile {
  path: string;
  name: string;
  category: 'Core C++' | 'Headers' | 'HLSL Shaders' | 'Build & Packaging' | 'Config' | 'Run Scripts' | 'Web Studio';
  language: string;
  content: string;
}

export const NATIVE_FILES: NativeFile[] = [
  {
    path: 'overlay.bat',
    name: 'overlay.bat',
    category: 'Run Scripts',
    language: 'bat',
    content: overlayBat
  },
  {
    path: 'run_localhost.bat',
    name: 'run_localhost.bat',
    category: 'Run Scripts',
    language: 'bat',
    content: runLocalhostBat
  },
  {
    path: 'serve_localhost.ps1',
    name: 'serve_localhost.ps1',
    category: 'Run Scripts',
    language: 'powershell',
    content: serveLocalhostPs1
  },
  {
    path: 'package.json',
    name: 'package.json',
    category: 'Web Studio',
    language: 'json',
    content: packageJson
  },
  {
    path: 'index.html',
    name: 'index.html',
    category: 'Web Studio',
    language: 'html',
    content: indexHtml
  },
  {
    path: 'vite.config.ts',
    name: 'vite.config.ts',
    category: 'Web Studio',
    language: 'typescript',
    content: viteConfigTs
  },
  {
    path: 'tsconfig.json',
    name: 'tsconfig.json',
    category: 'Web Studio',
    language: 'json',
    content: tsConfigJson
  },
  {
    path: 'README_WINDOWS.txt',
    name: 'README_WINDOWS.txt',
    category: 'Run Scripts',
    language: 'text',
    content: readmeWindowsTxt
  },
  {
    path: 'engine/WindowsOverlay.cs',
    name: 'WindowsOverlay.cs',
    category: 'Core C++',
    language: 'csharp',
    content: windowsOverlayCs
  },
  {
    path: 'native-windows/CMakeLists.txt',
    name: 'CMakeLists.txt',
    category: 'Build & Packaging',
    language: 'cmake',
    content: cmakeListsTxt
  },
  {
    path: 'native-windows/build.bat',
    name: 'build.bat',
    category: 'Build & Packaging',
    language: 'bat',
    content: nativeBuildBat
  },
  {
    path: 'native-windows/README.md',
    name: 'README.md',
    category: 'Build & Packaging',
    language: 'markdown',
    content: nativeReadmeMd
  },
  {
    path: 'native-windows/installer/installer.iss',
    name: 'installer.iss',
    category: 'Build & Packaging',
    language: 'iss',
    content: installerIss
  },
  {
    path: 'native-windows/src/main.cpp',
    name: 'main.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: mainCpp
  },
  {
    path: 'native-windows/src/App.cpp',
    name: 'App.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: appCpp
  },
  {
    path: 'native-windows/src/CaptureManager.cpp',
    name: 'CaptureManager.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: captureManagerCpp
  },
  {
    path: 'native-windows/src/D3D11Renderer.cpp',
    name: 'D3D11Renderer.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: d3d11RendererCpp
  },
  {
    path: 'native-windows/src/ShaderPipeline.cpp',
    name: 'ShaderPipeline.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: shaderPipelineCpp
  },
  {
    path: 'native-windows/src/OverlayWindow.cpp',
    name: 'OverlayWindow.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: overlayWindowCpp
  },
  {
    path: 'native-windows/src/HotkeyManager.cpp',
    name: 'HotkeyManager.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: hotkeyManagerCpp
  },
  {
    path: 'native-windows/src/ProfileManager.cpp',
    name: 'ProfileManager.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: profileManagerCpp
  },
  {
    path: 'native-windows/src/CubeLutParser.cpp',
    name: 'CubeLutParser.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: cubeLutParserCpp
  },
  {
    path: 'native-windows/src/Profiler.cpp',
    name: 'Profiler.cpp',
    category: 'Core C++',
    language: 'cpp',
    content: profilerCpp
  },
  {
    path: 'native-windows/include/App.h',
    name: 'App.h',
    category: 'Headers',
    language: 'cpp',
    content: appH
  },
  {
    path: 'native-windows/include/Types.h',
    name: 'Types.h',
    category: 'Headers',
    language: 'cpp',
    content: typesH
  },
  {
    path: 'native-windows/include/CaptureManager.h',
    name: 'CaptureManager.h',
    category: 'Headers',
    language: 'cpp',
    content: captureManagerH
  },
  {
    path: 'native-windows/include/D3D11Renderer.h',
    name: 'D3D11Renderer.h',
    category: 'Headers',
    language: 'cpp',
    content: d3d11RendererH
  },
  {
    path: 'native-windows/include/ShaderPipeline.h',
    name: 'ShaderPipeline.h',
    category: 'Headers',
    language: 'cpp',
    content: shaderPipelineH
  },
  {
    path: 'native-windows/include/OverlayWindow.h',
    name: 'OverlayWindow.h',
    category: 'Headers',
    language: 'cpp',
    content: overlayWindowH
  },
  {
    path: 'native-windows/include/HotkeyManager.h',
    name: 'HotkeyManager.h',
    category: 'Headers',
    language: 'cpp',
    content: hotkeyManagerH
  },
  {
    path: 'native-windows/include/ProfileManager.h',
    name: 'ProfileManager.h',
    category: 'Headers',
    language: 'cpp',
    content: profileManagerH
  },
  {
    path: 'native-windows/include/CubeLutParser.h',
    name: 'CubeLutParser.h',
    category: 'Headers',
    language: 'cpp',
    content: cubeLutParserH
  },
  {
    path: 'native-windows/include/Profiler.h',
    name: 'Profiler.h',
    category: 'Headers',
    language: 'cpp',
    content: profilerH
  },
  {
    path: 'native-windows/shaders/Common.hlsli',
    name: 'Common.hlsli',
    category: 'HLSL Shaders',
    language: 'hlsl',
    content: commonHlsli
  },
  {
    path: 'native-windows/shaders/AdaptiveSharpenPS.hlsl',
    name: 'AdaptiveSharpenPS.hlsl',
    category: 'HLSL Shaders',
    language: 'hlsl',
    content: adaptiveSharpenPS
  },
  {
    path: 'native-windows/shaders/ClarityPS.hlsl',
    name: 'ClarityPS.hlsl',
    category: 'HLSL Shaders',
    language: 'hlsl',
    content: clarityPS
  },
  {
    path: 'native-windows/shaders/ColorGradingPS.hlsl',
    name: 'ColorGradingPS.hlsl',
    category: 'HLSL Shaders',
    language: 'hlsl',
    content: colorGradingPS
  },
  {
    path: 'native-windows/shaders/Lut3DPS.hlsl',
    name: 'Lut3DPS.hlsl',
    category: 'HLSL Shaders',
    language: 'hlsl',
    content: lut3DPS
  },
  {
    path: 'native-windows/config/default_profiles.json',
    name: 'default_profiles.json',
    category: 'Config',
    language: 'json',
    content: defaultProfilesJson
  },
  {
    path: 'custom_profile.json',
    name: 'custom_profile.json',
    category: 'Config',
    language: 'json',
    content: customProfileJson
  }
];
