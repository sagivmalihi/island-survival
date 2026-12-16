using System;
using System.Collections.Generic;

namespace Island.Simulation
{
    public static class Rules
    {
        public const int Rate = 30, FullHp = 100, Lives = 3;
        public const float Speed = 4.5f, RunSpeed = 7.2f, Body = 0.45f, PickupRadius = 0.9f;
        public const int JumpTicks = 20, JumpBuffer = 4;
        public const float JumpApex = 1.35f;
        public const int Protection = Rate * 2, Respawn = Rate * 3, Replacement = Rate * 5;
        public const int WarpDelay = Rate * 8, Stun = 6, SwitchDelay = 6, Reward = 5;
        public const int LifeCost = 40, FoxCost = 30, HammerCost = 15;

        // Identical arc for every costume. Rendering can sample fractional ticks.
        public static float Elevation(float tick) => 4 * JumpApex * tick * (JumpTicks - tick) / (JumpTicks * JumpTicks);

        public static int Cost(Item item) => item switch
        {
            Item.Hammer => HammerCost,
            Item.Life => LifeCost,
            Item.Fox => FoxCost,
            _ => 0
        };

        public static bool Available(Character c, Item item) => item switch
        {
            Item.Hammer => !c.hasHammer,
            Item.Life => c.lives < Lives,
            Item.Fox => !c.hasFox,
            _ => false
        };

        public static GameState Start(string name, uint seed, bool hasFox = false, Outfit outfit = Outfit.Dragon,
            Realm realm = Realm.Forest, Design design = default)
        {
            var player = Create(name, Forest.Start, false);
            player.hasFox = hasFox;
            player.design = design.Valid ? design : default;
            if (Outfits.CanWear(outfit, hasFox, player.design.Valid))
                player.outfit = outfit;
            return new GameState
            {
                rng = Rng.Seed(seed),
                realm = realm,
                players = new[] { player, Worlds.Rival(realm, Forest.Rival, 0) },
                obstacles = Worlds.Layout(realm),
                pickups = Worlds.Pickups(realm)
            };
        }

        internal static Character Create(string name, Point at, bool npc) => new Character
        {
            name = name,
            npc = npc,
            position = at,
            facing = new Point(0, npc ? -1 : 1),
            outfit = npc ? Outfit.Fox : Outfit.Dragon,
            hasFox = npc,
            lives = npc ? 1 : Lives,
            hp = FullHp,
            protection = Protection
        };
    }

    // Scratch storage belongs to a runner and is overwritten on each tick. It is never saved.
    public sealed class Runner
    {
        readonly Brain brain = new Brain();
        readonly List<Effect> effects = new List<Effect>(16);
        Intent[] commands = Array.Empty<Intent>();
        bool[] canAct = Array.Empty<bool>();
        bool[] swinging = Array.Empty<bool>();

        // A missing intent, for any slot, selects the same deterministic brain.
        public IReadOnlyList<Effect> Step(GameState state, Intent?[] intents)
        {
            effects.Clear();
            int count = state.players.Length;
            if (commands.Length != count)
            {
                commands = new Intent[count];
                canAct = new bool[count];
                swinging = new bool[count];
            }
            for (int i = 0; i < count; i++)
                Respawn(state, i);
            Refill(state, PickupKind.Coin, 45);
            Refill(state, PickupKind.Hammer, 40 * Rules.Rate);
            Refill(state, PickupKind.Teleport, 60 * Rules.Rate);
            for (int i = 0; i < count; i++)
                commands[i] = (i < intents.Length ? intents[i] : null) ?? brain.Decide(state, i);
            for (int i = 0; i < count; i++)
                canAct[i] = Move(state, i, state.players[i], commands[i]);
            Separate(state);
            for (int i = 0; i < count; i++)
            {
                var c = state.players[i];
                if (c.Alive)
                    Act(state, i, c, commands[i]);
                swinging[i] = canAct[i] && commands[i].attack && c.cooldown == 0;
                if (!swinging[i])
                    continue;
                c.cooldown = c.gear == Gear.Hammer ? 22 : 15;
                c.protection = 0;
                Emit(i, c, Cue.Swing);
            }
            // A simultaneous swing still counts if its owner was knocked out this tick.
            for (int i = 0; i < count; i++)
                if (swinging[i])
                    for (int target = 0; target < count; target++)
                        if (i != target)
                            Strike(state, i, target);
            for (int i = 0; i < count; i++)
            {
                var c = state.players[i];
                if (c.Alive)
                    Collect(state, i, c);
                if (c.protection > 0)
                    c.protection--;
            }
            state.tick++;
            return effects;
        }

