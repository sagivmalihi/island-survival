/**
 * The play screen's DOM: a full-screen stage for the 3D canvas, a layer for the touch
 * controls, and the HUD on top (player badge, hp, hearts, coins, knock-outs, corner map, shop
 * and pause buttons, the weapon bar, messages, the knocked-out overlay), plus three overlays
 * that pause the game: the pause dialog, the shop and the big map.
 *
 * The HUD never takes touches meant for the game: it is `pointer-events: none` except for its
 * buttons. It does not know about three.js or input; src/app fills it and turns its callbacks
 * (switch weapon, buy, teleport) into the next tick's Intent.
 */
import { MAX_HP, START_LIVES, TICK_RATE } from '../sim';
import type { Character, CharacterId, GameEvent, GameState, ShopItem, Vec2, WeaponId } from '../sim';
import { DEFAULT_FACE_URL, ICONS } from './art';
import { createBigMap } from './bigMap';
import { art, faceImage, h, listeners, pop, shake } from './dom';
import type { Screen } from './dom';
import {
  heartSlots,
  hpFraction,
  hpLevel,
  knockedOutView,
  messageForEvents,
  replacesToast,
  respawnSeconds,
  toastMs,
} from './hudFormat';
import type { HudMessage } from './hudFormat';
import { createMinimap } from './minimap';
import type { Minimap } from './minimap';
import { shopView } from './shopModel';
import type { ShopPrices } from './shopModel';
import { createShopOverlay } from './shopOverlay';
import { STRINGS } from './strings';
import { createCooldownRing, mapTapAction, teleportStatus } from './teleportModel';
import { createWeaponBar } from './weaponBar';

/** Length of the cooldown ring's circle (r = 16 in a 40 x 40 box). */
const RING_LENGTH = 2 * Math.PI * 16;

export type PlayScreenOptions = {
  selfie: string | null;
  prices: ShopPrices;
  /**
   * An overlay that stops the game opened (true: pause dialog, shop or big map) or the last
   * one closed (false). The game should stop meanwhile.
   */
  onPauseChange: (paused: boolean) => void;
  /** The player confirmed leaving the game. */
  onQuit: () => void;
  /** A weapon button was tapped: switch to it with the next tick. */
  onEquip: (weaponId: WeaponId) => void;
  /** A shop item was tapped: buy it with the next tick. False if it was not taken. */
  onBuy: (item: ShopItem) => boolean;
  /** A point was tapped on the big map with the teleport ready: jump there with the next tick. */
  onTeleport: (point: Vec2) => void;
};

/** Which overlay is open over the game; any but 'none' pauses it. */
export type PlayOverlay = 'none' | 'pause' | 'shop' | 'map';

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
  /** The purchase asked for in the shop is over (src/app tracks it through the tick). */
  purchaseSettled(outcome: 'bought' | 'refused'): void;
  overlay(): PlayOverlay;
  /** Laptop M: opens the big map like a tap on the corner map, or closes it. */
  toggleMap(): void;
  /** Laptop Escape: closes the open overlay. */
  closeOverlay(): void;
};

