/**
 * UI: DOM screens and the HUD, Hebrew and right-to-left. All interface text comes from
 * ./strings. This layer may import src/sim but never three.js, src/render or src/input.
 */
export { STRINGS, ltr } from './strings';
export type { Screen } from './dom';
export { DEFAULT_FACE_URL, WEAPON_ICONS } from './art';
export { createHomeScreen, MAX_NAME_LENGTH } from './homeScreen';
export type { HomeScreenOptions } from './homeScreen';
export { createSelfieScreen } from './selfieScreen';
export type { SelfieScreenOptions } from './selfieScreen';
export { createOutfitScreen } from './outfitScreen';
export type { OutfitScreen, OutfitScreenOptions } from './outfitScreen';
export { createWorldScreen, WORLD_OPEN } from './worldScreen';
export type { WorldScreenOptions } from './worldScreen';
export { createPlayScreen } from './playScreen';
export type { PlayOverlay, PlayScreen, PlayScreenOptions } from './playScreen';
export { MAX_LIVES, sameShopItem, shopItemKey, shopView } from './shopModel';
export type { ShopBuyer, ShopEntry, ShopItemState, ShopPrices, ShopView } from './shopModel';
export { cycleWeapon, ownedInTierOrder, showWeaponBar, weaponForKey, weaponSlots } from './weaponModel';
export type { WeaponSlot } from './weaponModel';
export { createCooldownRing, mapTapAction, teleportStatus } from './teleportModel';
export type { CooldownRing, MapTapAction, TeleportStatus } from './teleportModel';
export { canWearOutfit, outfitCards } from './outfitModel';
export type { OutfitCard } from './outfitModel';
export { messageForEvents, purchaseText } from './hudFormat';
export type { HudMessage } from './hudFormat';
export { createGameOverScreen, createNoWebglScreen, createRotateOverlay } from './messageScreens';
export type { GameOverSummary } from './messageScreens';
export type { Minimap } from './minimap';
export {
  worldToMap,
  mapToWorld,
  mapTarget,
  mapScale,
  mapHeading,
  isInsideBounds,
  clampToBounds,
} from './mapMath';
export type { MapLayout, MapPoint } from './mapMath';
