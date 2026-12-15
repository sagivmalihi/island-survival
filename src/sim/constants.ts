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

/**
 * How far a sword hit (KNOCKBACK_REFERENCE_DAMAGE) pushes the target away over the hit-stun,
 * in metres. Other hits push in proportion to their damage: a hammer blow (35) about 1.1 m, a
 * wand spark (17) about half a metre, so heavy weapons feel heavy.
 */
export const KNOCKBACK_DISTANCE = 0.8;

/** Damage of a hit that pushes exactly KNOCKBACK_DISTANCE (a sword hit). */
export const KNOCKBACK_REFERENCE_DAMAGE = 25;

/** No hit pushes further than this, in metres, however hard it lands. */
export const MAX_KNOCKBACK_DISTANCE = 1.6;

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
 * Nothing (a coin, a weapon, the teleport) appears closer than this to a spawn point or to a
 * living character, in metres: well beyond PICKUP_RADIUS, so nobody gets a pickup for free
 * the moment a game starts, the moment they come back, or the moment a coin is topped up.
 */
export const PICKUP_SPAWN_CLEARANCE = 3;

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

// ---- Shots (src/sim/projectiles.ts) ----

/**
 * Aim assist: a shot goes at an opponent within this many radians either side of the
 * shooter's facing (35 degrees; a 70-degree cone), in range and in clear view. A child aims
 * with a touch stick, so "roughly toward" has to be enough. Applies to everyone alike; NPCs
 * miss because their brain turns them imprecisely, not because the rule treats them apart.
 */
export const AIM_ASSIST_HALF_ANGLE = (35 * Math.PI) / 180;

/**
 * How much an assisted shot leads a moving target: 0 aims where it stands, 1 where it will be
 * when the shot arrives. Half: a shot catches someone strolling past, while a child running
 * flat out across the line of fire can dodge a slow arrow or rocket.
 */
export const AIM_LEAD = 0.5;

/** A shot hits a character whose centre comes this close to its path: body plus a little. */
export const PROJECTILE_HIT_RADIUS = CHARACTER_RADIUS + 0.15;

/**
 * Splash damage at the very edge of the blast, as a share of the weapon's damage. It falls
 * off in a straight line from full damage at the centre. The one hit directly always takes
 * full damage. A shooter is never hurt by its own blast: kinder to a child at close range.
 */
export const SPLASH_EDGE_SHARE = 0.4;

// ---- Shop, weapon switching and teleport (src/sim/actions.ts) ----

/**
 * Price of buying back a life in the shop, in coins (only with fewer than START_LIVES).
 * About two to three minutes of a child's coin income: a real choice against a weapon.
 */
export const LIFE_PRICE = 40;

/**
 * Switching weapons (Intent.equip) takes 0.2 s before the new one can attack, so render can
 * show the switch. It never shortens a cooldown already running: firing the bazooka and
 * switching back and forth does not reload it faster.
 */
export const EQUIP_DELAY_TICKS = 6;

/** After a teleport, 8 s pass before the next one works (Character.teleportCooldownTicks). */
export const TELEPORT_COOLDOWN_TICKS = 8 * TICK_RATE;

// ---- Weapon and teleport pickups (src/sim/pickups.ts) ----

/** Weapons lying around in any world at most. Rare: a find, not a supply. */
export const WEAPON_PICKUP_TARGET = 3;

/** While fewer lie around, one more appears every 40 s. */
export const WEAPON_PICKUP_TOP_UP_TICKS = 40 * TICK_RATE;

/** Teleport items lying around in any world at most. */
export const TELEPORT_PICKUP_TARGET = 1;

/** While none lies around, a new one appears within 60 s. */
export const TELEPORT_PICKUP_TOP_UP_TICKS = 60 * TICK_RATE;

/** Weapon and teleport pickups keep this far from other pickups, in metres. */
export const PICKUP_MIN_SPACING = 6;
