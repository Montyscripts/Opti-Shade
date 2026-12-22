// Minimal ESLint flat config for the Electron main-process files (.cjs).
// The React/TypeScript UI is covered by `npm run typecheck` (tsc --noEmit);
// this config keeps the security-critical main-process scripts lint-clean.
import js from '@eslint/js';

export default [
  js.configs.recommended,
  {
    files: ['**/*.cjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        module: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        process: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        Buffer: 'readonly',
        fetch: 'readonly',
        AbortSignal: 'readonly'
      }
    }
  }
];
