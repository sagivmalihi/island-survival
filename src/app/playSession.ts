import { createInputController } from '../input';
import { createRenderer } from '../render';
import { TICK_DT, createGame, step } from '../sim';
import type { Character, GameState, OutfitId, WorldId } from '../sim';
import { STRINGS } from '../ui';
import type { PlayScreen } from '../ui';
import { createFixedStepper } from './fixedStep';

/** Computer characters in a Phase 0 game. */
const NPC_COUNT = 3;
/** Until the outfit screen exists. */
const DEFAULT_OUTFIT: OutfitId = 'pantsShirt';

export type PlaySession = {
  readonly state: GameState;
  dispose(): void;
};

export type PlaySessionOptions = {
  playerName: string;
  seed: number;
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
    players: [{ name: options.playerName, outfitId: DEFAULT_OUTFIT }],
    npcCount: NPC_COUNT,
  });
  const local = state.characters[0];
  if (local === undefined) throw new Error('createGame returned no player');
  const localId = local.id;

  const created = createRenderer(screen.stage, state, localId);
  if (!created.ok) return null;
  const renderer = created.renderer;
  const input = createInputController(
    { controls: screen.controls, surface: screen.element, window },
    STRINGS.controls,
  );
  // A tick costs far less than drawing a frame, so on a slow device (or software GL) the sim
  // catches up several ticks per frame and keeps real-time speed instead of slowing down.
  const stepper = createFixedStepper({ tickSeconds: TICK_DT, maxTicksPerFrame: 15, maxFrameSeconds: 0.5 });

  let frameRequest = 0;
  let over = false;

  const frame = (nowMs: number): void => {
    const ticks = stepper.advance(nowMs);
    for (let i = 0; i < ticks && !over; i++) {
      renderer.captureBeforeTick(state);
      const events = step(state, { [localId]: input.readIntent(renderer.cameraYaw()) });
      renderer.handleEvents(events);
      if (events.some((e) => e.type === 'gameOver' && e.characterId === localId)) over = true;
    }
    renderer.draw(state, stepper.alpha(), stepper.frameSeconds());
    screen.updateHud(local);
    if (over) {
      options.onGameOver(local);
      return;
    }
    frameRequest = requestAnimationFrame(frame);
  };
  frameRequest = requestAnimationFrame(frame);

  return {
    state,
    dispose() {
      cancelAnimationFrame(frameRequest);
      input.dispose();
      renderer.dispose();
    },
  };
}
