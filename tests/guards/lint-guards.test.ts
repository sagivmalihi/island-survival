/**
 * Proves the architecture lint rules still fire. Each file in guard-fixtures/src breaks (or
 * obeys) one rule; this test lints them with the real eslint.config.js and checks that
 * exactly the expected rules report. `npm run lint` skips guard-fixtures/.
 *
 * Fixture naming: `bad-*.ts` must be reported; `ok-*.ts` and `target.ts` must lint clean
 * (that proves the rules are not too broad). Every fixture file must be listed below.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../..');
const FIXTURES = path.join(ROOT, 'guard-fixtures');

const LAYER = 'boundaries/dependencies';
const GLOBALS = 'no-restricted-globals';

/** Fixture path (relative to guard-fixtures/) -> rules that must report it, and nothing else. */
const EXPECTED: Record<string, { rules: string[]; message?: RegExp }> = {
  // src/sim: imports nothing outside src/sim
  'src/sim/bad-import-render.ts': { rules: [LAYER], message: /src\/sim is pure simulation/ },
  'src/sim/ai/bad-import-ui-from-subfolder.ts': { rules: [LAYER] },
  'src/sim/bad-import-three.ts': { rules: [LAYER], message: /blocked: "three"/ },
  // src/sim: determinism and no browser
  'src/sim/bad-math-random.ts': { rules: ['no-restricted-properties'], message: /seeded RNG/ },
  'src/sim/bad-date.ts': { rules: [GLOBALS], message: /state\.tick/ },
  'src/sim/bad-performance.ts': { rules: [GLOBALS], message: /state\.tick/ },
  'src/sim/bad-set-timeout.ts': { rules: [GLOBALS], message: /Count ticks/ },
  'src/sim/bad-set-interval.ts': { rules: [GLOBALS], message: /Count ticks/ },
  'src/sim/bad-window.ts': { rules: [GLOBALS], message: /without a browser/ },
  'src/sim/bad-document.ts': { rules: [GLOBALS], message: /without a browser/ },
  'src/sim/bad-class.ts': { rules: ['no-restricted-syntax'], message: /plain JSON data/ },
  'src/sim/ok-pure.ts': { rules: [] },
  'src/sim/target.ts': { rules: [] },
  // src/input: only `import type` from src/sim
  'src/input/bad-value-import-sim.ts': { rules: [LAYER], message: /import type/ },
  'src/input/bad-import-render.ts': { rules: [LAYER] },
  'src/input/bad-import-three.ts': { rules: [LAYER] },
  'src/input/ok-type-import-sim.ts': { rules: [] },
  'src/input/target.ts': { rules: [] },
  // src/render: sim + three, never ui/input/app
  'src/render/bad-import-ui.ts': { rules: [LAYER] },
  'src/render/bad-import-input.ts': { rules: [LAYER] },
  'src/render/bad-import-app.ts': { rules: [LAYER] },
  'src/render/ok-sim-and-three.ts': { rules: [] },
  'src/render/target.ts': { rules: [] },
  // src/ui: no three, no render/input/app
  'src/ui/bad-import-three.ts': { rules: [LAYER] },
  'src/ui/bad-import-render.ts': { rules: [LAYER] },
  'src/ui/bad-import-app.ts': { rules: [LAYER] },
  'src/ui/ok-sim.ts': { rules: [] },
  'src/ui/target.ts': { rules: [] },
  // src/app: wires every layer, but no npm packages directly
  'src/app/bad-import-three.ts': { rules: [LAYER] },
  'src/app/bad-import-unknown-folder.ts': { rules: [LAYER, 'boundaries/no-unknown-dependencies'] },
  'src/app/ok-wires-everything.ts': { rules: [] },
  'src/app/target.ts': { rules: [] },
  // Files outside the five layer folders
  'src/stray/bad-unknown-folder.ts': { rules: ['boundaries/no-unknown-files'] },
};

function listFixtures(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((d) => d.isFile() && d.name.endsWith('.ts'))
    .map((d) => path.relative(FIXTURES, path.join(d.parentPath, d.name)).split(path.sep).join('/'))
    .sort();
}

describe('architecture lint rules (guard-fixtures/src)', () => {
  let results: Map<string, ESLint.LintResult>;

  beforeAll(async () => {
    const eslint = new ESLint({ cwd: ROOT, ignore: false });
    const linted = await eslint.lintFiles([path.join(FIXTURES, 'src')]);
    results = new Map(linted.map((r) => [path.relative(FIXTURES, r.filePath).split(path.sep).join('/'), r]));
  });

  it('every fixture file has an expectation, and every expectation has a file', () => {
    expect(listFixtures(path.join(FIXTURES, 'src'))).toEqual(Object.keys(EXPECTED).sort());
  });

  it.each(Object.entries(EXPECTED))('%s', (file, expected) => {
    const result = results.get(file);
    expect(result, `${file} was not linted`).toBeDefined();
    const messages = result?.messages ?? [];
    const fatal = messages.filter((m) => m.fatal === true);
    expect(fatal, 'parse errors in fixture').toEqual([]);
    const rules = [...new Set(messages.map((m) => m.ruleId ?? 'unknown'))].sort();
    expect(rules).toEqual([...expected.rules].sort());
    if (expected.message !== undefined) {
      expect(messages.map((m) => m.message).join('\n')).toMatch(expected.message);
    }
    if (file.split('/').pop()?.startsWith('bad-') === true) expect(expected.rules.length).toBeGreaterThan(0);
  });
});