        void Emit(int i, Character c, Cue cue) => effects.Add(new Effect(i, c.position, cue));

        // Keep opponents readable when a held stick would otherwise run through the other model.
        static void Separate(GameState state)
        {
            for (int i = 0; i < state.players.Length; i++)
                for (int j = i + 1; j < state.players.Length; j++)
                {
                    var a = state.players[i];
                    var b = state.players[j];
                    if (!a.Alive || !b.Alive)
                        continue;
                    Point delta = b.position - a.position;
                    float overlap = 2 * Rules.Body - delta.Length;
                    if (overlap <= 0)
                        continue;
                    var normal = delta.LengthSquared < 1e-8f ? a.facing : delta.Unit;
                    Point split = normal * (overlap * 0.5f);
                    a.position = Forest.Resolve(state.obstacles, a.position - split, elevation: a.Elevation);
                    b.position = Forest.Resolve(state.obstacles, b.position + split, elevation: b.Elevation);
                }
        }

        void Respawn(GameState state, int i)
        {
            var c = state.players[i];
            if (c.Alive || c.respawn == 0 || --c.respawn > 0)
                return;
            if (c.lives == 0)
            {
                if (!c.npc)
                    return;
                var at = Forest.Spawn(state, 25);
                c = state.players[i] = Worlds.Rival(state.realm, at, state.tick);
                if (Rng.Next(ref state.rng) < 0.4)
                    GainHammer(i, c);
            }
            else
            {
                c.position = Forest.Spawn(state, 12);
                c.hp = Rules.FullHp;
                c.protection = Rules.Protection;
                c.stun = c.cooldown = 0;
                c.slide = default;
            }
            c.facing = (default(Point) - c.position).Unit;
            Emit(i, c, Cue.Spawn);
        }

        void AdvanceJump(int i, Character c, bool pressed)
        {
            // One jump per press. Remember an early tap for the last four ticks
            // of the arc, including the landing tick itself.
            if (pressed)
                c.jumpBuffer = Rules.JumpBuffer + 1;
            if (c.jumpTick > 0 && c.jumpTick < Rules.JumpTicks)
                c.jumpTick++;
            else if (c.jumpBuffer > 0 && c.stun == 0)
            {
                c.jumpTick = 1;
                c.jumpBuffer = 0;
                Emit(i, c, Cue.Jump);
            }
            else
                c.jumpTick = 0;
            if (c.jumpBuffer > 0)
                c.jumpBuffer--;
        }

        bool Move(GameState state, int i, Character c, Intent intent)
        {
            bool pressed = intent.jump && !c.jumpHeld;
            c.jumpHeld = intent.jump;
            if (c.teleportCooldown > 0)
                c.teleportCooldown--;
            if (!c.Alive)
                return false;
            if (c.cooldown > 0)
                c.cooldown--;
            AdvanceJump(i, c, pressed);
            bool active = c.stun == 0;
            Point step;
            if (!active)
            {
                step = c.slide;
                if (--c.stun == 0)
                    c.slide = default;
            }
            else
            {
                var motion = intent.move.IsFinite ? intent.move.Limit(1) : default;
                if (motion.LengthSquared > 0.05f * 0.05f)
                    c.facing = motion.Unit;
                step = motion * ((intent.run ? Rules.RunSpeed : Rules.Speed) / Rules.Rate);
            }
            if (step.LengthSquared > 0 || c.jumpTick > 0)
                c.position = Forest.Resolve(state.obstacles, c.position + step, elevation: c.Elevation);
            if (c.jumpTick == Rules.JumpTicks)
                Emit(i, c, Cue.Land);
            return active;
        }

        void GainHammer(int i, Character c)
        {
            if (c.hasHammer)
                return;
            c.hasHammer = true;
            c.gear = Gear.Hammer;
            Emit(i, c, Cue.Upgrade);
        }

