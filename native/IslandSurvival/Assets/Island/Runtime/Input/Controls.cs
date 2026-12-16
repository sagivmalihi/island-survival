using Island.Simulation;
using UnityEngine;
using UnityEngine.InputSystem;

namespace Island.Input
{
    // Physical keys keep working with a Hebrew OS layout. A quick tap must survive until
    // the next simulation tick even when it starts and ends in consecutive render frames.
    public sealed class Controls
    {
        public Vector2 stick;
        public Vector2 look;
        public bool stickRun;
        Vector2 motion;
        bool button, click, attackKey, latched;
        bool jumpButton, jumpKey, run;
        public bool escape, map, shop, accept, keyboardUsed;
        public Realm? world;
        Intent once;

        // UI Toolkit can report the other finger's last position when a
        // second finger repeatedly lands at the exact same coordinates.
        public static Vector2? TouchStart(int index)
        {
            var screen = Touchscreen.current;
            if (screen == null || (uint)index >= screen.touches.Count) return null;
            return screen.touches[index].startPosition.ReadValue();
        }

        public void Attack(bool pressed)
        {
            button = pressed;
            latched |= pressed;
        }

        public void Mouse(bool pressed)
        {
            click = pressed;
            latched |= pressed;
        }

        public void Jump(bool pressed)
        {
            jumpButton = pressed;
            once.jump |= pressed;
        }

        public void Read(bool playing, Gear current, Outfit outfit, bool hasFox, bool custom = false)
        {
            var keys = Keyboard.current;
            keyboardUsed = keys != null && keys.anyKey.wasPressedThisFrame;
            escape = keys != null && keys.escapeKey.wasPressedThisFrame;
            map = keys != null && keys.mKey.wasPressedThisFrame;
            shop = keys != null && keys.bKey.wasPressedThisFrame;
            accept = keys != null && (keys.enterKey.wasPressedThisFrame || keys.numpadEnterKey.wasPressedThisFrame);
            world = null;
            if (keys != null && !playing)
            {
                if (keys.digit1Key.wasPressedThisFrame || keys.numpad1Key.wasPressedThisFrame) world = Realm.Forest;
                if (keys.digit2Key.wasPressedThisFrame || keys.numpad2Key.wasPressedThisFrame) world = Realm.Reef;
                if (keys.digit3Key.wasPressedThisFrame || keys.numpad3Key.wasPressedThisFrame) world = Realm.City;
            }
            motion = stick;
            run = stickRun;
            attackKey = jumpKey = false;
            if (!playing || keys == null)
                return;
            attackKey = keys.fKey.isPressed;
            latched |= keys.fKey.wasPressedThisFrame;
            jumpKey = keys.spaceKey.isPressed;
            once.jump |= keys.spaceKey.wasPressedThisFrame;
            int x = (keys.dKey.isPressed || keys.rightArrowKey.isPressed ? 1 : 0) -
                (keys.aKey.isPressed || keys.leftArrowKey.isPressed ? 1 : 0);
            int y = (keys.wKey.isPressed || keys.upArrowKey.isPressed ? 1 : 0) -
                (keys.sKey.isPressed || keys.downArrowKey.isPressed ? 1 : 0);
            if (x != 0 || y != 0)
            {
                motion = new Vector2(x, y).normalized;
                run = keys.shiftKey.isPressed;
            }
            if (keys.digit1Key.wasPressedThisFrame || keys.numpad1Key.wasPressedThisFrame)
                Equip(Gear.Sword);
            if (keys.digit2Key.wasPressedThisFrame || keys.numpad2Key.wasPressedThisFrame)
                Equip(Gear.Hammer);
            if (keys.qKey.wasPressedThisFrame || keys.eKey.wasPressedThisFrame)
                Equip(current == Gear.Sword ? Gear.Hammer : Gear.Sword);
            if (keys.cKey.wasPressedThisFrame)
                Wear(Outfits.Next(outfit, hasFox, custom));
        }

        public void Buy(Item value) => once.buy = value;
        public void Equip(Gear value) => once.equip = value;
        public void Wear(Outfit value) => once.wear = value;
        public void Warp(Point at) => once.teleport = at;

        public Intent Take(float yaw, Character self, Character rival)
        {
            var forward = new Point(Mathf.Sin(yaw * Mathf.Deg2Rad), Mathf.Cos(yaw * Mathf.Deg2Rad));
            Intent result = once;
            result.attack = latched || button || click || attackKey;
            result.jump |= jumpButton || jumpKey;
            result.run = run && motion.sqrMagnitude > 0;
            result.move = forward * motion.y + forward.Right * motion.x;
            // A child can let go of the stick and hold the star to turn to a nearby fox.
            // Use an ordinary short move like the NPC does. Never steer against an escape.
            if (result.attack && self.Alive && rival.Alive)
            {
                var delta = rival.position - self.position;
                if (delta.LengthSquared < 2.65f * 2.65f &&
                    (result.move.LengthSquared == 0 || delta.Unit.Dot(result.move.Unit) > .55f))
                    result.move = delta.Unit * Mathf.Max(.06f, result.move.Length);
            }
            latched = false;
            once = default;
            return result;
        }

        public Vector2 TakeLook()
        {
            Vector2 delta = look;
            look = Vector2.zero;
            return delta;
        }

        public void Cancel()
        {
            stick = motion = look = default;
            latched = button = click = attackKey = false;
            jumpButton = jumpKey = stickRun = run = false;
            once = default;
        }
    }
}
