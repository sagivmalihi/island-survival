import { describe, expect, it } from 'vitest';
import { keyAction, stickFromKeys } from '../../src/input/keyboard';
import type { KeyAction } from '../../src/input/keyboard';
import { isAttackClick } from '../../src/input/mouse';

describe('keyboard mapping', () => {
  it('moves with WASD and the arrows, by physical key (works on a Hebrew layout)', () => {
    expect(keyAction('KeyW')).toBe('forward');
    expect(keyAction('ArrowUp')).toBe('forward');
    expect(keyAction('KeyS')).toBe('back');
    expect(keyAction('ArrowDown')).toBe('back');
    expect(keyAction('KeyA')).toBe('left');
    expect(keyAction('ArrowLeft')).toBe('left');
    expect(keyAction('KeyD')).toBe('right');
    expect(keyAction('ArrowRight')).toBe('right');
  });

  it('attacks with Space', () => {
    expect(keyAction('Space')).toBe('attack');
  });

  it('ignores every other key, including look-alikes and object keys', () => {
    for (const code of ['KeyQ', 'Enter', 'Escape', 'w', ' ', 'toString', '__proto__', 'constructor', '']) {
      expect(keyAction(code)).toBeNull();
    }
  });

  it('adds held directions into one stick, diagonals at full speed', () => {
    const stick = (...held: KeyAction[]) => stickFromKeys(new Set(held));
    expect(stick()).toEqual({ x: 0, y: 0 });
    expect(stick('forward')).toEqual({ x: 0, y: 1 });
    expect(stick('left')).toEqual({ x: -1, y: 0 });
    expect(stick('forward', 'back')).toEqual({ x: 0, y: 0 });
    const diagonal = stick('forward', 'right');
    expect(Math.hypot(diagonal.x, diagonal.y)).toBeCloseTo(1, 9);
    expect(diagonal.x).toBeCloseTo(diagonal.y, 9);
    expect(stick('attack')).toEqual({ x: 0, y: 0 });
  });
});

describe('mouse mapping', () => {
  it('attacks on a left click of a real mouse', () => {
    expect(isAttackClick({ pointerType: 'mouse', button: 0 })).toBe(true);
  });

  it('leaves right/middle clicks, touch and pen alone', () => {
    expect(isAttackClick({ pointerType: 'mouse', button: 2 })).toBe(false);
    expect(isAttackClick({ pointerType: 'mouse', button: 1 })).toBe(false);
    expect(isAttackClick({ pointerType: 'touch', button: 0 })).toBe(false);
    expect(isAttackClick({ pointerType: 'pen', button: 0 })).toBe(false);
  });
});
