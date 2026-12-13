import { defineConfig } from 'vitest/config';
import babel, { defineRolldownBabelPreset } from '@rolldown/plugin-babel';

// Why Babel is in this file at all:
//
// Vite 8 replaced its esbuild transformer with OXC. OXC is fast, but
// it does not yet lower TC39 stage-3 native decorators or the
// `accessor` keyword (oxc-project/oxc#9170, Vite 8 migration guide).
// Oriel's Lit cards use exactly that syntax, in 16 source files, so
// under vitest 4 those files reach Node's vm.Script untransformed
// and V8 rejects them outright.
//
// The fix (the workaround recommended in Vite discussion #21891) is
// to leave OXC in charge of everything it can handle and apply
// Babel only where decorators appear. The rolldown `code` filter
// restricts Babel to inputs containing `@`, so plain modules keep
// the fast path and decorated files get TypeScript stripping plus
// the 2023-11 decorator semantics they were written against.
//
// Remove this preset — and the Babel/Rolldown devDependencies —
// once OXC lowers stage-3 decorators natively.
const stage3DecoratorPreset = defineRolldownBabelPreset({
  preset: () => ({
    plugins: [
      '@babel/plugin-transform-typescript',
      ['@babel/plugin-proposal-decorators', { version: '2023-11' }],
    ],
  }),
  rolldown: {
    filter: { code: /@/ },
  },
});

const nodeMajor = Number(process.versions.node.split('.')[0]);

export default defineConfig({
  plugins: [
    babel({
      presets: [stage3DecoratorPreset],
    }),
  ],
  test: {
    // Unit tests live under tests/ and are named *.test.ts;
    // the live-HA suites stay out of this run (they are invoked
    // explicitly, with credentials, outside the unit gate).
    include: ['tests/**/*.test.ts'],

    // happy-dom supplies document, window, customElements and
    // Shadow DOM — enough to mount LitElement cards and assert on
    // them — at roughly a fifth of jsdom's cost for this suite,
    // including the CSSStyleSheet / MutationObserver /
    // MediaQueryList surface Lit expects.
    environment: 'happy-dom',
    globals: false,

    // One shared setup registers LitElement plus lightweight
    // stand-ins for the HA-provided elements (<ha-card>,
    // <ha-icon>, <action-handler>) that do not exist outside HA.
    setupFiles: ['./tests/setup.ts'],

    // Node 25 turned its own Web Storage on by default. Its global
    // `localStorage` is undefined unless --localstorage-file is given,
    // and it shadows happy-dom's, so every test that touches storage
    // throws. Workers on Node 25+ start with it switched off. Older
    // Nodes (CI runs 22) get no flag: Node 20 does not know it.
    execArgv: nodeMajor >= 25 ? ['--no-experimental-webstorage'] : [],

    // Coverage is a reporting aid, not a gate threshold: v8 over
    // the shipped sources, excluding type-only modules and the
    // editor (covered by its own tests elsewhere).
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts', 'src/editor/**', 'src/types/**'],
    },
  },
});
