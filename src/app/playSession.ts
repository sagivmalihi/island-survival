import { createInputController } from '../input';
import { createRenderer } from '../render';
import { TICK_DT, WEAPONS, createGame, idleIntent, step } from '../sim';
import type { Character, GameState, Intent, OutfitId, ShopItem, Vec2, WeaponId, WorldId } from '../sim';
import { STRINGS, WEAPON_ICONS } from '../ui';
import type { PlayScreen } from '../ui';
import { createFixedStepper } from './fixedStep';
import { PLAYING, afterTick, stillRunning, takesInput } from './gameEnd';
import type { GameEnd } from './gameEnd';
import { keyEffect } from './keyCommands';
import { NPC_COUNT, isLocalGameOver, outfitsBought } from './sessionRules';
import { createTickCommands } from './tickCommands';

export type PlaySession = {
  readonly state: GameState;
  /** Stops (true) or resumes (false) the game: no ticks run while paused. */
  setPaused(paused: boolean): void;
  /** Switch to an owned weapon with the next tick (the weapon bar). */
  equip(weaponId: WeaponId): void;
  /** Buy with the next tick (the shop). False while another purchase is under way. */
  buy(item: ShopItem): boolean;
  /** Teleport with the next tick (the big map). */
  teleportTo(point: Vec2): void;
  dispose(): void;
};

export type PlaySessionOptions = {
  playerName: string;
  /** The player's stored selfie (a data URL) for their badge, or null for the drawn face. */
  selfie: string | null;
  outfitId: OutfitId;
  /** Every outfit the player owns: the free ones and the ones bought in earlier games. */
  ownedOutfits: readonly OutfitId[];
  seed: number;
  /** Computer characters; null for the normal number. */
  npcCount: number | null;
  worldId: WorldId;
  onGameOver: (player: Character) => void;
  /** The player bought an outfit (and wears it now): the app keeps it across games. */
  onOutfitBought: (outfitId: OutfitId) => void;
};

/**
 * Runs one game on the play screen: creates the state, the renderer and the input, and
 * drives the fixed-step loop. Returns null if the device cannot render 3D.
 *
 * The shop and the big map pause the game like the pause dialog. A purchase made in the shop
 * still goes through the sim: the session runs exactly one tick to carry `Intent.buy`, so
 * step() checks the price and the shop shows the answer at once.
 *
 * When the player loses the last life the game keeps running for a moment (src/app/gameEnd.ts)
 * with the player's input ignored, so the last poof and "נגמרו החיים!" are seen; then
 * `onGameOver`.
 */
export function startPlaySession(screen: PlayScreen, options: PlaySessionOptions): PlaySession | null {
  const state = createGame({
    seed: options.seed,
    worldId: options.worldId,
    players: [
      { name: options.playerName, outfitId: options.outfitId, ownedOutfits: [...options.ownedOutfits] },
    ],
    npcCount: options.npcCount ?? NPC_COUNT,
  });
  const local = state.characters[0];
  if (local === undefined) throw new Error('createGame returned no player');
  const localId = local.id;

  const created = createRenderer(screen.stage, state, localId, { selfieUrl: options.selfie });
  if (!created.ok) return null;
  const renderer = created.renderer;
  const commands = createTickCommands();

  const attackLabel = (weaponId: WeaponId): string => STRINGS.controls.attackWith(WEAPONS[weaponId].nameHe);
  const input = createInputController(
    { controls: screen.controls, surface: screen.surface, window },
    { joystick: STRINGS.controls.joystick, attack: attackLabel(local.weaponId) },
    {
      attackIcon: WEAPON_ICONS[local.weaponId],
      onCommand: (command) => {
        const effect = keyEffect(command, local, screen.overlay() !== 'none');
        if (effect === null) return;
        switch (effect.kind) {
          case 'equip':
            commands.equip(effect.weaponId);
            break;
          case 'toggleMap':
            screen.toggleMap();
            break;
          case 'close':
            screen.closeOverlay();
            break;
        }
      },
    },
  );
  let attackWeapon = local.weaponId;

  // A tick costs far less than drawing a frame, so on a slow device (or software GL) the sim
  // catches up several ticks per frame and keeps real-time speed instead of slowing down.
  const stepper = createFixedStepper({ tickSeconds: TICK_DT, maxTicksPerFrame: 15, maxFrameSeconds: 0.5 });

  let frameRequest = 0;
  let end: GameEnd = PLAYING;
  let paused = false;

  /** One tick, with the devices' `intent` while the game takes input, else standing still. */
  const runTick = (intent: Intent): void => {
    renderer.captureBeforeTick(state);
    const live = takesInput(end);
    const events = step(state, { [localId]: live ? commands.apply(intent) : idleIntent() });
    renderer.handleEvents(events);
    screen.handleEvents(events, state, localId);
    const outcome = live ? commands.settle(events, localId) : null;
    if (outcome !== null) screen.purchaseSettled(outcome.kind);
    for (const outfitId of outfitsBought(events, localId)) options.onOutfitBought(outfitId);
    end = afterTick(end, isLocalGameOver(events, localId));
  };

  const frame = (nowMs: number): void => {
    const ticks = stepper.advance(nowMs);
    if (paused) {
      // Drop the time and any press made while paused, so nothing jumps on resume.
      input.readIntent(renderer.cameraYaw());
      // A purchase asked for in the shop: one tick carries it, standing still.
      if (commands.purchaseStatus() === 'queued' && takesInput(end)) runTick(idleIntent());
    } else {
      for (let i = 0; i < ticks && stillRunning(end); i++) runTick(input.readIntent(renderer.cameraYaw()));
    }
    renderer.draw(state, stepper.alpha(), paused ? 0 : stepper.frameSeconds());
    screen.update(state, local);
    if (local.weaponId !== attackWeapon) {
      attackWeapon = local.weaponId;
      input.setAttackLook(WEAPON_ICONS[attackWeapon], attackLabel(attackWeapon));
    }
    if (!stillRunning(end)) {
      options.onGameOver(local);
      return;
    }
    frameRequest = requestAnimationFrame(frame);
  };
  frameRequest = requestAnimationFrame(frame);

  return {
    state,
    setPaused(value) {
      paused = value;
    },
    equip(weaponId) {
      commands.equip(weaponId);
    },
    buy(item) {
      return commands.buy(item);
    },
    teleportTo(point) {
      commands.teleportTo(point);
    },
    dispose() {
      cancelAnimationFrame(frameRequest);
      input.dispose();
      renderer.dispose();
    },
  };
}