type Shown = {
  name: string;
  hp: number;
  lives: number;
  coins: number;
  knockouts: number;
  /** The knocked-out overlay: 'none', 'back' (with the countdown) or 'last'. */
  out: string;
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

  // ---------- Map, pause, shop, weapons, messages, knocked out ----------
  const minimap = createMinimap('corner');
  const ring = h('span', { className: 'map-teleport-ring' });
  // Trusted static markup: the countdown ring.
  ring.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="ring-track" cx="20" cy="20" r="16"/><circle class="ring-fill" cx="20" cy="20" r="16" stroke-dasharray="${RING_LENGTH.toFixed(2)}" transform="rotate(-90 20 20)"/></svg>`;
  const ringFill = ring.querySelector<SVGCircleElement>('.ring-fill');
  const ringSeconds = h('b', { className: 'map-teleport-seconds' });
  const teleportBadge = h(
    'span',
    { className: 'map-teleport', testId: 'map-teleport', attrs: { 'aria-hidden': 'true' } },
    ring,
    art(ICONS.teleport, 'map-teleport-icon'),
    ringSeconds,
  );
  const mapButton = h(
    'button',
    {
      className: 'map-button',
      testId: 'map-button',
      attrs: { type: 'button', 'aria-label': STRINGS.hud.map, 'data-teleport': 'none' },
    },
    minimap.element,
    teleportBadge,
  );
  const pauseButton = h(
    'button',
    {
      className: 'round-button pause-button',
      testId: 'pause-button',
      attrs: { type: 'button', 'aria-label': STRINGS.hud.pause },
    },
    art(ICONS.pause),
  );
  const shopBadge = h('span', {
    className: 'shop-badge',
    testId: 'shop-badge',
    attrs: { 'aria-hidden': 'true' },
  });
  shopBadge.hidden = true;
  const shopButton = h(
    'button',
    {
      className: 'round-button shop-button',
      testId: 'shop-button',
      attrs: { type: 'button', 'aria-label': STRINGS.hud.shop },
    },
    art(ICONS.shop),
    shopBadge,
  );
  const weaponBar = createWeaponBar(options.onEquip);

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
  const knockedOutTitle = h('p', { className: 'knocked-out-title', text: STRINGS.knockedOut.title });
  const knockedOutBody = h('p', { className: 'knocked-out-body', text: STRINGS.knockedOut.body });
  const knockedOut = h(
    'div',
    { className: 'knocked-out', testId: 'knocked-out' },
    h('div', { className: 'knocked-out-card' }, knockedOutTitle, knockedOutBody, countdown),
  );
  knockedOut.hidden = true;

  const hud = h(
    'div',
    { className: 'hud' },
    h('div', { className: 'hud-start' }, badge, counters),
    h(
      'div',
      { className: 'hud-end' },
      mapButton,
      h('div', { className: 'hud-buttons' }, pauseButton, shopButton),
    ),
    weaponBar.element,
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

  // ---------- Shop and big map ----------
  let overlay: PlayOverlay = 'none';
  let lastState: GameState | null = null;
  let lastPlayer: Character | null = null;
  /** The last life is lost: nothing opens any more (the game-over card comes next). */
  let ended = false;

  const shop = createShopOverlay({
    prices: options.prices,
    onBuy: options.onBuy,
    onClose: () => {
      setOverlay('none');
    },
  });
  const bigMap = createBigMap({
    onTeleport: (point) => {
      options.onTeleport(point);
      setOverlay('none');
    },
    onClose: () => {
      setOverlay('none');
    },
  });

  const element = h(
    'section',
    { className: 'screen play-screen', attrs: { 'data-screen': 'play' } },
    stage,
    controls,
    hud,
    knockedOut,
    dialog,
    shop.element,
    bigMap.element,
    // Above the overlays, so "you bought it!" shows over the shop (at the bottom then, clear
    // of the dialog's title, coins and close button).
    toast,
  );
  element.dataset.overlay = 'none';

  function setOverlay(next: PlayOverlay): void {
    if (next === overlay) return;
    const wasPaused = overlay !== 'none';
    overlay = next;
    element.dataset.overlay = next;
    // A message about the game (e.g. "tap the map") must not sit over the dialog that opens.
    if (next !== 'none') hideMessage();
    dialog.hidden = next !== 'pause';
    if (next !== 'shop') shop.close();
    if (next !== 'map') bigMap.close();
    // Leave no focused button behind: Space on a focused button would press it.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (wasPaused !== (next !== 'none')) options.onPauseChange(next !== 'none');
  }

  const openShop = (): void => {
    if (lastPlayer === null || overlay !== 'none' || ended) return;
    setOverlay('shop');
    shop.open(lastPlayer);
  };

  const tapMap = (): void => {
    if (lastState === null || lastPlayer === null || overlay !== 'none' || ended) return;
    const status = teleportStatus(lastPlayer);
    const action = mapTapAction(status);
    if (action === 'wait') {
      // The ring shows the wait; the big map stays closed until the teleport is back.
      shake(mapButton);
      const seconds = status.kind === 'cooling' ? respawnSeconds(status.ticks, TICK_RATE) : 0;
      showMessage({
        tone: 'info',
        text: STRINGS.toasts.teleportWait,
        detail: seconds > 0 ? STRINGS.toasts.seconds(seconds) : null,
      });
      return;
    }
    setOverlay('map');
    bigMap.open(action, lastState, lastPlayer.id);
  };

  on.on(pauseButton, 'click', () => {
    if (!ended) setOverlay('pause');
  });
  on.on(shopButton, 'click', openShop);
  on.on(mapButton, 'click', tapMap);
  on.on(stay, 'click', () => {
    setOverlay('none');
  });
  on.on(dialog, 'click', (e) => {
    if (e.target === dialog) setOverlay('none');
  });
  on.on(leave, 'click', () => {
    options.onQuit();
  });

  // ---------- Updates ----------
  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  /** The message on screen, or null. Only one at a time; see replacesToast(). */
  let toastShown: HudMessage | null = null;
  function hideMessage(): void {
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = null;
    toastShown = null;
    toast.hidden = true;
  }
  function showMessage(message: HudMessage): void {
    if (!replacesToast(toastShown, message)) return;
    toastText.textContent = message.text;
    toastDetail.textContent = message.detail ?? '';
    toastDetail.hidden = message.detail === null;
    toast.dataset.tone = message.tone;
    toast.hidden = false;
    toastShown = message;
    pop(toast);
    if (toastTimer !== null) clearTimeout(toastTimer);
    toastTimer = setTimeout(hideMessage, toastMs(message));
  }

  const cooldown = createCooldownRing();
  let teleportShown = '';
  const updateTeleport = (player: Character): void => {
    const status = teleportStatus(player);
    const left = cooldown.update(status.kind === 'cooling' ? status.ticks : 0);
    const seconds = status.kind === 'cooling' ? respawnSeconds(status.ticks, TICK_RATE) : 0;
    const key = `${status.kind}:${String(seconds)}:${left.toFixed(2)}`;
    if (key === teleportShown) return;
    teleportShown = key;
    mapButton.dataset.teleport = status.kind;
    mapButton.setAttribute('aria-label', status.kind === 'ready' ? STRINGS.hud.mapTeleport : STRINGS.hud.map);
    ringFill?.setAttribute('stroke-dashoffset', (RING_LENGTH * (1 - left)).toFixed(2));
    ringSeconds.textContent = seconds > 0 ? String(seconds) : '';
  };

  let shopShown = '';
  const updateShopButton = (player: Character): void => {
    const key = `${String(player.coins)}:${String(player.lives)}:${player.inventory.join()}:${player.ownedOutfits.join()}`;
    if (key === shopShown) return;
    shopShown = key;
    shopBadge.hidden = !shopView(player, options.prices).canBuyAny;
  };

  let shown: Shown | null = null;

  return {
    element,
    stage,
    controls,
    surface: element,
    minimap,
    update(state, player) {
      lastState = state;
      lastPlayer = player;
      const first = shown === null;
      const prev: Shown = shown ?? {
        name: '',
        hp: -1,
        lives: -1,
        coins: -1,
        knockouts: -1,
        out: 'none',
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
      const out = knockedOutView(player, TICK_RATE);
      const respawn = out.kind === 'back' ? out.seconds : 0;
      if (out.kind !== prev.out) {
        const last = out.kind === 'last';
        knockedOutTitle.textContent = last ? STRINGS.knockedOut.lastTitle : STRINGS.knockedOut.title;
        knockedOutBody.textContent = last ? STRINGS.knockedOut.lastBody : STRINGS.knockedOut.body;
        countdown.hidden = last;
        knockedOut.dataset.kind = out.kind;
        knockedOut.hidden = out.kind === 'none';
        if (last && !ended) {
          // The game is over: close whatever was open, and nothing opens again.
          ended = true;
          setOverlay('none');
          for (const button of [pauseButton, shopButton, mapButton]) button.disabled = true;
        }
      }
      if (respawn !== prev.respawn) countdown.textContent = respawn > 0 ? String(respawn) : '';
      shown = {
        name: player.name,
        hp: player.hp,
        lives: player.lives,
        coins: player.coins,
        knockouts: player.knockouts,
        out: out.kind,
        respawn,
      };
      minimap.draw(state, player.id);
      weaponBar.update(player.inventory, player.weaponId);
      updateTeleport(player);
      updateShopButton(player);
      shop.update(player);
      bigMap.update(state, player.id);
    },
    handleEvents(events, state, localId) {
      if (events.length === 0) return;
      const message = messageForEvents(events, localId, state.characters);
      if (message !== null) showMessage(message);
    },
    purchaseSettled(outcome) {
      shop.settled(outcome);
    },
    overlay: () => overlay,
    toggleMap() {
      if (overlay === 'map') setOverlay('none');
      else tapMap();
    },
    closeOverlay() {
      setOverlay('none');
    },
    dispose() {
      hideMessage();
      on.removeAll();
      minimap.dispose();
      weaponBar.dispose();
      shop.dispose();
      bigMap.dispose();
      element.remove();
    },
  };
}
