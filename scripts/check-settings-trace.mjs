#!/usr/bin/env node
// =============================================================================
// Opti-Shade settings traceability check
//
// Asserts that every control in the settings UI is REAL:
//   - every ShaderParameters key is defined in DEFAULT_SHADER_PARAMS
//   - every preset only touches real keys
//   - every "native" key traces the full path: UI bridge -> command file ->
//     ControlChannel ingest -> ProfileManager profile files -> EffectSettings
//     -> constant-buffer field -> HLSL uniform that is DECLARED and actually
//     READ in a shader pass (in BOTH the .hlsl file and the embedded copy
//     inside ShaderPipeline.cpp, which must stay in sync)
//   - there is no in-app preview and there are no preview-only keys:
//     the removed LUT / bloom / depth-stop keys must not exist anywhere
//     in the schema, defaults, UI or bridge. Every control that exists
//     changes the user's real screen through the native engine.
//   - the HLSL constant-buffer layouts match the C++ CB structs slot-for-slot
//
// Run: node scripts/check-settings-trace.mjs   (exit 1 on any failure)
// =============================================================================

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

const failures = [];
const notes = [];
function check(ok, label) {
  if (ok) notes.push(`  PASS  ${label}`);
  else failures.push(`  FAIL  ${label}`);
}
const count = (hay, needle) => hay.split(needle).length - 1;

// ---------------------------------------------------------------- sources
const typesTs = read('src/types.ts');
const defaultsTs = read('src/data/defaultProfiles.ts');
const bridgeTs = read('src/utils/nativeOverlay.ts');
const controlsTsx = read('src/components/ParameterControls.tsx');
const controlChannelCpp = read('native-windows/src/ControlChannel.cpp');
const profileManagerCpp = read('native-windows/src/ProfileManager.cpp');
const typesH = read('native-windows/include/Types.h');
const pipelineCpp = read('native-windows/src/ShaderPipeline.cpp');
const commonHlsli = read('native-windows/shaders/Common.hlsli');
const profilesJson = JSON.parse(read('native-windows/config/default_profiles.json'));

const passFiles = {
  ColorGradingPS: read('native-windows/shaders/ColorGradingPS.hlsl'),
  ClarityPS: read('native-windows/shaders/ClarityPS.hlsl'),
  AdaptiveSharpenPS: read('native-windows/shaders/AdaptiveSharpenPS.hlsl'),
};
function embedded(name) {
  const m = pipelineCpp.match(new RegExp(name + ' = R"HLSL\\(([\\s\\S]*?)\\)HLSL";'));
  if (!m) throw new Error(`embedded source ${name} not found`);
  return m[1];
}
const embeddedPasses = {
  ColorGradingPS: embedded('g_ColorGradingPSSource'),
  ClarityPS: embedded('g_ClarityPSSource'),
  AdaptiveSharpenPS: embedded('g_AdaptiveSharpenPSSource'),
};
const embeddedCommon = embedded('g_CommonHLSL');

