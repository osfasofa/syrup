// SYRUP lints its own code only. The vendored deck substrate (vendor/sofakit)
// is linted upstream under its own rules — including the audio-thread bans on
// the worklet file — and is pinned by SHA, so re-linting it here would only
// tell us what its own CI already said.
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'vendor/', 'node_modules/', '.vercel/'] },
  ...tseslint.configs.recommended,
  {
    files: ['tests/node/**/*.mjs', 'tests/browser/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', console: 'readonly' },
    },
  },
);
