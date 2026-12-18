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
        public bool escape, map, shop, accept, keyboardUsed, previewJump, push;
        // Number keys in the world picker: 1 to 3 are the islands, 4 to 6 the mazes.
        public Realm? world, hunt;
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

        public void Read(bool playing, Character carrier)
        {
            var keys = Keyboard.current;
            keyboardUsed = keys != null && keys.anyKey.wasPressedThisFrame;
            escape = keys != null && keys.escapeKey.wasPressedThisFrame;
            map = keys != null && keys.mKey.wasPressedThisFrame;
            shop = keys != null && keys.bKey.wasPressedThisFrame;
            previewJump = !playing && keys != null && keys.spaceKey.wasPressedThisFrame;
            accept = keys != null && (keys.enterKey.wasPressedThisFrame || keys.numpadEnterKey.wasPressedThisFrame);
            world = hunt = null;
            push = playing && keys != null && keys.eKey.wasPressedThisFrame;
            if (keys != null && !playing)
            {
                if (keys.digit4Key.wasPressedThisFrame || keys.numpad4Key.wasPressedThisFrame) hunt = Realm.Forest;
                if (keys.digit5Key.wasPressedThisFrame || keys.numpad5Key.wasPressedThisFrame) hunt = Realm.Reef;
                if (keys.digit6Key.wasPressedThisFrame || keys.numpad6Key.wasPressedThisFrame) hunt = Realm.City;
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
            if (keys.digit3Key.wasPressedThisFrame || keys.numpad3Key.wasPressedThisFrame) Equip(Gear.Bow);
            if (keys.digit4Key.wasPressedThisFrame || keys.numpad4Key.wasPressedThisFrame) Equip(Gear.Wand);
            if (keys.digit5Key.wasPressedThisFrame || keys.numpad5Key.wasPressedThisFrame) Equip(Gear.Rifle);
            if (keys.digit6Key.wasPressedThisFrame || keys.numpad6Key.wasPressedThisFrame) Equip(Gear.Bazooka);
            if (keys.qKey.wasPressedThisFrame || keys.eKey.wasPressedThisFrame)
                Equip(Weapons.Cycle(carrier, keys.qKey.wasPressedThisFrame ? -1 : 1));
            if (keys.cKey.wasPressedThisFrame)
                Wear(Outfits.Next(carrier.outfit, carrier.hasFox, carrier.design.Valid));
        }

        public void Buy(Item value) => once.buy = value;
        public void Equip(Gear value) => once.equip = value;
        public void Wear(Outfit value) => once.wear = value;
        public void Warp(Point at) => once.teleport = at;

        public Intent Take(float yaw, GameState state)
        {
            var self = state.players[0];
            if (!self.Alive || !(latched || button || click || attackKey) || Weapons.Get(self.gear).Ranged)
                return Take(yaw, self, self);
            var nearest = self;
            float closest = 2.65f * 2.65f;
            for (int i = 1; i < state.players.Length; i++)
            {
                var c = state.players[i];
                float d = (c.position - self.position).LengthSquared;
                if (!c.Alive || d >= closest ||
                    !Forest.Clear(state.obstacles, self.position, c.position, 0)) continue;
                closest = d;
                nearest = c;
            }
            return Take(yaw, self, nearest);
        }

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
            if (result.attack && self.Alive && rival != self && rival.Alive)
            {
                var delta = rival.position - self.position;
                if (!Weapons.Get(self.gear).Ranged && delta.LengthSquared < 2.65f * 2.65f &&
                    (result.move.LengthSquared == 0 || delta.Unit.Dot(result.move.Unit) > .55f))
                    result.move = delta.Unit * Mathf.Max(.06f, result.move.Length);
            }
            if (result.attack && self.Alive && Weapons.Get(self.gear).Ranged && result.move.LengthSquared == 0)
                result.aim = forward;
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