// ------------------------------------------------------- settings key sets
// key -> { cb: HLSL uniform in a constant buffer, pass: native pass that reads it,
//          webgl: WebGL uniform name }
const NATIVE_KEYS = {
  intensity:            { cb: 'g_Intensity',            pass: 'ColorGradingPS',    webgl: 'u_intensity' },
  exposure:             { cb: 'g_Exposure',             pass: 'ColorGradingPS',    webgl: 'u_exposure' },
  brightness:           { cb: 'g_Brightness',           pass: 'ColorGradingPS',    webgl: 'u_brightness' },
  contrast:             { cb: 'g_Contrast',             pass: 'ColorGradingPS',    webgl: 'u_contrast' },
  gamma:                { cb: 'g_Gamma',                pass: 'ColorGradingPS',    webgl: 'u_gamma' },
  saturation:           { cb: 'g_Saturation',           pass: 'ColorGradingPS',    webgl: 'u_saturation' },
  vibrance:             { cb: 'g_Vibrance',             pass: 'ColorGradingPS',    webgl: 'u_vibrance' },
  hue:                  { cb: 'g_HueAngle',             pass: 'ColorGradingPS',    webgl: 'u_hue' },
  temperature:          { cb: 'g_Temperature',          pass: 'ColorGradingPS',    webgl: 'u_temperature' },
  tint:                 { cb: 'g_Tint',                 pass: 'ColorGradingPS',    webgl: 'u_tint' },
  highlights:           { cb: 'g_Highlights',           pass: 'ColorGradingPS',    webgl: 'u_highlights' },
  shadows:              { cb: 'g_Shadows',              pass: 'ColorGradingPS',    webgl: 'u_shadows' },
  blacks:               { cb: 'g_Blacks',               pass: 'ColorGradingPS',    webgl: 'u_blacks' },
  whites:               { cb: 'g_Whites',               pass: 'ColorGradingPS',    webgl: 'u_whites' },
  dehaze:               { cb: 'g_Dehaze',               pass: 'ColorGradingPS',    webgl: 'u_dehaze' },
  midtonePunch:         { cb: 'g_MidtonePunch',         pass: 'ColorGradingPS',    webgl: 'u_midtonePunch' },
  hdrTone:              { cb: 'g_HdrTone',              pass: 'ColorGradingPS',    webgl: 'u_hdrTone' },
  skinWarmth:           { cb: 'g_SkinWarmth',           pass: 'ColorGradingPS',    webgl: 'u_skinWarmth' },
  vignetteIntensity:    { cb: 'g_VignetteIntensity',    pass: 'ColorGradingPS',    webgl: 'u_vignetteIntensity' },
  grainIntensity:       { cb: 'g_FilmGrainIntensity',   pass: 'ColorGradingPS',    webgl: 'u_grainIntensity' },
  debandEnabled:        { cb: 'g_DebandEnabled',        pass: 'ColorGradingPS',    webgl: 'u_debandEnabled' },
  sharpenStrength:      { cb: 'g_SharpenStrength',      pass: 'AdaptiveSharpenPS', webgl: 'u_sharpenStrength' },
  sharpenRadius:        { cb: 'g_SharpenRadius',        pass: 'AdaptiveSharpenPS', webgl: 'u_sharpenRadius' },
  sharpenThreshold:     { cb: 'g_SharpenThreshold',     pass: 'AdaptiveSharpenPS', webgl: 'u_sharpenThreshold' },
  sharpenEdgeSensitivity: { cb: 'g_SharpenEdgeSensitivity', pass: 'AdaptiveSharpenPS', webgl: 'u_sharpenEdgeSensitivity' },
  clarityStrength:      { cb: 'g_ClarityStrength',      pass: 'ClarityPS',         webgl: 'u_clarityStrength' },
  clarityRadius:        { cb: 'g_ClarityRadius',        pass: 'ClarityPS',         webgl: 'u_clarityRadius' },
  clarityThreshold:     { cb: 'g_ClarityThreshold',     pass: 'ClarityPS',         webgl: 'u_clarityThreshold' },
  textureStrength:      { cb: 'g_Texture',              pass: 'ClarityPS',         webgl: 'u_textureAmount' },
  localTone:            { cb: 'g_LocalTone',            pass: 'ClarityPS',         webgl: 'u_localTone' },
  skinStructure:        { cb: 'g_SkinStructure',        pass: 'ClarityPS',         webgl: 'u_skinStructure' },
  skinSmoothness:       { cb: 'g_SkinSmoothness',       pass: 'ClarityPS',         webgl: 'u_skinSmoothness' },
};
// Enable flags are gates, not uniforms: they decide whether a pass runs
// (ShaderPipeline) or zero its strength on upload.
const GATE_KEYS = ['sharpenEnabled', 'clarityEnabled', 'vignetteEnabled', 'grainEnabled'];
// Preview-only: real in the WebGL preview, no native pass — must be labelled.
const ALL_KEYS = [...Object.keys(NATIVE_KEYS), ...GATE_KEYS];

