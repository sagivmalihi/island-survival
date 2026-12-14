import { createOutfitPreview } from '../render';
import type { OutfitPreview } from '../render';
import { cloneState } from '../sim';
import type { Character, OutfitId, WorldId } from '../sim';
import {
  STRINGS,
  WORLD_OPEN,
  createGameOverScreen,
  createHomeScreen,
  createNoWebglScreen,
  createOutfitScreen,
  createPlayScreen,
  createRotateOverlay,
  createSelfieScreen,
  createWorldScreen,
} from '../ui';
import type { Screen } from '../ui';
import { installDebugHandle } from './debugHandle';
import { installGestureGuards } from './gestures';
import { readLaunchOptions } from './launchOptions';
import { startPlaySession } from './playSession';
import type { PlaySession } from './playSession';
import { nextScreen } from './screens';
import type { ScreenEvent, ScreenName } from './screens';
import { addBoughtOutfit, ownedOutfitsForGame, wearableOutfit } from './sessionRules';
import type { Profile } from './sessionRules';
import { shopPrices } from './shopPrices';
import { browserProfileStore, cleanName } from './storage';

/**
 * Starts the game in `root`. Owns the current screen, the player's profile (name, selfie,
 * outfit, outfits bought: kept on this device, kept across games) and the running play session.
 *
 * Flow: home -> selfie -> outfit -> world -> play -> gameOver -> home (see screens.ts).
 */
export function startApp(root: HTMLElement, win: Window): void {
  const launch = readLaunchOptions(win.location.search);
  const store = browserProfileStore(win);
  const prices = shopPrices();
  const boughtOutfits = store.loadBoughtOutfits();
  const profile: Profile = {
    name: store.loadName(),
    selfie: store.loadSelfie(),
    outfit: wearableOutfit(store.loadOutfit(), boughtOutfits, prices),
    boughtOutfits,
  };

  let screen: ScreenName = 'home';
  let mounted: Screen | null = null;
  let session: PlaySession | null = null;
  let paused = false;

  const go = (event: ScreenEvent, mount: () => Screen): void => {
    const next = nextScreen(screen, event);
    if (next === null) throw new Error(`Screen change "${event}" is not allowed from "${screen}"`);
    session?.dispose();
    session = null;
    paused = false;
    mounted?.dispose();
    screen = next;
    mounted = mount();
    root.append(mounted.element);
    root.dataset.screen = screen;
  };

  const homeScreen = (): Screen =>
    createHomeScreen({
      name: profile.name,
      selfie: profile.selfie,
      onStart: () => {
        showSelfie('start');
      },
    });

  const showHome = (event: ScreenEvent): void => {
    go(event, homeScreen);
  };

  const showSelfie = (event: ScreenEvent): void => {
    go(event, () =>
      createSelfieScreen({
        initialName: profile.name,
        initialSelfie: profile.selfie,
        // Undefined at runtime on an insecure page or an old browser, whatever the type says.
        mediaDevices: win.navigator.mediaDevices,
        onSelfie: (selfie) => {
          profile.selfie = selfie;
          if (selfie === null) {
            store.deleteSelfie();
            return true;
          }
          return store.saveSelfie(selfie);
        },
        onBack: () => {
          showHome('back');
        },
        onNext: (name, selfie) => {
          profile.name = cleanName(name) || STRINGS.selfie.defaultName;
          profile.selfie = selfie;
          store.saveName(profile.name);
          showOutfit('next');
        },
      }),
    );
  };

  const showOutfit = (event: ScreenEvent): void => {
    go(event, () => {
      // The live 3D character, if this device can draw it; otherwise the screen keeps its drawing.
      let preview: OutfitPreview | null = null;
      const outfitScreen = createOutfitScreen({
        name: profile.name,
        selfie: profile.selfie,
        selected: profile.outfit,
        owned: ownedOutfitsForGame(profile.boughtOutfits),
        prices: prices.outfit,
        // A locked outfit is previewed too: a peek at what the shop sells.
        onPreview: (outfit) => {
          preview?.setOutfit(outfit);
        },
        onSelect: (outfit) => {
          profile.outfit = outfit;
          store.saveOutfit(outfit);
        },
        onBack: () => {
          showSelfie('back');
        },
        onNext: (outfit) => {
          profile.outfit = outfit;
          store.saveOutfit(outfit);
          showWorld('next');
        },
      });
      const created = createOutfitPreview(outfitScreen.previewSlot, profile.outfit, {
        name: profile.name,
        selfieUrl: profile.selfie,
      });
      if (created.ok) preview = created.preview;
      return {
        element: outfitScreen.element,
        dispose() {
          // Gives its WebGL context back: leaving and coming back must not pile them up.
          preview?.dispose();
          preview = null;
          outfitScreen.dispose();
        },
      };
    });
  };

  const showWorld = (event: ScreenEvent): void => {
    go(event, () =>
      createWorldScreen({
        isOpen: (id) => WORLD_OPEN[id] || id === launch.worldId,
        onPick: showPlay,
        onBack: () => {
          showOutfit('back');
        },
      }),
    );
  };

  const showGameOver = (player: Character): void => {
    // Coins, knock-outs and weapons lived in the GameState, which is dropped here; the next
    // game starts from createGame() again. Name, selfie, outfit and bought outfits stay in
    // `profile`.
    go('gameOver', () =>
      createGameOverScreen(
        { name: player.name, selfie: profile.selfie, coins: player.coins, knockouts: player.knockouts },
        () => {
          showHome('home');
        },
      ),
    );
  };

  const showNoWebgl = (): void => {
    go('fatal', () =>
      createNoWebglScreen(() => {
        showHome('home');
      }),
    );
  };

  /** An outfit bought in a game: kept for every game after (and worn from now on). */
  const keepBoughtOutfit = (outfitId: OutfitId): void => {
    profile.boughtOutfits = addBoughtOutfit(profile.boughtOutfits, outfitId, prices);
    store.saveBoughtOutfits(profile.boughtOutfits);
    profile.outfit = outfitId;
    store.saveOutfit(outfitId);
  };

  function showPlay(worldId: WorldId): void {
    const playScreen = createPlayScreen({
      selfie: profile.selfie,
      prices,
      onPauseChange: (value) => {
        paused = value;
        session?.setPaused(value);
      },
      onQuit: () => {
        showHome('home');
      },
      onEquip: (weaponId) => {
        session?.equip(weaponId);
      },
      onBuy: (item) => session?.buy(item) ?? false,
      onTeleport: (point) => {
        session?.teleportTo(point);
      },
    });
    go('play', () => playScreen);
    const started = startPlaySession(playScreen, {
      playerName: profile.name,
      selfie: profile.selfie,
      outfitId: profile.outfit,
      ownedOutfits: ownedOutfitsForGame(profile.boughtOutfits),
      seed: launch.seed ?? Math.floor(Math.random() * 2 ** 31),
      npcCount: launch.npcCount,
      worldId,
      onGameOver: showGameOver,
      onOutfitBought: keepBoughtOutfit,
    });
    if (started === null) {
      showNoWebgl();
      return;
    }
    session = started;
  }

  installGestureGuards(win.document);
  win.document.body.append(createRotateOverlay());

  installDebugHandle(win, {
    getState: () => (session === null ? null : cloneState(session.state)),
    screen: () => screen,
    paused: () => paused,
  });

  mounted = homeScreen();
  root.append(mounted.element);
  root.dataset.screen = screen;
}
