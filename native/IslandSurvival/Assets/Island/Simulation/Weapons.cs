using System;

namespace Island.Simulation
{
    public readonly struct Weapon
    {
        public readonly Gear gear;
        public readonly Item item;
        public readonly PickupKind pickup;
        public readonly int price, damage, cooldown;
        public readonly float reach, arcCos, speed, blast;
        public bool Ranged => speed > 0;

        internal Weapon(Gear id, Item shop, PickupKind found, int price, int damage, int ticks,
            float reach, float arcCos = 0, float speed = 0, float blast = 0)
        {
            gear = id;
            item = shop;
            pickup = found;
            this.price = price;
            this.damage = damage;
            cooldown = ticks;
            this.reach = reach;
            this.arcCos = arcCos;
            this.speed = speed;
            this.blast = blast;
        }
    }

    // Same order and values as src/sim/data/weapons.ts. The sword is implicit.
    public static class Weapons
    {
        public const int Count = (int)Gear.Bazooka + 1;
        static readonly Weapon[] table =
        {
            new Weapon(Gear.Sword, Item.None, default, 0, 25, 15, 1.8f, .5f),
            new Weapon(Gear.Hammer, Item.Hammer, PickupKind.Hammer, Rules.HammerCost, 35, 22, 2.1f, .6427876f),
            new Weapon(Gear.Bow, Item.Bow, PickupKind.Bow, 30, 25, 21, 16, speed: 20),
            new Weapon(Gear.Wand, Item.Wand, PickupKind.Wand, 45, 17, 9, 12, speed: 16),
            new Weapon(Gear.Rifle, Item.Rifle, PickupKind.Rifle, 70, 34, 18, 24, speed: 40),
            new Weapon(Gear.Bazooka, Item.Bazooka, PickupKind.Bazooka, 100, 50, 36, 20, speed: 14, blast: 3)
        };

        public static Weapon Get(Gear gear) => table[(int)gear];
        public static Gear For(Item item)
        {
            for (int i = 1; i < Count; i++)
                if (table[i].item == item) return (Gear)i;
            return Gear.Sword;
        }
        public static Gear For(PickupKind kind)
        {
            for (int i = 1; i < Count; i++)
                if (table[i].pickup == kind) return (Gear)i;
            return Gear.Sword;
        }

        public static bool Owns(Character c, Gear gear) => (uint)gear < Count &&
            (gear == Gear.Sword || (c.weapons & (1 << (int)gear)) != 0);
        public static Gear Cycle(Character c, int step)
        {
            for (int i = 1; i < Count; i++)
            {
                var gear = (Gear)(((int)c.gear + step * i + Count) % Count);
                if (Owns(c, gear)) return gear;
            }
            return c.gear;
        }

        internal static bool Grant(Character c, Gear gear)
        {
            if (Owns(c, gear)) return false;
            c.weapons |= 1 << (int)gear;
            if (gear > c.gear) c.gear = gear;
            return true;
        }

        // Higher tiers become possible over the course of the run. Pickups use
        // the full spread from the start. Both draw from simulation RNG only.
        static readonly int[] weight = { 0, 6, 5, 3, 2, 1 };
        static readonly int[] ready = { 0, 0, 1, 3, 5, 7 };
        public static Gear Roll(ref uint seed, int tick, bool onGround)
        {
            double minutes = tick / (60.0 * Rules.Rate);
            if (!onGround && Rng.Next(ref seed) >= Math.Min(.6, .15 + minutes * .06)) return Gear.Sword;
            double Chance(int i) => weight[i] * (onGround ? 1 : Math.Min(1, Math.Max(0, 1 + (minutes - ready[i]) * .5)));
            double sum = 0;
            for (int i = 1; i < Count; i++) sum += Chance(i);
            double value = Rng.Next(ref seed) * sum;
            for (int i = 1; i < Count; i++)
                if ((value -= Chance(i)) < 0) return (Gear)i;
            return Gear.Hammer;
        }
    }
}