// ------------------------------------------------------- 1. schema & defaults
console.log('[1] Settings schema & defaults');
const paramsBlock = typesTs.match(/export interface ShaderParameters \{([\s\S]*?)\n\}/)[1];
for (const key of ALL_KEYS) {
  check(new RegExp(`^\\s*${key}\\??:`, 'm').test(paramsBlock), `ShaderParameters declares ${key}`);
  check(new RegExp(`^\\s*${key}:`, 'm').test(defaultsTs), `DEFAULT_SHADER_PARAMS defines ${key}`);
}
// No orphan keys in the interface that nobody traces:
const declaredKeys = [...paramsBlock.matchAll(/^\s*(\w+)\??:/gm)].map((m) => m[1]);
for (const key of declaredKeys) {
  check(ALL_KEYS.includes(key), `ShaderParameters key ${key} is traced (no orphans)`);
}

// ------------------------------------------------------- 2. presets
console.log('[2] Presets only touch real keys');
const metaKeys = new Set(['id', 'name', 'description', 'category', 'isBuiltin', 'params']);
for (const m of defaultsTs.matchAll(/^\s{2,}(\w+):/gm)) {
  check(ALL_KEYS.includes(m[1]) || metaKeys.has(m[1]), `defaultProfiles.ts key "${m[1]}" is a real settings/profile key`);
}
for (const name of ['Faithful', 'Natural', 'Cinematic', 'Extreme', 'Video', 'Gaming', 'HDR Pop', 'Night / Eye Care']) {
  check(defaultsTs.includes(`name: '${name}'`), `preset "${name}" exists`);
}

// ------------------------------------------------------- 2b. App wiring
console.log('[2b] App wiring: the overlay bar receives the live params');
const appTsx = read('src/App.tsx');
const barStart = appTsx.indexOf('<NativeOverlayBar');
const barEnd = appTsx.indexOf('/>', barStart);
check(barStart !== -1 && barEnd !== -1 && appTsx.slice(barStart, barEnd).includes('params={params}'),
  'App passes params={params} to NativeOverlayBar (start/apply crash without it)');

// ------------------------------------------------------- 3. native path
console.log('[3] Native path: UI -> bridge -> engine -> CB -> shader');
for (const [key, spec] of Object.entries(NATIVE_KEYS)) {
  check(new RegExp(`^\\s*${key}:`, 'm').test(bridgeTs), `bridge sends ${key}`);
  check(controlChannelCpp.includes(`key == "${key}"`), `ControlChannel ingests ${key}`);
  check(profileManagerCpp.includes(`(obj, "${key}"`), `ProfileManager loads ${key}`);
  check(profileManagerCpp.includes(`\\"${key}\\"`), `ProfileManager saves ${key}`);
  check(new RegExp(`\\b${key}\\b`).test(typesH), `EffectSettings has ${key}`);
  check(commonHlsli.includes(spec.cb), `Common.hlsli declares ${spec.cb} (${key})`);
  check(embeddedCommon.includes(spec.cb), `embedded Common declares ${spec.cb} (${key})`);
  check(count(passFiles[spec.pass], spec.cb) >= 1, `${spec.pass}.hlsl reads ${spec.cb} (${key})`);
  check(count(embeddedPasses[spec.pass], spec.cb) >= 1, `embedded ${spec.pass} reads ${spec.cb} (${key})`);
}
for (const key of GATE_KEYS) {
  check(new RegExp(`^\\s*${key}:`, 'm').test(bridgeTs), `bridge sends gate ${key}`);
  check(controlChannelCpp.includes(`key == "${key}"`), `ControlChannel ingests gate ${key}`);
  check(profileManagerCpp.includes(`"${key}"`), `ProfileManager handles gate ${key}`);
}
// Pipeline uploads the new CB fields:
for (const field of ['cb->intensity', 'cb->hdrTone', 'cb->skinWarmth', 'cb->localTone', 'cb->skinStructure', 'cb->skinSmoothness']) {
  check(pipelineCpp.includes(field), `ShaderPipeline uploads ${field}`);
}
// Native profile JSON carries every native key in every profile:
for (const profile of profilesJson.profiles) {
  for (const key of [...Object.keys(NATIVE_KEYS), ...GATE_KEYS]) {
    check(Object.prototype.hasOwnProperty.call(profile, key), `default_profiles.json "${profile.name}" has ${key}`);
  }
}

