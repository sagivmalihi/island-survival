import { expect, it } from 'vitest';
import journey from '../../native/Tests/journey.json';
import type { IntentMap } from '../../src/sim';
import { duel, IDLE, run, SWING } from './helpers';

// native/Tests/Checks.cs replays this same sequence on the Unity-independent C# runner.
// A quiet arena keeps the two games' maps and spawn locations out of this comparison.
it('agrees with the native slice on the economy, inventory, defeat, respawn and map jump', () => {
  const { state, p1, npc1 } = duel();
  p1.hp = journey.hp;
  p1.lives = journey.lives;
  p1.coins = journey.coins;
  p1.outfitId = 'dragon';
  p1.ownedOutfits = ['dragon'];
  npc1.weaponId = 'sword';
  npc1.inventory = ['sword'];
  npc1.coins = 0;
  state.pickups = [
    { id: 1, kind: 'coin', amount: 1, position: { x: 0, z: 0 } },
    { id: 2, kind: 'teleport', position: { x: 0, z: 0 } },
  ];

  const actions: Record<string, IntentMap> = {
    collect: { p1: IDLE, npc1: IDLE },
    hammer: { p1: { ...IDLE, buy: { kind: 'weapon', weaponId: 'hammer' } }, npc1: IDLE },
    fox: { p1: { ...IDLE, buy: { kind: 'outfit', outfitId: 'fox' } }, npc1: IDLE },
    life: { p1: { ...IDLE, buy: { kind: 'life' } }, npc1: IDLE },
    equip: { p1: { ...IDLE, equip: 'sword' }, npc1: IDLE },
    rival: { p1: IDLE, npc1: SWING },
    wait: { p1: IDLE, npc1: IDLE },
    jump: { p1: { ...IDLE, teleportTo: journey.destination }, npc1: IDLE },
    jumpBack: { p1: { ...IDLE, teleportTo: { x: 0, z: 0 } }, npc1: IDLE },
  };

  for (const check of journey.script) {
    const input = actions[check.action];
    if (input === undefined) throw new Error(check.action);
    run(state, check.tick - state.tick, input);
    expect(state.tick).toBe(check.tick);
    expect(
      {
        ...p1.position,
        hp: p1.hp,
        lives: p1.lives,
        coins: p1.coins,
        gear: p1.weaponId,
        outfit: p1.outfitId,
        crystal: p1.hasTeleport,
        hammer: p1.inventory.includes('hammer'),
        respawn: p1.respawnTicks,
        shield: p1.protectedTicks,
        delay: p1.teleportCooldownTicks,
        reward: npc1.coins,
      },
      check.action,
    ).toMatchObject(check.expect);
  }
});
