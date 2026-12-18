using System;

namespace Island.Simulation
{
    // The state has fields only. A snapshot and the next Intent for each slot fully describe a tick.
    [Serializable]
    public struct Point
    {
        public float x, z;
        public Point(float x, float z) { this.x = x; this.z = z; }

        public float LengthSquared => x * x + z * z;
        public float Length => (float)Math.Sqrt(LengthSquared);
        public Point Unit => LengthSquared > 1e-10f ? this / Length : default;
        public Point Right => new Point(z, -x);
        public float Dot(Point other) => x * other.x + z * other.z;
        public static Point operator +(Point a, Point b) => new Point(a.x + b.x, a.z + b.z);
        public static Point operator -(Point a, Point b) => new Point(a.x - b.x, a.z - b.z);
        public static Point operator *(Point a, float f) => new Point(a.x * f, a.z * f);
        public static Point operator /(Point a, float f) => new Point(a.x / f, a.z / f);
        public Point Limit(float max) => LengthSquared > max * max ? Unit * max : this;
        public bool IsFinite => !(float.IsNaN(x) || float.IsNaN(z) || float.IsInfinity(x) || float.IsInfinity(z));
    }

    public enum Outfit { Dragon, Fox, Cat, Unicorn, Wolf, Axolotl, Robot, Bunny, Panda, Explorer, Capybara, Penguin, Custom }
    public enum Realm { Forest, Reef, City }
    public enum Gear { Sword, Hammer, Bow, Wand, Rifle, Bazooka }
    public enum Item { None, Life, Hammer, Fox, Bow, Wand, Rifle, Bazooka }
    public enum PickupKind { Coin, Teleport, Hammer, Bow, Wand, Rifle, Bazooka }
    public enum ObstacleKind { Tree, Stone, Rail, Blossom, Coral, Building, Pillar }
    // Treasure, Slide and Finish belong to the maze. New cues go at the end so saved numbers keep their meaning.
    public enum Cue { Coin, Swing, Hit, Poof, Spawn, Purchase, Upgrade, Swap, Magic, Warp, Arrive, Jump, Land, Shot, Impact, Burst,
        Treasure, Slide, Finish }

    public struct Intent
    {
        public Point move, aim;
        public bool run, jump, attack;
        public Item buy;
        public Gear? equip;
        public Outfit? wear;
        public Point? teleport;
        // Maze only: open or close the push view, and the push itself.
        public Plan plan;
        public Push? push;
    }

    public readonly struct Effect
    {
        public readonly int slot, winner;
        public readonly Point at;
        public readonly Cue cue;
        public readonly Gear gear;
        public readonly Loot loot;
        public Effect(int slot, Point at, Cue cue, Gear gear = Gear.Sword, int winner = -1, Loot loot = Loot.None)
        { this.slot = slot; this.at = at; this.cue = cue; this.gear = gear; this.winner = winner; this.loot = loot; }
    }

    [Serializable]
    public sealed class Character
    {
        public string name;
        public bool npc;
        public Point position, facing, slide;
        public int hp, lives, coins, knockouts;
        public int stun, protection, cooldown, respawn, teleportCooldown;
        public int jumpTick, jumpBuffer, rest;
        public bool jumpHeld;
        public Gear gear;
        public Outfit outfit;
        public Design design;
        public int weapons;
        public bool hasFox, hasTeleport;
        public bool hasHammer => Weapons.Owns(this, Gear.Hammer);
        public bool Alive => hp > 0;
        public float Elevation => Rules.Elevation(jumpTick);
    }

    [Serializable]
    public struct Pickup
    {
        public Point at;
        public PickupKind kind;
        public bool active;
        public Pickup(Point at, PickupKind kind = PickupKind.Coin)
        {
            this.at = at;
            this.kind = kind;
            active = true;
        }
    }

    [Serializable]
    public struct Obstacle
    {
        public ObstacleKind kind;
        public Point at;
        public float radius;
        public Obstacle(ObstacleKind kind, Point at, float radius)
        {
            this.kind = kind;
            this.at = at;
            this.radius = radius;
        }
    }

    [Serializable]
    public struct Shot
    {
        public int owner;
        public Gear gear;
        public Point at, direction;
        public float remaining;
    }

    [Serializable]
    public sealed class GameState
    {
        public int version = 5;
        public Mode mode;
        public Realm realm;
        public uint rng;
        public int tick;
        public Character[] players;
        public Shot[] shots = new Shot[Rules.Slots * 4];
        public int shotCount;
        public Pickup[] pickups;
        public Obstacle[] obstacles;
        // Read only when mode is Maze. Unity's JSON fills an unused board with empty values.
        public MazeBoard maze;
    }

    // Same mixer and mulberry32 sequence as src/sim/rng.ts.
    public static class Rng
    {
        public static uint Seed(uint seed)
        {
            unchecked
            {
                uint h = seed ^ 0x9e3779b9u;
                h = (h ^ (h >> 16)) * 0x85ebca6bu;
                h = (h ^ (h >> 13)) * 0xc2b2ae35u;
                return h ^ (h >> 16);
            }
        }

        public static double Next(ref uint state)
        {
            unchecked
            {
                uint s = state += 0x6d2b79f5u;
                uint t = (s ^ (s >> 15)) * (s | 1);
                t ^= t + (t ^ (t >> 7)) * (t | 61);
                return (t ^ (t >> 14)) / 4294967296.0;
            }
        }
    }
}
