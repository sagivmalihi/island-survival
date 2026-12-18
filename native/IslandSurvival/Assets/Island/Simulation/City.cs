using System;
using System.Collections.Generic;

namespace Island.Simulation
{
    // The map, street geometry and collision footprints use this same plan.
    public static class City
    {
        public readonly struct Block
        {
            public readonly Point at;
            public readonly float half;
            public Block(float x, float z, float half)
            {
                at = new Point(x, z);
                this.half = half;
            }
        }

        public static readonly Point Tram = new Point(-3.55f, -15);
        public static readonly Point Station = new Point(0, 4);
        public static readonly Point Fountain = new Point(4.3f, 14);
        public static readonly Point Cab = new Point(17.2f, 15.2f);
        public static readonly Point Van = new Point(-15.81f, -12.5f);
        public const float Pier = 4.42f;

        public static ReadOnlySpan<Block> Blocks => lots;
        static readonly Block[] downtown =
        {
            new Block(-9.75f, -15.4f, 2.98f), new Block(8.45f, -15.5f, 3.65f),
            new Block(-9.1f, -4.1f, 3.5f), new Block(9.7f, -3.5f, 3.2f),
            new Block(-10.4f, 7, 3.2f), new Block(10.7f, 7.2f, 3.15f),
            new Block(-9.6f, 18.3f, 3.3f), new Block(10.3f, 19, 3.05f),
            new Block(-8.7f, -24.9f, 2.15f), new Block(8.7f, -24.9f, 2.15f),
            new Block(-20.8f, -14.8f, 2.85f), new Block(20.8f, -14.8f, 2.85f),
            new Block(-21.2f, -4.15f, 3.5f), new Block(21.2f, -4.15f, 3.5f),
            new Block(-20.7f, 7.6f, 3.4f), new Block(20.7f, 7.6f, 3.4f)
        };

        static readonly Block[] lots = Districts();
        public static int OldTownCount => downtown.Length;
        static Block[] Districts()
        {
            var blocks = new List<Block>(downtown);
            // Keep a few bombed-out lots open as overgrown squares. The same
            // plots define the architecture, wall footprints and paving.
            uint seed = Rng.Seed(1193);
            for (int row = -6; row <= 5; row++)
                for (int column = -5; column <= 5; column++)
                {
                    if (column == 0) continue;
                    var p = new Point(column * 11.2f - Math.Sign(column) * 1.2f, 7.1f + row * 11.05f);
                    if (p.Length > 61.25f || (Math.Abs(column) <= 2 && row >= -3 && row <= 1)) continue;
                    if (Rng.Next(ref seed) < .18) continue;
                    blocks.Add(new Block(p.x, p.z, 2.38f + 1.29f * (float)Rng.Next(ref seed)));
                }
            return blocks.ToArray();
        }

        public static ReadOnlySpan<Point> Lamps => lampSites;
        static readonly Point[] lampSites =
        {
            new Point(3.86f, -18.5f), new Point(-3.95f, -9.7f), new Point(4.25f, -6.9f),
            new Point(6.4f, .35f), new Point(-6.4f, .35f), new Point(5.9f, 9.1f),
            new Point(-5.9f, 10.6f), new Point(-14.2f, 14.7f), new Point(14.1f, -9.4f),
            new Point(-18, 2.5f), new Point(18, 2.5f), new Point(6.1f, 23.1f),
            new Point(-6.1f, 23.1f), new Point(3.86f, -25.5f)
        };

        public static ReadOnlySpan<Point> Garden => gardenSites;
        static readonly Point[] gardenSites =
        {
            new Point(-7, 23), new Point(-3.5f, 25), new Point(0, 25.7f),
            new Point(3.5f, 25), new Point(7, 23)
        };

        public static float TrailDistance(Point p)
        {
            float x = Math.Abs(p.x);
            float north = Math.Min(x, Math.Min(Math.Abs(x - 15.6f), Math.Abs(x - 26.8f)));
            float east = Math.Min(Math.Abs(p.z + 21.3f), Math.Abs(p.z + 9.5f));
            east = Math.Min(east, Math.Min(Math.Abs(p.z - 1.5f), Math.Abs(p.z - 12.8f)));
            if (x > 27) north = Math.Abs((x - 26.8f + 5.6f) % 11.2f - 5.6f);
            east = Math.Min(east, Math.Abs(p.z - 22.9f));
            if (p.z > 23 || p.z < -21.3f) east = Math.Abs((Math.Abs(p.z - 1.575f) + 5.525f) % 11.05f - 5.525f);
            return Math.Min(north, east);
        }

