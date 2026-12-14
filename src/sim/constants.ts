/**
 * Fixed numbers of the simulation. Time in src/sim is counted in ticks, never read from a clock.
 * Balance numbers say why they are what they are; docs/DECISIONS.md has the reasoning in short.
 * Weapon numbers live in src/sim/data/weapons.ts, world numbers in src/sim/data/worlds.ts,
 * NPC brain numbers in src/sim/ai/fighter.ts.
 */

/** Simulation ticks per second. */
export const TICK_RATE = 30;

/** Seconds of game time that one call to step() advances. */
export const TICK_DT = 1 / TICK_RATE;

/** Version of the GameState shape. Bump it when the shape changes so old saves are rejected. */
export const SCHEMA_VERSION = 3;

/** Ground speed of a character at full stick, in metres per second. */
export const MOVE_SPEED = 4.5;

/** Every character is a circle of this radius on the ground, for collisions. */
export const CHARACTER_RADIUS = 0.45;

/** Intents with a smaller move magnitude than this do not turn the character. */
export const FACING_DEADZONE = 0.05;

/** Full health. A sword hit takes 25, so four hits knock someone out. */
export const MAX_HP = 100;

/** Lives a player starts with (the brief: 3). */
export const START_LIVES = 3;

/**
 * Lives a computer character starts with. One: an NPC that is knocked out is gone, and the
 * population rule brings a fresh one later, so the world stays full without NPCs that keep
 * coming back to the same fight.
 */
export const NPC_LIVES = 1;

/** How long a knocked-out character is gone before it comes back (3 s): long enough for the poof. */
export const RESPAWN_TICKS = 3 * TICK_RATE;

/**
 * Spawn protection after (re)appearing (2 s): nothing can hurt the character, so nobody is
 * hit the moment they appear. Attacking ends it early, so it cannot be used to win a fight.
 */
export const SPAWN_PROTECTION_TICKS = 2 * TICK_RATE;

/** Hit-stun (0.2 s): a hit character cannot move or swing, and slides back. Makes hits readable. */
export const HIT_STUN_TICKS = 6;

/** How far a hit pushes the target away from the attacker over the hit-stun, in metres. */
export const KNOCKBACK_DISTANCE = 0.8;

/** Coins straight into the pocket for a knock-out (the brief). Worth five coins on the ground. */
export const KNOCKOUT_COINS = 5;

/** Coins in one coin lying on the ground. */
export const COIN_VALUE = 1;

/** A character collects a pickup whose centre is this close to its own centre, in metres. */
export const PICKUP_RADIUS = 0.9;

/** One missing coin comes back every 1.5 s, so the world never runs dry. */
export const COIN_TOP_UP_TICKS = 45;

/** Coins never appear closer than this to another coin, in metres, so they spread out. */
export const COIN_MIN_SPACING = 3;

/**
 * A computer character that is out for good is cleared away when its poof is over
 * (RESPAWN_TICKS), and a fresh one appears this long after that (5 s).
 */
export const NPC_REPLACE_TICKS = 5 * TICK_RATE;

/**
 * Someone coming back appears, if any free spot allows it, at least this far from every
 * other living character, in metres.
 */
export const RESPAWN_CLEAR_DISTANCE = 12;

/** A fresh computer character appears, if any free spot allows it, this far from every player. */
export const NPC_SPAWN_PLAYER_DISTANCE = 25;
