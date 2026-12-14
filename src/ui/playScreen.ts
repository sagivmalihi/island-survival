/**
 * The play screen's DOM: a full-screen stage for the 3D canvas, a layer for the touch
 * controls, and the HUD on top (player badge, hp, hearts, coins, knock-outs, corner map,
 * messages, the knocked-out overlay and the pause dialog).
 *
 * The HUD never takes touches meant for the game: it is `pointer-events: none` except for the
 * pause button and the dialog. It does not know about three.js or input; src/app fills it.
 */
import { MAX_HP, START_LIVES, TICK_RATE } from '../sim';
import type { Character, CharacterId, GameEvent, GameState } from '../sim';
import { DEFAULT_FACE_URL, ICONS } from './art';
import { art, faceImage, h, listeners, pop } from './dom';
import type { Screen } from './dom';
import { heartSlots, hpFraction, hpLevel, messageForEvents, respawnSeconds } from './hudFormat';
import type { HudMessage } from './hudFormat';
import { createMinimap } from './minimap';
import type { Minimap } from './minimap';
import { STRINGS } from './strings';

/** How long a message stays up, in ms. */
const MESSAGE_MS = 1800;

export type PlayScreenOptions = {
  selfie: string | null;
  /** The pause dialog opened (true) or closed (false). The game should stop meanwhile. */
  onPauseChange: (paused: boolean) => void;
  /** The player confirmed leaving the game. */
  onQuit: () => void;
};

export type PlayScreen = Screen & {
  /** Where src/render puts the 3D canvas. */
  stage: HTMLElement;
  /** Where src/input puts the joystick and buttons. */
  controls: HTMLElement;
  /** The whole play surface (stage + controls + HUD); input listens here for mouse clicks. */
  surface: HTMLElement;
  /** The corner map; `minimap.clientToWorld()` turns a tap on it into a world point. */
  minimap: Minimap;
  /** Refreshes the HUD from the state and the local player. Cheap to call every frame. */
  update(state: GameState, player: Character): void;
  /** Reacts to one tick's events (short messages). */
  handleEvents(events: readonly GameEvent[], state: GameState, localId: CharacterId): void;
};

type Shown = {
  name: string;
  hp: number;
  lives: number;
  coins: number;
  knockouts: number;
  alive: boolean;
  respawn: number;
};

