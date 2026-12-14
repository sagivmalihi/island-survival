/**
 * "No rule may branch on Character.kind": a player and an NPC given the same Intent do the
 * same thing. Creating computer characters (createGame) and clearing them away when they are
 * out for good (population) are the only places allowed to tell them apart. Any comparison
 * with a kind has to spell 'player' or 'npc', so this test looks for those words.
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SIM = path.resolve(import.meta.dirname, '../../src/sim');

/** Files allowed to name a character kind, and why. */
const ALLOWED: Record<string, string> = {
  'types.ts': 'declares CharacterKind',
  'create.ts': 'createGame makes the players and the first NPCs',
  'population.ts': 'clears away and replaces NPCs, far from players',
};

function simFiles(): string[] {
  return readdirSync(SIM, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.ts'))
    .map((f) => f.split(path.sep).join('/'))
    .sort();
}

describe('no rule looks at Character.kind', () => {
  it.each(simFiles())('%s', (file) => {
    const source = readFileSync(path.join(SIM, file), 'utf8');
    const named = /['"`](npc|player)['"`]/.test(source);
    expect(named && !(file in ALLOWED) ? `${file} names a character kind` : 'ok').toBe('ok');
  });

  it('the allow list only names files that exist', () => {
    for (const file of Object.keys(ALLOWED)) expect(simFiles()).toContain(file);
  });
});