        internal static Obstacle[] Layout()
        {
            var list = new List<Obstacle>();
            void Add(ObstacleKind kind, Point p, float r) => list.Add(new Obstacle(kind, p, r));
            void Tree(float x, float z, float radius) => Add(ObstacleKind.Tree, new Point(x, z), radius);
            void Stone(float x, float z, float radius) => Add(ObstacleKind.Stone, new Point(x, z), radius);

            foreach (var b in Blocks)
            {
                // A solid centre also rejects teleports inside the walls. Four
                // smaller circles round the corners without blocking the alleys.
                Add(ObstacleKind.Building, b.at, 1.03f * b.half);
                for (int x = -1; x <= 1; x += 2)
                    for (int z = -1; z <= 1; z += 2)
                        Add(ObstacleKind.Building, b.at + new Point(x, z) * (.60f * b.half), .44f * b.half);
            }
            for (int i = -2; i <= 2; i++)
                Add(ObstacleKind.Building, Tram + new Point(0, i * 1.07f), 1.06f);
            for (int i = -1; i <= 1; i++)
            {
                Add(ObstacleKind.Building, Cab + new Point(i, 0), .88f);
                Add(ObstacleKind.Building, Van + new Point(0, i * 1.15f), .93f);
            }
            for (int side = -1; side <= 1; side += 2)
                for (int end = -1; end <= 1; end += 2)
                    Add(ObstacleKind.Pillar, Station + new Point(side * Pier, end * .75f), 1.06f);
            foreach (var p in Lamps) Add(ObstacleKind.Pillar, p, .22f);
            foreach (var p in Garden) Add(ObstacleKind.Pillar, p, .57f);
            Add(ObstacleKind.Pillar, Fountain, 1.68f);

            Tree(-5.6f, -20.7f, .55f); Tree(3.6f, -10.4f, .45f); Tree(-6.6f, -9.3f, .39f);
            Tree(14.4f, -16.2f, .55f); Tree(-14.95f, -5.4f, .36f); Tree(13, 1.7f, .42f);
            Tree(-10.9f, 1.23f, .55f); Tree(-3.2f, 14.5f, .61f); Tree(15, 19.4f, .48f);
            Tree(-19.4f, 15.4f, .52f); Tree(23.1f, -9.6f, .38f); Tree(-24.8f, 12.2f, .44f);
            Tree(1.8f, 22.5f, .47f); Tree(-8.8f, 25.9f, .42f); Tree(-12.9f, -20.4f, .56f);

            Stone(2.4f, -16, .55f); Stone(-2.1f, -6.3f, .62f); Stone(-8.4f, -.18f, .68f);
            Stone(14.5f, 5.2f, .74f); Stone(-14.3f, 6.1f, .6f); Stone(-6.3f, 15.8f, .48f);
            Stone(-2.35f, 22.1f, .75f); Stone(7.65f, 12.1f, .54f); Stone(19.2f, 11.9f, .54f);
            Stone(-23, 1.6f, .71f); Stone(16.8f, -16, .7f); Stone(-18.5f, -8.35f, .56f);
            // Pocket gardens in the open lots and uneven trees along the boulevard.
            uint seed = Rng.Seed(9182);
            for (int i = 0; i < 520; i++)
            {
                Point p = Forest.Sample(ref seed);
                if (p.LengthSquared < 29 * 29 || p.Length > Forest.Radius - 2.3f ||
                    TrailDistance(p) < 1.5f || Math.Abs(p.x) < 4.2f ||
                    list.Exists(o => (o.at - p).Length < o.radius + 2.25f)) continue;
                if (i % 3 == 0) Stone(p.x, p.z, .51f);
                else Tree(p.x, p.z, .46f);
            }
            return list.ToArray();
        }

        internal static Pickup[] Pickups()
        {
            var items = new List<Pickup>();
            var obstacles = Layout();
            foreach (float z in new[] { -19f, -16f, -13f, -10f, -7f })
                items.Add(new Pickup(new Point(-.54f, z)));
            items.Add(new Pickup(new Point(0, 1.2f), PickupKind.Teleport));
            items.Add(new Pickup(new Point(-16, 13), PickupKind.Hammer));

            void Row(Point start, Point step, int count)
            {
                for (int i = 0; i < count; i++)
                {
                    var p = start + step * i;
                    if (!Forest.Open(obstacles, p, .9f) ||
                        (p - Forest.Start).Length < 4 || (p - Forest.Rival).Length < 3 ||
                        items.Exists(item => (item.at - p).Length < (item.kind == PickupKind.Coin ? 3 : 6)))
                        continue;
                    items.Add(new Pickup(p));
                }
            }
            Row(new Point(0, 7.4f), new Point(0, 3.35f), 5);
            foreach (int sign in new[] { -1, 1 })
            {
                Row(new Point(sign * 15.6f, -19.1f), new Point(0, 3.47f), 12);
                Row(new Point(sign * 6.2f, 1.5f), new Point(sign * 3.4f, 0), 7);
                Row(new Point(sign * 3.8f, 12.8f), new Point(sign * 3.36f, 0), 7);
                Row(new Point(sign * 5.25f, -9.5f), new Point(sign * 3.5f, 0), 5);
                Row(new Point(sign * 5.8f, -21.4f), new Point(sign * 3.6f, 0), 4);
            }
            return items.ToArray();
        }
    }
}