        void Act(GameState state, int i, Character c, Intent intent)
        {
            var price = Rules.Cost(intent.buy);
            if (price > 0 && c.coins >= price && Rules.Available(c, intent.buy))
            {
                c.coins -= price;
                Emit(i, c, Cue.Purchase);
                switch (intent.buy)
                {
                    case Item.Life:
                        c.lives++;
                        break;
                    case Item.Hammer:
                        GainHammer(i, c);
                        break;
                    case Item.Fox:
                        c.hasFox = true;
                        c.outfit = Outfit.Fox;
                        Emit(i, c, Cue.Swap);
                        break;
                }
            }

            if (intent.equip is Gear gear && gear != c.gear &&
                (gear == Gear.Sword || (gear == Gear.Hammer && c.hasHammer)))
            {
                c.gear = gear;
                c.cooldown = Math.Max(c.cooldown, Rules.SwitchDelay);
                Emit(i, c, Cue.Swap);
            }
            if (intent.wear is Outfit outfit && outfit != c.outfit &&
                Outfits.CanWear(outfit, c.hasFox, c.design.Valid))
            {
                c.outfit = outfit;
                Emit(i, c, Cue.Swap);
            }
            if (intent.teleport is Point p && p.IsFinite && c.hasTeleport && c.teleportCooldown == 0)
            {
                Emit(i, c, Cue.Warp);
                c.position = Forest.Resolve(state.obstacles, p);
                c.jumpTick = c.jumpBuffer = 0;
                c.stun = 0;
                c.slide = default;
                c.teleportCooldown = Rules.WarpDelay;
                Emit(i, c, Cue.Arrive);
            }
        }

        void Strike(GameState state, int from, int to)
        {
            var attacker = state.players[from];
            var target = state.players[to];
            if (!target.Alive || target.protection > 0)
                return;
            var delta = target.position - attacker.position;
            bool hammer = attacker.gear == Gear.Hammer;
            if (delta.Length > (hammer ? 2.1f : 1.8f) + Rules.Body)
                return;
            var dir = delta.LengthSquared > 1e-7f ? delta.Unit : attacker.facing;
            if (dir.Dot(attacker.facing) < (hammer ? 0.6427876f : 0.5f))
                return;
            if (!Forest.Clear(state.obstacles, attacker.position, target.position, 0))
                return;
            int damage = hammer ? 35 : 25;
            target.hp = Math.Max(0, target.hp - damage);
            if (target.Alive)
            {
                target.stun = Rules.Stun;
                target.slide = dir * (0.8f * damage / 25 / Rules.Stun);
                Emit(to, target, Cue.Hit);
                return;
            }
            target.lives--;
            target.respawn = Rules.Respawn + (target.npc && target.lives == 0 ? Rules.Replacement : 0);
            target.stun = target.protection = 0;
            if (target.Elevation > 0)
                target.position = Forest.Resolve(state.obstacles, target.position);
            target.jumpTick = target.jumpBuffer = 0;
            target.slide = default;
            Emit(to, target, Cue.Poof);
            attacker.coins += Rules.Reward;
            attacker.knockouts++;
            if (target.gear == Gear.Hammer)
                GainHammer(from, attacker);
        }

        void Collect(GameState state, int i, Character c)
        {
            const float range = Rules.PickupRadius;
            for (int j = 0; j < state.pickups.Length; j++)
            {
                ref var p = ref state.pickups[j];
                if (!p.active || (p.at - c.position).LengthSquared > range * range)
                    continue;
                switch (p.kind)
                {
                    case PickupKind.Coin:
                        c.coins++;
                        Emit(i, c, Cue.Coin);
                        break;
                    case PickupKind.Hammer:
                        if (c.hasHammer)
                            continue;
                        GainHammer(i, c);
                        break;
                    case PickupKind.Teleport:
                        if (c.hasTeleport)
                            continue;
                        c.hasTeleport = true;
                        Emit(i, c, Cue.Magic);
                        break;
                }
                p.active = false;
            }
        }

        static void Refill(GameState state, PickupKind kind, int interval)
        {
            if (state.tick == 0 || state.tick % interval != 0)
                return;
            for (int i = 0; i < state.pickups.Length; i++)
            {
                if (state.pickups[i].active || state.pickups[i].kind != kind)
                    continue;
                for (int tries = 0; tries < 40; tries++)
                {
                    Point at = Forest.Sample(ref state.rng);
                    if (!Forest.Open(state.obstacles, at, 0.85f) ||
                        (state.realm == Realm.Forest && Forest.StreamDistance(at) < 3))
                        continue;
                    bool free = true;
                    foreach (var c in state.players)
                        if (c.Alive && (c.position - at).LengthSquared < 9)
                            free = false;
                    foreach (var p in state.pickups)
                    {
                        float gap = kind == PickupKind.Coin && p.kind == PickupKind.Coin ? 3 : 6;
                        if (p.active && (p.at - at).LengthSquared < gap * gap)
                            free = false;
                    }
                    if (!free)
                        continue;
                    state.pickups[i] = new Pickup(at, kind);
                    return;
                }
                return;
            }
        }
    }
}
