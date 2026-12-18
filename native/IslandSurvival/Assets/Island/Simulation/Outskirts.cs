using System;
using System.Collections.Generic;

namespace Island.Simulation
{
    // Two winding orbits and eight spokes connect the original paths to the headlands.
    // Terrain paint, navigation, encounter placement and the map use this same function.
    public static class Outskirts
    {
        public static float Paths(Point p)
        {
            float r2 = p.LengthSquared;
            if (r2 < 14 * 14) return 20;
            float radius = (float)Math.Sqrt(r2);
            float ring = radius + 2.6f * (float)Math.Sin(.14f * p.x + .1f * p.z)
                + 1.75f * (float)Math.Sin(.04f * p.x - .17f * p.z);
            float x = Math.Abs(p.x), z = Math.Abs(p.z);
            float spoke = Math.Min(Math.Min(x, z), Math.Abs(x - z) * .707107f);
            return Math.Min(Math.Min(Math.Abs(ring - 39), Math.Abs(ring - 56)),
                Math.Max(spoke, Math.Max(20 - radius, radius - 59)));
        }

        internal static void Grow(List<Obstacle> obstacles, bool forest)
        {
            uint seed = Rng.Seed(forest ? 492u : 154u);
            for (int i = 0; i < 2000; i++)
            {
                Point p = Forest.Sample(ref seed);
                if (p.LengthSquared < 31 * 31 || (forest && Forest.StreamDistance(p) < 3.9f)) continue;
                ObstacleKind kind = i % 4 == 0 ? ObstacleKind.Stone :
                    forest ? (i % 17 == 0 ? ObstacleKind.Blossom : ObstacleKind.Tree) :
                    i % 5 == 0 ? ObstacleKind.Pillar : ObstacleKind.Coral;
                float r = (float)Rng.Next(ref seed);
                float size = kind switch
                {
                    ObstacleKind.Tree => .39f + .46f * r,
                    ObstacleKind.Stone => .39f + .52f * r,
                    ObstacleKind.Blossom => .96f + .54f * r,
                    ObstacleKind.Pillar => 1.1f + .65f * r,
                    _ => .71f + .63f * r
                };
                if (p.Length + size > Forest.Radius - .85f || Paths(p) < size + 1.9f) continue;
                float aisle = kind == ObstacleKind.Stone ? 1.4f : forest ? 2.7f : 1.9f;
                if (obstacles.Exists(o => (p - o.at).Length < o.radius + size + aisle)) continue;
                obstacles.Add(new Obstacle(kind, p, size));
            }
        }

        static bool Clear(List<Pickup> items, Point at, float space)
        {
            foreach (var item in items)
            {
                float gap = item.kind == PickupKind.Coin ? space : 6;
                if ((at - item.at).LengthSquared < gap * gap) return false;
            }
            return true;
        }

        static bool Route(Realm realm, Point p, Obstacle[] obstacles)
        {
            if (realm == Realm.Forest && Forest.StreamDistance(p) < 3.6f) return false;
            return Worlds.TrailDistance(realm, p) < 1.35f && Forest.Open(obstacles, p, 1.1f);
        }

        internal static Pickup[] Stock(GameState state, Pickup[] core)
        {
            var items = new List<Pickup>(core);
            // Each weapon has a field location as well as a shop price. Keep a
            // reachable bow close to the first junction and rare finds farther out.
            Point Find(Point origin)
            {
                Point best = default;
                float score = float.MaxValue;
                for (int z = -14; z <= 14; z++)
                    for (int x = -14; x <= 14; x++)
                    {
                        float distance = x * x + z * z;
                        if (distance >= score) continue;
                        var p = origin + new Point(x, z);
                        if (!Route(state.realm, p, state.obstacles) || !Clear(items, p, 4)) continue;
                        score = distance;
                        best = p;
                    }
                if (score == float.MaxValue) throw new InvalidOperationException("No clear spot for treasure.");
                return best;
            }
            items.Add(new Pickup(Find(new Point(29, -20)), PickupKind.Bow));
            items.Add(new Pickup(Find(new Point(-31, -30)), PickupKind.Wand));
            items.Add(new Pickup(Find(new Point(42, 35)), PickupKind.Rifle));
            items.Add(new Pickup(Find(new Point(-34, 44)), PickupKind.Bazooka));
            uint seed = Rng.Seed(1043 + (uint)state.realm);
            for (int i = 0; i < 6000 && items.Count < 148; i++)
            {
                var p = Forest.Sample(ref seed);
                if (p.LengthSquared < 28 * 28 || (p - Forest.Start).LengthSquared < 25 ||
                    !Route(state.realm, p, state.obstacles) || !Clear(items, p, 4.25f)) continue;
                items.Add(new Pickup(p));
            }
            return items.ToArray();
        }
    }
}
