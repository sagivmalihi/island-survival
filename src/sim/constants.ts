/**
 * Fixed numbers of the simulation. Time in src/sim is counted in ticks, never read from a clock.
 */

/** Simulation ticks per second. */
export const TICK_RATE = 30;

/** Seconds of game time that one call to step() advances. */
export const TICK_DT = 1 / TICK_RATE;

/** Version of the GameState shape. Bump it when the shape changes so old saves are rejected. */
export const SCHEMA_VERSION = 2;

/** Ground speed of a character at full stick, in metres per second. */
export const MOVE_SPEED = 4.5;

/** Every character is a circle of this radius on the ground, for collisions. */
export const CHARACTER_RADIUS = 0.45;

/** Intents with a smaller move magnitude than this do not turn the character. */
export const FACING_DEADZONE = 0.05;

export const MAX_HP = 100;
export const START_LIVES = 3;

/** How long a knocked-out character waits before coming back (used once combat lands). */
export const RESPAWN_TICKS = 3 * TICK_RATE;
