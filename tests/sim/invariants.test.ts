/**
 * assertInvariants must actually catch broken states, or the soak test proves nothing.
 * Each case breaks one fact in a healthy mid-game state and expects a precise message.
 */
import { describe, expect, it } from 'vitest';
import { MAX_HP, RESPAWN_TICKS, TELEPORT_COOLDOWN_TICKS, WEAPONS, cloneState } from '../../src/sim';
import type { GameState, OutfitId, Projectile, WeaponId } from '../../src/sim';
import { newGame, run } from './helpers';
import { assertInvariants } from './invariants';

/** list[i], or a test failure if it is missing. */
function at<T>(list: readonly T[], i: number): T {
  const item = list[i];
  if (item === undefined) throw new Error(`no item ${String(i)}`);
  return item;
}

function healthy(): GameState {
  const state = newGame({ npcCount: 4 });
  run(state, 300, {});
  return state;
}

/** Adds a healthy arrow flying from p1's spot, and returns it for breaking. */
function shot(s: GameState): Projectile {
  const p1 = at(s.characters, 0);
  const arrow: Projectile = {
    id: s.nextEntityId,
    ownerId: 'p1',
    weaponId: 'bow',
    position: { ...p1.position },
    velocity: { x: 0, z: WEAPONS.bow.attack.speed },
    ticksLeft: 3,
  };
  s.nextEntityId += 1;
  s.projectiles.push(arrow);
  return arrow;
}

