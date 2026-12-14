/**
 * The weapon bar: one big icon button per weapon owned, weakest first, next to the attack
 * button. Hidden while only the sword is owned. A tap asks to switch (`onEquip`); the button
 * of the weapon really in hand (from the state) is the one marked.
 *
 * Buttons react on pointerdown, like the attack button, so a tap works while another finger
 * is on the joystick.
 */
import { WEAPON_IDS, WEAPONS } from '../sim';
import type { WeaponId } from '../sim';
import { WEAPON_ICONS } from './art';
import { art, h, listeners } from './dom';
import { STRINGS } from './strings';
import { showWeaponBar, weaponSlots } from './weaponModel';

export type WeaponBar = {
  element: HTMLElement;
  update(inventory: readonly WeaponId[], equipped: WeaponId): void;
  dispose(): void;
};

export function createWeaponBar(onEquip: (weaponId: WeaponId) => void): WeaponBar {
  const on = listeners();
  const element = h('div', {
    className: 'weapon-bar',
    testId: 'weapon-bar',
    attrs: { role: 'group', 'aria-label': STRINGS.hud.weapons },
  });
  element.hidden = true;

  const buttons = new Map<WeaponId, HTMLButtonElement>();
  // The key that picks it on a laptop (1-6, tier order), shown small on the button.
  WEAPON_IDS.forEach((id, index) => {
    const button = h(
      'button',
      {
        className: 'weapon-slot',
        testId: `weapon-${id}`,
        attrs: { type: 'button', 'aria-label': WEAPONS[id].nameHe, 'aria-pressed': 'false' },
      },
      art(WEAPON_ICONS[id], 'weapon-slot-icon'),
      h('span', { className: 'weapon-slot-key', text: String(index + 1), attrs: { 'aria-hidden': 'true' } }),
    );
    button.hidden = true;
    on.on(button, 'pointerdown', (e) => {
      e.preventDefault();
      onEquip(id);
    });
    // Keyboard activation (Enter / Space on a focused button) has no pointer.
    on.on(button, 'click', (e) => {
      if (e.detail === 0) onEquip(id);
    });
    buttons.set(id, button);
    element.append(button);
  });

  let shownKey = '';

  return {
    element,
    update(inventory, equipped) {
      const slots = weaponSlots(inventory, equipped);
      const key = `${equipped}:${slots.map((s) => s.id).join(',')}`;
      if (key === shownKey) return;
      shownKey = key;
      element.hidden = !showWeaponBar(inventory);
      for (const [id, button] of buttons) {
        const slot = slots.find((s) => s.id === id);
        button.hidden = slot === undefined;
        const pressed = slot?.equipped ?? false;
        button.classList.toggle('equipped', pressed);
        button.setAttribute('aria-pressed', String(pressed));
      }
    },
    dispose() {
      on.removeAll();
      element.remove();
    },
  };
}
