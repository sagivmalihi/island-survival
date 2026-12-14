/**
 * UI: DOM screens and the HUD, Hebrew and right-to-left. All interface text comes from
 * ./strings. This layer may import src/sim but never three.js, src/render or src/input.
 */
export { STRINGS } from './strings';
export type { Screen } from './dom';
export { createHomeScreen, MAX_NAME_LENGTH } from './homeScreen';
export { createPlayScreen } from './playScreen';
export type { PlayScreen } from './playScreen';
export { createGameOverScreen, createNoWebglScreen } from './messageScreens';
