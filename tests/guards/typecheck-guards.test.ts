/**
 * Proves the compile-time guards still work:
 * - tsconfig.sim.json has no DOM, so browser code in src/sim fails typecheck;
 * - the Json type behind serialize() rejects non-JSON state (a Map);
 * - `npm run typecheck` actually runs tsconfig.sim.json.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../..');

function parsedConfig(name: string): ts.ParsedCommandLine {
  const parsed = ts.getParsedCommandLineOfConfigFile(
    path.join(ROOT, name),
    {},
    {
      ...ts.sys,
      onUnRecoverableConfigFileDiagnostic: (d) => {
        throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
      },
    },
  );
  if (parsed === undefined) throw new Error(`could not read ${name}`);
  return parsed;
}

function compileErrors(file: string, options: ts.CompilerOptions): string[] {
  const program = ts.createProgram({ rootNames: [path.join(ROOT, file)], options });
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

describe('tsconfig.sim.json', () => {
  const sim = parsedConfig('tsconfig.sim.json');

  it('covers every file in src/sim and nothing else', () => {
    const files = sim.fileNames.map((f) => path.relative(ROOT, f).split(path.sep).join('/'));
    expect(files).toContain('src/sim/step.ts');
    expect(files).toContain('src/sim/ai/index.ts');
    expect(files.every((f) => f.startsWith('src/sim/'))).toBe(true);
  });

  it('has no DOM: using document in sim code fails typecheck', () => {
    const errors = compileErrors('guard-fixtures/src/sim/bad-document.ts', sim.options);
    expect(errors.join('\n')).toMatch(/Cannot find name 'document'/);
  });

  it('control: the same file compiles with the browser tsconfig', () => {
    const browser = parsedConfig('tsconfig.json');
    expect(compileErrors('guard-fixtures/src/sim/bad-document.ts', browser.options)).toEqual([]);
  });

  it('is run by `npm run typecheck`', () => {
    const pkg = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts.typecheck).toContain('tsc -p tsconfig.sim.json');
    expect(pkg.scripts.lint).toContain('--max-warnings 0');
  });
});

describe('JSON-only GameState', () => {
  it('rejects a GameState that carries a Map', () => {
    const sim = parsedConfig('tsconfig.sim.json');
    const errors = compileErrors('guard-fixtures/typecheck/bad-state-not-json.ts', sim.options);
    expect(errors.join('\n')).toMatch(/is not assignable to type 'Json'/);
  });
});
