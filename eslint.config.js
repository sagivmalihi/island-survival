// @ts-check
/**
 * Lint config. Besides style and type-aware checks, this file ENFORCES the architecture:
 *   1. Layer boundaries (who may import whom), via eslint-plugin-boundaries.
 *   2. Determinism bans inside src/sim (no Math.random, clocks, timers, DOM).
 * tests/guards/ proves every one of these rules still fires; if you change a rule here,
 * update guard-fixtures/ and tests/guards/ with it.
 */
import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const LAYERS = ['sim', 'input', 'render', 'ui', 'app'];

/** A layer may import these layers (value or type imports). */
const ALLOWED = {
  sim: ['sim'],
  input: ['input'],
  render: ['render', 'sim'],
  ui: ['ui', 'sim'],
  app: LAYERS,
};

const LAYER_HINT = {
  sim: 'src/sim is pure simulation that must also run on a server: it may import only other src/sim files. Pass data in through GameState/Intent instead.',
  input:
    'src/input turns devices into an Intent: it may import src/input files and `import type` from src/sim, nothing else. Wiring belongs in src/app.',
  render:
    'src/render draws GameState with three.js: it may import src/render, src/sim and three. It must not import src/ui, src/input or src/app; let src/app wire them together.',
  ui: 'src/ui is DOM screens and HUD: it may import src/ui and src/sim. No three.js and no src/render, src/input or src/app; let src/app wire them together.',
  app: 'src/app is the glue layer: it may import every src layer, but no npm package directly (three belongs to src/render).',
};

/** npm packages each layer may import. Anything else needs a deliberate change here. */
const ALLOWED_PACKAGES = {
  sim: [],
  input: [],
  render: ['three', 'three/**'],
  ui: [],
  app: [],
};

const boundaryPolicies = LAYERS.flatMap((layer) => {
  const from = { element: { type: layer } };
  /** @type {any[]} */
  const policies = [
    // Catch-all first, so a blocked import reports this layer's hint. Later policies win.
    {
      from,
      disallow: { dependency: { kind: ['value', 'type', 'typeof'] } },
      message: `${LAYER_HINT[layer]} (blocked: "{{ dependency.source }}")`,
    },
    { from, allow: { to: { element: { types: ALLOWED[layer] } } } },
  ];
  if (layer === 'input') {
    policies.push({
      from,
      allow: { to: { element: { type: 'sim' } }, dependency: { kind: 'type' } },
    });
  }
  const packages = ALLOWED_PACKAGES[layer];
  if (packages.length > 0) {
    policies.push({
      from,
      allow: { to: { module: { origin: 'external', source: packages } } },
    });
  }
  return policies;
});

const SIM_DETERMINISM = {
  clock:
    'The sim has no clock: use state.tick (TICK_DT seconds per tick) and count ticks for timers and cooldowns.',
  random:
    'Use the seeded RNG in src/sim/rng.ts (random(state), randomRange, randomInt, randomPick) so games replay identically.',
  timer:
    'The sim never schedules work: step() is called once per tick by src/app. Count ticks in GameState instead.',
  dom: 'src/sim must run without a browser (future server). Put DOM/browser code in src/ui, src/input or src/app and pass data in via GameState/Intent.',
};

export default tseslint.config(
  {
    ignores: [
      '.claude/**',
      'dist/**',
      'node_modules/**',
      'e2e/screenshots/**',
      'e2e/test-results/**',
      'playwright-report/**',
      'guard-fixtures/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          // Root tool configs are not in any tsconfig's include list; lint them with tsconfig.node.json.
          allowDefaultProject: ['eslint.config.js', 'vite.config.ts', 'playwright.config.ts'],
          defaultProject: 'tsconfig.node.json',
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    rules: {
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // A new weapon kind, event type or screen must break every switch that has to handle it.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
      eqeqeq: ['error', 'always'],
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    // Plain JS config files: no type information.
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: { globals: globals.node },
  },
  {
    // Architecture: layer boundaries for everything under src/.
    files: ['**/src/**/*.ts'],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: { alwaysTryTypes: true } },
      'boundaries/elements': LAYERS.map((layer) => ({ type: layer, pattern: `src/${layer}` })),
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          checkAllOrigins: true,
          checkUnknownLocals: true,
          policies: boundaryPolicies,
        },
      ],
      // Every file under src/ must live in one of the five layer folders, and only import files that do.
      'boundaries/no-unknown-files': 'error',
      'boundaries/no-unknown-dependencies': 'error',
    },
  },
  {
    // Architecture: the simulation is deterministic and runs without a browser.
    files: ['**/src/sim/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: SIM_DETERMINISM.random },
        { object: 'globalThis', message: SIM_DETERMINISM.dom },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: SIM_DETERMINISM.clock },
        { name: 'performance', message: SIM_DETERMINISM.clock },
        { name: 'setTimeout', message: SIM_DETERMINISM.timer },
        { name: 'setInterval', message: SIM_DETERMINISM.timer },
        { name: 'requestAnimationFrame', message: SIM_DETERMINISM.timer },
        { name: 'queueMicrotask', message: SIM_DETERMINISM.timer },
        { name: 'window', message: SIM_DETERMINISM.dom },
        { name: 'document', message: SIM_DETERMINISM.dom },
        { name: 'navigator', message: SIM_DETERMINISM.dom },
        { name: 'localStorage', message: SIM_DETERMINISM.dom },
        { name: 'globalThis', message: SIM_DETERMINISM.dom },
        { name: 'crypto', message: SIM_DETERMINISM.random },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ClassDeclaration, ClassExpression',
          message: 'GameState is plain JSON data: write functions over plain objects, not classes.',
        },
      ],
    },
  },
);
