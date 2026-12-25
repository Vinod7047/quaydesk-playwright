import js from '@eslint/js';
import playwright from 'eslint-plugin-playwright';
import tseslint from 'typescript-eslint';

const browser = Object.fromEntries(['document', 'window', 'location', 'fetch', 'sessionStorage', 'setTimeout', 'clearTimeout',
  'URLSearchParams', 'parent'].map((name) => [name, 'readonly']));

export default tseslint.config(
  { ignores: ['node_modules', '.features-gen', 'playwright-report', 'test-results', 'blob-report'] },
  js.configs.recommended,
  { files: ['public/**/*.js'], languageOptions: { globals: browser } },
  { files: ['*.js', 'server/**/*.js', 'tests/**/*.js'], languageOptions: { globals: { process: 'readonly', console: 'readonly', Buffer: 'readonly' } } },
  { files: ['**/*.ts'], extends: [tseslint.configs.recommendedTypeChecked], languageOptions: { parserOptions: { projectService: true } } },
  {
    // A forgotten "await" is the most common Playwright mistake. This rule catches it.
    files: ['tests/**/*.ts'],
    extends: [playwright.configs['flat/recommended']],
    rules: { '@typescript-eslint/no-floating-promises': 'error' },
  },
  // Cucumber steps hold the assertions, so there is no test block around them.
  { files: ['tests/bdd/steps.ts'], rules: { 'playwright/no-standalone-expect': 'off' } },
);