const BREAKS: [string, (s: GameState) => void, RegExp][] = [
  [
    'a projectile outside the world',
    (s) => {
      shot(s).position.x = s.world.bounds.maxX + 0.5;
    },
    /projectile \d+ \(bow\) at .* is outside the world bounds/,
  ],
  [
    'a projectile inside an obstacle',
    (s) => {
      const o = at(s.world.obstacles, 2);
      shot(s).position = { x: o.x, z: o.z };
    },
    /projectile \d+ \(bow\) at .* is inside obstacle 2/,
  ],
  [
    'a projectile at the wrong speed',
    (s) => {
      shot(s).velocity.z = 3;
    },
    /projectile \d+ \(bow\) flies at 3 m\/s, its weapon at 20/,
  ],
  [
    'a projectile with no flight left',
    (s) => {
      shot(s).ticksLeft = 0;
    },
    /projectile \d+ \(bow\) ticksLeft = 0/,
  ],
  [
    'a projectile from a melee weapon',
    (s) => {
      shot(s).weaponId = 'hammer';
    },
    /projectile \d+ \(hammer\) is from a melee weapon/,
  ],
  [
    'a projectile whose owner never existed',
    (s) => {
      shot(s).ownerId = 'npc999';
    },
    /owner npc999 never existed/,
  ],
  [
    'a projectile with a NaN velocity',
    (s) => {
      shot(s).velocity.x = Number.NaN;
    },
    /state\.projectiles\[0\]\.velocity\.x = NaN is not a finite number/,
  ],
  [
    'a teleport cooldown longer than TELEPORT_COOLDOWN_TICKS',
    (s) => {
      Object.assign(at(s.characters, 0), {
        hasTeleport: true,
        teleportCooldownTicks: TELEPORT_COOLDOWN_TICKS + 1,
      });
    },
    /teleportCooldownTicks = \d+, expected 0\.\.\d+/,
  ],
  [
    'a teleport cooldown without the teleport',
    (s) => {
      at(s.characters, 0).teleportCooldownTicks = 5;
    },
    /teleportCooldownTicks = 5, expected 0 without the teleport/,
  ],
  [
    'an inventory without the sword',
    (s) => {
      Object.assign(at(s.characters, 0), { inventory: ['bow'], weaponId: 'bow' });
    },
    /inventory = \["bow"\], expected to hold the sword/,
  ],
  [
    'a sword lying on the ground',
    (s) => {
      const coin = at(s.pickups, 0);
      s.pickups[0] = { id: coin.id, kind: 'weapon', position: coin.position, weaponId: 'sword' };
    },
    /pickup \d+ \(weapon\) lies there with "sword"/,
  ],
  [
    'too many weapons lying around',
    (s) => {
      for (let i = 0; i < 4; i++) {
        const coin = at(s.pickups, i);
        s.pickups[i] = { id: coin.id, kind: 'weapon', position: coin.position, weaponId: 'bow' };
      }
    },
    /weapons lying around, target 3/,
  ],
  [
    'hp above MAX_HP',
    (s) => {
      at(s.characters, 1).hp = MAX_HP + 1;
    },
    /character npc1 hp = 101, expected 0\.\.100/,
  ],
  [
    'negative hp',
    (s) => {
      at(s.characters, 0).hp = -1;
    },
    /character p1 hp = -1/,
  ],
  [
    'NaN somewhere',
    (s) => {
      at(s.characters, 2).facing = Number.NaN;
    },
    /state\.characters\[2\]\.facing = NaN is not a finite number/,
  ],
  [
    '-0 somewhere',
    (s) => {
      at(s.characters, 0).knockback.x = -0;
    },
    /state\.characters\[0\]\.knockback\.x is -0/,
  ],
  [
    'undefined field',
    (s) => {
      (s.characters[0] as unknown as Record<string, unknown>).extra = undefined;
    },
    /state\.characters\[0\]\.extra has a undefined/,
  ],
  [
    'outside the world',
    (s) => {
      at(s.characters, 0).position.x = s.world.bounds.maxX + 1;
    },
    /character p1 at .* is outside the world bounds/,
  ],
  [
    'inside an obstacle',
    (s) => {
      const o = at(s.world.obstacles, 0);
      at(s.characters, 1).position = { x: o.x, z: o.z };
    },
    /character npc1 at .* is inside obstacle 0/,
  ],
  [
    'a coin inside an obstacle',
    (s) => {
      const o = at(s.world.obstacles, 3);
      at(s.pickups, 0).position = { x: o.x, z: o.z };
    },
    /pickup \d+ \(coin\) at .* is inside obstacle 3/,
  ],
  [
    'negative lives',
    (s) => {
      at(s.characters, 0).lives = -1;
    },
    /character p1 lives = -1/,
  ],
  [
    'fractional coins',
    (s) => {
      at(s.characters, 0).coins = 1.5;
    },
    /character p1 coins = 1\.5/,
  ],
  [
    'negative knockouts',
    (s) => {
      at(s.characters, 0).knockouts = -2;
    },
    /character p1 knockouts = -2/,
  ],
  [
    'weapon not owned',
    (s) => {
      at(s.characters, 0).inventory = [];
    },
    /character p1 weaponId = "sword", expected one of its inventory \[\]/,
  ],
  [
    'duplicate weapon',
    (s) => {
      at(s.characters, 0).inventory = ['sword', 'sword'];
    },
    /inventory = \["sword","sword"\], expected no duplicates/,
  ],
  [
    'unknown weapon',
    (s) => {
      at(s.characters, 0).inventory.push('laser' as unknown as WeaponId);
    },
    /expected only known weapons/,
  ],
  [
    'outfit worn but not owned',
    (s) => {
      at(s.characters, 0).ownedOutfits = ['cat'];
    },
    /character p1 outfitId = "dress", expected one of its ownedOutfits \["cat"\]/,
  ],
  [
    'duplicate outfit',
    (s) => {
      at(s.characters, 0).ownedOutfits = ['dress', 'dress'];
    },
    /ownedOutfits = \["dress","dress"\], expected no duplicates/,
  ],
  [
    'unknown outfit',
    (s) => {
      at(s.characters, 0).ownedOutfits.push('robot' as unknown as OutfitId);
    },
    /expected only known outfits/,
  ],
  [
    'negative teleport cooldown',
    (s) => {
      at(s.characters, 0).teleportCooldownTicks = -1;
    },
    /character p1 teleportCooldownTicks = -1, expected 0\.\.240/,
  ],
  [
    'alive with a respawn timer',
    (s) => {
      at(s.characters, 0).respawnTicks = 5;
    },
    /character p1 respawnTicks = 5, expected 0 while alive/,
  ],
  [
    'dead with hp',
    (s) => {
      Object.assign(at(s.characters, 0), { alive: false, respawnTicks: RESPAWN_TICKS });
    },
    /character p1 hp = \d+, expected 0 while knocked out/,
  ],
  [
    'waiting without a timer',
    (s) => {
      Object.assign(at(s.characters, 0), {
        alive: false,
        hp: 0,
        respawnTicks: 0,
        protectedTicks: 0,
        stunTicks: 0,
      });
    },
    /respawnTicks = 0, expected >= 1 while waiting/,
  ],
  [
    'negative cooldown',
    (s) => {
      at(s.characters, 0).cooldownTicks = -1;
    },
    /character p1 cooldownTicks = -1/,
  ],
  [
    'duplicate character id',
    (s) => {
      at(s.characters, 2).id = 'npc1';
    },
    /two characters have id npc1/,
  ],
  [
    'duplicate entity id',
    (s) => {
      at(s.pickups, 1).id = at(s.pickups, 0).id;
    },
    /two entities have id \d+/,
  ],
  [
    'too many living characters',
    (s) => {
      s.spawner.npcTarget = 1;
    },
    /living characters, more than 1 players \+ 1 NPCs/,
  ],
  [
    'a Map in the state',
    (s) => {
      (s as unknown as Record<string, unknown>).lookup = new Map();
    },
    /state\.lookup is not a plain object/,
  ],
];

describe('assertInvariants', () => {
  it('passes a healthy game', () => {
    expect(() => {
      assertInvariants(healthy());
    }).not.toThrow();
  });

  it.each(BREAKS)('catches %s', (_label, breakIt, message) => {
    const state = cloneState(healthy());
    breakIt(state);
    expect(() => {
      assertInvariants(state);
    }).toThrow(message);
  });
});