export function createPlayScreen(options: PlayScreenOptions): PlayScreen {
  const on = listeners();
  const stage = h('div', { className: 'stage', testId: 'stage' });
  const controls = h('div', { className: 'controls' });

  // ---------- Player badge ----------
  const name = h('span', { className: 'hud-name', testId: 'hud-name' });
  const hpFill = h('span', { className: 'hud-hp-fill' });
  const hpBar = h(
    'span',
    {
      className: 'hud-hp',
      testId: 'hud-hp',
      attrs: {
        role: 'meter',
        'aria-label': STRINGS.hud.hp,
        'aria-valuemin': '0',
        'aria-valuemax': String(MAX_HP),
      },
    },
    hpFill,
  );
  const hearts = h('span', {
    className: 'hearts',
    testId: 'hud-lives',
    attrs: { 'aria-label': STRINGS.hud.lives },
  });
  const badge = h(
    'div',
    { className: 'hud-player', testId: 'hud-player' },
    faceImage(options.selfie ?? DEFAULT_FACE_URL, 'hud-face', ''),
    h('div', { className: 'hud-player-info' }, name, hpBar, hearts),
  );

  const coins = h('b', { className: 'hud-count', testId: 'hud-coins' });
  const knockouts = h('b', { className: 'hud-count', testId: 'hud-knockouts' });
  const coinChip = h(
    'span',
    { className: 'hud-chip', attrs: { 'aria-label': STRINGS.hud.coins } },
    art(ICONS.coin),
    coins,
  );
  const koChip = h(
    'span',
    { className: 'hud-chip', attrs: { 'aria-label': STRINGS.hud.knockouts } },
    art(ICONS.star),
    knockouts,
  );
  const counters = h('div', { className: 'hud-counters' }, coinChip, koChip);

  // ---------- Map, pause, messages, knocked out ----------
  const minimap = createMinimap();
  const pauseButton = h(
    'button',
    {
      className: 'pause-button',
      testId: 'pause-button',
      attrs: { type: 'button', 'aria-label': STRINGS.hud.pause },
    },
    art(ICONS.pause),
  );

  const toastText = h('span', { className: 'toast-text' });
  const toastDetail = h('span', { className: 'toast-detail' });
  const toast = h(
    'div',
    { className: 'toast', testId: 'toast', attrs: { role: 'status' } },
    toastText,
    toastDetail,
  );
  toast.hidden = true;

  const countdown = h('span', { className: 'respawn-countdown', testId: 'respawn-countdown' });
  const knockedOut = h(
    'div',
    { className: 'knocked-out', testId: 'knocked-out' },
    h(
      'div',
      { className: 'knocked-out-card' },
      h('p', { className: 'knocked-out-title', text: STRINGS.knockedOut.title }),
      h('p', { className: 'knocked-out-body', text: STRINGS.knockedOut.body }),
      countdown,
    ),
  );
  knockedOut.hidden = true;

  const hud = h(
    'div',
    { className: 'hud' },
    h('div', { className: 'hud-start' }, badge, counters),
    h('div', { className: 'hud-end' }, minimap.element, pauseButton),
    toast,
  );

  // ---------- Pause dialog ----------
  const stay = h('button', {
    className: 'big-button',
    testId: 'pause-stay',
    text: STRINGS.pause.stay,
    attrs: { type: 'button' },
  });
  const leave = h('button', {
    className: 'pill-button quiet',
    testId: 'pause-leave',
    text: STRINGS.pause.leave,
    attrs: { type: 'button' },
  });
  const dialog = h(
    'div',
    { className: 'dialog-backdrop', testId: 'pause-dialog' },
    h(
      'div',
      {
        className: 'dialog',
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-title' },
      },
      h('h2', { className: 'dialog-title', text: STRINGS.pause.title, attrs: { id: 'pause-title' } }),
      h('p', { className: 'dialog-question', text: STRINGS.pause.question }),
      h('p', { className: 'dialog-note', text: STRINGS.pause.note }),
      h('div', { className: 'dialog-buttons' }, stay, leave),
    ),
  );
  dialog.hidden = true;

  const element = h(
    'section',
    { className: 'screen play-screen', attrs: { 'data-screen': 'play' } },
    stage,
    controls,
    hud,
    knockedOut,
    dialog,
  );

  const setPaused = (paused: boolean): void => {
    if (dialog.hidden === !paused) return;
    dialog.hidden = !paused;
    // Leave no focused button behind: Space on a focused button would press it.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    options.onPauseChange(paused);
  };
  on.on(pauseButton, 'click', () => {
    setPaused(true);
  });
  on.on(stay, 'click', () => {
    setPaused(false);
  });
  on.on(dialog, 'click', (e) => {
    if (e.target === dialog) setPaused(false);
  });
  on.on(leave, 'click', () => {
    options.onQuit();
  });

  // ---------- Updates ----------
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  const showMessage = (message: HudMessage): void => {
    toastText.textContent = message.text;
    toastDetail.textContent = message.detail ?? '';
    toastDetail.hidden = message.detail === null;
    toast.dataset.tone = message.tone;
    toast.hidden = false;
    pop(toast);
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
      toastTimer = null;
    }, MESSAGE_MS);
  };

  let shown: Shown | null = null;

  return {
    element,
    stage,
    controls,
    surface: element,
    minimap,
    update(state, player) {
      const first = shown === null;
      const prev: Shown = shown ?? {
        name: '',
        hp: -1,
        lives: -1,
        coins: -1,
        knockouts: -1,
        alive: true,
        respawn: -1,
      };
      if (player.name !== prev.name) name.textContent = player.name;
      if (player.hp !== prev.hp) {
        const fraction = hpFraction(player.hp, MAX_HP);
        hpFill.style.width = `${String(Math.round(fraction * 1000) / 10)}%`;
        hpBar.dataset.level = hpLevel(fraction);
        hpBar.setAttribute('aria-valuenow', String(Math.round(player.hp)));
      }
      if (player.lives !== prev.lives) {
        hearts.replaceChildren(
          ...heartSlots(player.lives, START_LIVES).map((full) =>
            art(ICONS.heart, full ? 'heart' : 'heart lost'),
          ),
        );
        if (!first) pop(hearts);
      }
      if (player.coins !== prev.coins) {
        coins.textContent = String(player.coins);
        if (!first) pop(coinChip);
      }
      if (player.knockouts !== prev.knockouts) {
        knockouts.textContent = String(player.knockouts);
        if (!first) pop(koChip);
      }
      const respawn = respawnSeconds(player.respawnTicks, TICK_RATE);
      if (player.alive !== prev.alive) knockedOut.hidden = player.alive;
      if (respawn !== prev.respawn) countdown.textContent = respawn > 0 ? String(respawn) : '';
      shown = {
        name: player.name,
        hp: player.hp,
        lives: player.lives,
        coins: player.coins,
        knockouts: player.knockouts,
        alive: player.alive,
        respawn,
      };
      minimap.draw(state, player.id);
    },
    handleEvents(events, state, localId) {
      if (events.length === 0) return;
      const message = messageForEvents(events, localId, state.characters);
      if (message !== null) showMessage(message);
    },
    dispose() {
      if (toastTimer !== null) clearTimeout(toastTimer);
      on.removeAll();
      minimap.dispose();
      element.remove();
    },
  };
}
