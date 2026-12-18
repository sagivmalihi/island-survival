using System;
using System.Collections.Generic;

namespace Island.Simulation
{
    // Each arch spans a clear route. Its two bases are solid, the passage
    // between them is open all the way to the highest possible jump.
    public static class Reef
    {
        public readonly struct Arch
        {
            public readonly Point left, right;
            public readonly float radius;

            public Arch(Point first, Point second, float width)
            {
                left = first;
                right = second;
                radius = width;
            }
        }

        public static ReadOnlySpan<Arch> Arches => gates;
        static readonly Arch[] gates =
        {
            new Arch(new Point(-4.32f, -12), new Point(4.39f, -11.6f), 1.53f),
            new Arch(new Point(-15.4f, 10.1f), new Point(-6.22f, 9.83f), 1.36f),
            new Arch(new Point(17.83f, 3.57f), new Point(26.35f, 4.63f), 1.72f),
            new Arch(new Point(-4.4f, 41.4f), new Point(4.5f, 40.6f), 1.7f),
            new Arch(new Point(-43, -37), new Point(-36, -43), 1.62f),
            new Arch(new Point(36, -5), new Point(38, 4.3f), 1.77f),
            new Arch(new Point(-56, -4.7f), new Point(-54, 4.7f), 1.88f)
        };

        // A bright channel through the entrance opens out into two loops.
        // Shorter cross-cuts keep the centre accessible from either side.
        static readonly Point[][] Trails =
        {
            new[] { Forest.Start, Forest.Rival, new Point(0, 1.4f) },
            new[] {
                new Point(0, 1.4f), new Point(-5, 6), new Point(-11, 9), new Point(-11, 17),
                new Point(-5, 22), new Point(4, 21), new Point(11, 16), new Point(10, 9),
                new Point(4, 5), new Point(0, 1.4f)
            },
            new[] {
                new Point(-11, 17), new Point(-19, 14), new Point(-23, 7), new Point(-21, -3),
                new Point(-15, -10), new Point(-10, -18), Forest.Start, new Point(9, -20),
                new Point(16, -14), new Point(22, -5), new Point(22, 5), new Point(17, 11), new Point(11, 16)
            },
            new[] { new Point(-15, -10), new Point(-8, -4), Forest.Rival, new Point(9, -5), new Point(16, -14) }
        };

        public static float TrailDistance(Point p)
        {
            float best = float.MaxValue;
            foreach (var line in Trails)
                for (int i = 1; i < line.Length; i++)
                {
                    var v = line[i] - line[i - 1];
                    var d = p - line[i - 1];
                    float t = Math.Max(0, Math.Min(1, d.Dot(v) / v.LengthSquared));
                    best = Math.Min(best, (d - v * t).LengthSquared);
                }
            return Math.Min(Outskirts.Paths(p), (float)Math.Sqrt(best));
        }

        internal static Obstacle[] Layout()
        {
            var layout = new List<Obstacle>();
            foreach (var arch in Arches)
            {
                layout.Add(new Obstacle(ObstacleKind.Pillar, arch.left, arch.radius));
                layout.Add(new Obstacle(ObstacleKind.Pillar, arch.right, arch.radius));
            }
            void Coral(float x, float z, float r) =>
                layout.Add(new Obstacle(ObstacleKind.Coral, new Point(x, z), r));
            Coral(-3.98f, -17.38f, 1.07f);
            Coral(4.27f, -16.19f, 1.21f);
            Coral(5.83f, -6.53f, 1.14f);
            Coral(-4.63f, .13f, 1.23f);
            Coral(.71f, 12.74f, 2.24f);

            // Decouple the fixed reef from the per-match random stream.
            uint seed = Rng.Seed(341);
            for (int i = 0; i < 640; i++)
            {
                var p = Forest.Sample(ref seed, 31);
                var kind = i % 5 == 0 ? ObstacleKind.Pillar : i % 3 == 0 ? ObstacleKind.Stone : ObstacleKind.Coral;
                float unit = (float)Rng.Next(ref seed);
                float radius = kind == ObstacleKind.Stone ? .47f + .36f * unit :
                    kind == ObstacleKind.Pillar ? 1.12f + .74f * unit : .73f + .65f * unit;
                if (p.Length + radius > 31 - .58f || TrailDistance(p) < radius + 2.05f ||
                    (p.z < 2 && Math.Abs(p.x) < 5.78f))
                    continue;
                if (layout.Exists(o => (p - o.at).Length < o.radius + radius + 1.64f))
                    continue;
                layout.Add(new Obstacle(kind, p, radius));
            }
            Outskirts.Grow(layout, false);
            return layout.ToArray();
        }

        internal static Pickup[] Pickups()
        {
            var list = new List<Pickup>();
            for (int z = -19; z <= -7; z += 3)
                list.Add(new Pickup(new Point(-.54f, z)));
            list.Add(new Pickup(new Point(0, 1.4f), PickupKind.Teleport));
            list.Add(new Pickup(new Point(-11, 17), PickupKind.Hammer));
            for (int path = 1; path < Trails.Length; path++)
            {
                var line = Trails[path];
                for (int i = 1; i < line.Length; i++)
                {
                    var a = line[i - 1];
                    var delta = line[i] - a;
                    int count = (int)(delta.Length / 3);
                    for (int j = 1; j <= count; j++)
                    {
                        var p = a + delta * (j / (float)count);
                        if ((p - Forest.Start).Length < 4.6f || (p - Forest.Rival).Length < 3 ||
                            list.Exists(o => (p - o.at).Length < (o.kind == PickupKind.Coin ? 2.99f : 5.99f)))
                            continue;
                        list.Add(new Pickup(p));
                    }
                }
            }
            return list.ToArray();
        }
    }
}
