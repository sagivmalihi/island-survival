import { createInputController } from '../input';
import { createRenderer } from '../render';
import { FREE_OUTFIT_IDS, TICK_DT, createGame, step } from '../sim';
import type { Character, GameState, OutfitId, WorldId } from '../sim';
import { STRINGS } from '../ui';
import type { PlayScreen } from '../ui';
import { createFixedStepper } from './fixedStep';
import { NPC_COUNT, isLocalGameOver } from './sessionRules';

export type PlaySession = {
  readonly state: GameState;
  /** Stops (true) or resumes (false) the game: no ticks run while paused. */
  setPaused(paused: boolean): void;
  dispose(): void;
};

export type PlaySessionOptions = {
  playerName: string;
  /** The player's stored selfie (a data URL) for their badge, or null for the drawn face. */
  selfie: string | null;
  outfitId: OutfitId;
  seed: number;
  /** Computer characters; null for the normal number. */
  npcCount: number | null;
  worldId: WorldId;
  onGameOver: (player: Character) => void;
};

/**
 * Runs one game on the play screen: creates the state, the renderer and the input, and
 * drives the fixed-step loop. Returns null if the device cannot render 3D.
 */
export function startPlaySession(screen: PlayScreen, options: PlaySessionOptions): PlaySession | null {
  const state = createGame({
    seed: options.seed,
    worldId: options.worldId,
    // PHASE2-PLACEHOLDER: the free outfits until the app stores the ones bought (they survive
    // a game over); createGame adds the one worn if it is missing.
    players: [{ name: options.playerName, outfitId: options.outfitId, ownedOutfits: [...FREE_OUTFIT_IDS] }],
    npcCount: options.npcCount ?? NPC_COUNT,
  });
  const local = state.characters[0];
  if (local === undefined) throw new Error('createGame returned no player');
  const localId = local.id;

  const created = createRenderer(screen.stage, state, localId, { selfieUrl: options.selfie });
  if (!created.ok) return null;
  const renderer = created.renderer;
  const input = createInputController(
    { controls: screen.controls, surface: screen.surface, window },
    STRINGS.controls,
  );
  // A tick costs far less than drawing a frame, so on a slow device (or software GL) the sim
  // catches up several ticks per frame and keeps real-time speed instead of slowing down.
  const stepper = createFixedStepper({ tickSeconds: TICK_DT, maxTicksPerFrame: 15, maxFrameSeconds: 0.5 });

  let frameRequest = 0;
  let over = false;
  let paused = false;

  const frame = (nowMs: number): void => {
    const ticks = stepper.advance(nowMs);
    if (paused) {
      // Drop the time and any press made while paused, so nothing jumps on resume.
      input.readIntent(renderer.cameraYaw());
      renderer.draw(state, stepper.alpha(), 0);
      frameRequest = requestAnimationFrame(frame);
      return;
    }
    for (let i = 0; i < ticks && !over; i++) {
      renderer.captureBeforeTick(state);
      const events = step(state, { [localId]: input.readIntent(renderer.cameraYaw()) });
      renderer.handleEvents(events);
      screen.handleEvents(events, state, localId);
      if (isLocalGameOver(events, localId)) over = true;
    }
    renderer.draw(state, stepper.alpha(), stepper.frameSeconds());
    screen.update(state, local);
    if (over) {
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
    dispose() {
      cancelAnimationFrame(frameRequest);
      input.dispose();
      renderer.dispose();
    },
  };
}
