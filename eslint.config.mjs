// Oriel's ESLint configuration (flat config, applies to src/**).
//
// Four plugin families are registered:
//   - @typescript-eslint: the recommended TypeScript rule set.
//   - lit: catches Lit template authorship errors — unknown
//     directive bindings, attribute/property mix-ups, mis-quoted
//     values — at lint time instead of as silent render bugs.
//   - lit-a11y: baseline accessibility for those same templates
//     (text alternatives, label association, keyboard parity for
//     click handlers). It exists so the keyboard-activation bug
//     class cannot quietly return to the editor or cards.
//   - security: registered only so its rule names are known to
//     the linter; every rule we use from it is switched off
//     below. Oriel's bracket access reads entity ids that come
//     from HA's typed registry or the dashboard config, never
//     from user-controlled property names, so the previous
//     per-line disable comments were pure noise (audit §2.11).
// Formatting itself is owned by Prettier (eslint-config-prettier
// strips the stylistic rules that would fight it); the rule-set
// spread order below is therefore load-bearing and must not be
// rearranged casually: later sets override earlier ones.
import tseslint from '@typescript-eslint/eslint-plugin';
import tsparser from '@typescript-eslint/parser';
import lit from 'eslint-plugin-lit';
import litA11y from 'eslint-plugin-lit-a11y';
import security from 'eslint-plugin-security';
import prettier from 'eslint-config-prettier';

export default [
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parser: tsparser,
      parserOptions: {
        ecmaVersion: 2020,
        sourceType: 'module',
      },
    },
    plugins: {
      '@typescript-eslint': tseslint,
      security,
      lit,
      'lit-a11y': litA11y,
    },
    rules: {
      // Recommended sets, in override order: TypeScript first,
      // then the two Lit sets, then Prettier's formatting truce.
      ...tseslint.configs.recommended.rules,
      ...lit.configs.recommended.rules,
      ...litA11y.configs.recommended.rules,
      ...prettier.rules,

      // Oriel-maintained overrides on top of the recommended sets.
      // `any` is tolerated at HA-boundary shapes (see the types,
      // which model loose HA payloads deliberately); genuinely
      // unused names still warn, except `_`-prefixed parameters
      // that exist only to satisfy a signature.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],

      // Security plugin: loaded for its rule names, both rules
      // that fired on registry-driven bracket access disabled.
      // Entity ids are sourced from HA's typed registry, so the
      // false-positive density was high and the signal was zero.
      'security/detect-object-injection': 'off',
      'security/detect-non-literal-fs-filename': 'off',

      // Ban the `unsafeHTML(localize(...))` pattern that v4.5.0 §S-1
      // refactored away. The canonical replacement is renderLocalized()
      // from src/utils/safe-localize.ts. Any new call site would
      // re-introduce the translation-XSS sink described in the review.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.name='unsafeHTML'][arguments.0.type='CallExpression'][arguments.0.callee.name='localize']",
          message:
            "unsafeHTML(localize(...)) is banned — translation strings can ship arbitrary HTML and become an XSS sink. Use renderLocalized() from src/utils/safe-localize.ts instead, which only allows <strong> and <em>. See review §S-1.",
        },
      ],
    },
  },
  {
    ignores: ['dist/**', 'node_modules/**'],
  },
];