// ------------------------------------------------------- 5. no preview leftovers
console.log('[5] No preview-only leftovers (LUT / bloom / depth-stop are gone)');
const REMOVED_KEYS = ['lutEnabled', 'lutStrength', 'activeLutId', 'bloomEnabled', 'bloomIntensity', 'bloomThreshold', 'depthStopOverlayEnabled', 'depthStopMode', 'depthStopOpacity'];
for (const key of REMOVED_KEYS) {
  check(!new RegExp(`\\b${key}\\b`).test(typesTs), `types.ts has no ${key}`);
  check(!new RegExp(`\\b${key}\\b`).test(defaultsTs), `defaultProfiles.ts has no ${key}`);
  check(!new RegExp(`\\b${key}\\b`).test(controlsTsx), `ParameterControls.tsx has no ${key}`);
  check(!new RegExp(`^\\s*${key}:`, 'm').test(bridgeTs), `bridge has no ${key}`);
}

// ------------------------------------------------------- 6. HLSL <-> embedded sync
console.log('[6] .hlsl files and embedded copies stay in sync');
const stripComments = (s) => s.replace(/\/\/[^\n]*/g, '');
const norm = (s) => stripComments(s).replace(/\s+/g, ' ').trim();
for (const pass of Object.keys(passFiles)) {
  const fileBody = passFiles[pass].split('#include "Common.hlsli"')[1];
  check(norm(fileBody) === norm(embeddedPasses[pass]), `${pass}: file body == embedded body`);
}
for (const cbName of ['CB_ColorEnhance', 'CB_Sharpen', 'CB_Clarity']) {
  const grab = (src) => src.match(new RegExp(`cbuffer ${cbName}[\\s\\S]*?\\n\\};`))[0];
  check(norm(grab(commonHlsli)) === norm(grab(embeddedCommon)), `${cbName}: file == embedded`);
}
for (const helper of ['SkinMask', 'FilmicTone']) {
  check(commonHlsli.includes(` ${helper}(`) && embeddedCommon.includes(` ${helper}(`), `helper ${helper} exists in both Common copies`);
}

// ------------------------------------------------------- 7. CB layout sizes
console.log('[7] Constant-buffer layouts match (HLSL slots == C++ struct slots)');
function hlslSlots(src, cbName) {
  const block = src.match(new RegExp(`cbuffer ${cbName}[^{]*\\{([\\s\\S]*?)\\};`))[1];
  let slots = 0;
  for (const m of block.matchAll(/(float2|float3|float4|float|uint)\s+\w+/g)) {
    slots += m[1] === 'float2' ? 2 : m[1] === 'float3' ? 3 : m[1] === 'float4' ? 4 : 1;
  }
  return slots;
}
function cppSlots(src, structName) {
  const block = src.match(new RegExp(`struct ${structName} \\{([\\s\\S]*?)\\};`))[1];
  let slots = 0;
  for (const m of block.matchAll(/(XMFLOAT2|float|uint32_t)\s+\w+/g)) {
    slots += m[1] === 'XMFLOAT2' ? 2 : 1;
  }
  return slots;
}
for (const [cb, st] of [['CB_ColorEnhance', 'CBColorEnhance'], ['CB_Sharpen', 'CBSharpen'], ['CB_Clarity', 'CBClarity']]) {
  const h = hlslSlots(commonHlsli, cb);
  const c = cppSlots(typesH, st);
  check(h === c && h % 4 === 0, `${cb}: HLSL ${h} slots == C++ ${c} slots (multiple of 4)`);
}

// ------------------------------------------------------- report
console.log('');
for (const line of notes) console.log(line);
if (failures.length) {
  console.log('');
  for (const line of failures) console.log(line);
  console.log(`\nSETTINGS TRACE: ${failures.length} FAILURE(S), ${notes.length} passed`);
  process.exit(1);
}
console.log(`\nSETTINGS TRACE: ALL ${notes.length} CHECKS PASSED`);
