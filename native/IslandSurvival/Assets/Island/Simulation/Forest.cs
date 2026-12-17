using System;
using System.Collections.Generic;

namespace Island.Simulation
{
    // The trail, streams, trees, collision circles and map share one set of coordinates.
    public static class Forest
    {
        public const float Radius = 68;
        public const float BridgeZ = -8;
        public const float BridgeHalfWidth = 2.15f;
        public const float BridgeHalfLength = 4;
        public static readonly Point Start = new Point(0, -22);
        public static readonly Point Rival = new Point(0, -2);
        public static readonly Point Grove = new Point(-7, 12);
        static readonly Point[] Trail = {
            new Point(-3,-29), Start, new Point(0,-12), new Point(0,-4), new Point(0,0),
            new Point(3,6), new Point(3,13), new Point(0,20), new Point(-9,23),
            new Point(-17,18), new Point(-19,9), new Point(-16,1), new Point(-8,-2), new Point(0,0)
        };
        static readonly Point[] Shore = {
            new Point(3,6), new Point(10,10), new Point(18,7), new Point(21,1),
            new Point(19,-8), new Point(16,-15), new Point(10,-20), Start,
            new Point(-9,-21), new Point(-16,-18), new Point(-20,-12), new Point(-19,9)
        };
        // Read-only views for building the scenery and planning review routes at startup.
        public static IReadOnlyList<Point> TrailPoints => Array.AsReadOnly(Trail);
        public static IReadOnlyList<Point> ShorePoints => Array.AsReadOnly(Shore);
        public static float StreamZ(float x) => BridgeZ + 2 * (float)Math.Sin(x * 0.24f) * Math.Min(1, Math.Abs(x) / 12);
        public static float StreamDistance(Point p) => Math.Abs(p.z - StreamZ(p.x));
        public static bool OnBridge(Point p) => Math.Abs(p.x) <= BridgeHalfWidth && Math.Abs(p.z - BridgeZ) <= BridgeHalfLength;

        public static float TrailDistance(Point p) =>
            Math.Min(Outskirts.Paths(p), Math.Min(DistanceToLine(p, Trail), DistanceToLine(p, Shore) + 0.4f));

        static float DistanceToLine(Point p, Point[] line)
        {
            float d = float.MaxValue;
            for (int i = 1; i < line.Length; i++)
            {
                var edge = line[i] - line[i - 1];
                var rel = p - line[i - 1];
                var along = Math.Max(0, Math.Min(1, rel.Dot(edge) / edge.LengthSquared));
                d = Math.Min(d, (rel - edge * along).LengthSquared);
            }
            return (float)Math.Sqrt(d);
        }

        internal static Obstacle[] Layout()
        {
            var list = new List<Obstacle>();
            void Tree(float x, float z, float r, ObstacleKind kind = ObstacleKind.Tree)
                => list.Add(new Obstacle(kind, new Point(x, z), r));

            Tree(Grove.x, Grove.z, 2.35f, ObstacleKind.Blossom);
            Tree(-4.8f, -18, 0.79f);
            Tree(5.4f, -15, 0.92f);
            Tree(-6.5f, -3.4f, 0.7f);
            Tree(7.6f, 0, 0.72f);
            Tree(13, 18, 1.28f, ObstacleKind.Blossom);
            Tree(-11.5f, -13.6f, 0.68f, ObstacleKind.Blossom);
            Tree(6.9f, -24, 0.7f);
            // Closely spaced rail circles keep both players on the deck. The stream is shallow elsewhere.
            for (int i = -6; i <= 6; i++)
                for (int side = -1; side <= 1; side += 2)
                    Tree(BridgeHalfWidth * side, BridgeZ + i * 0.6f, 0.18f, ObstacleKind.Rail);

            uint seed = Rng.Seed(72);
            for (int i = 0; i < 430; i++)
            {
                var p = Sample(ref seed, 31);
                bool stone = i % 3 == 0;
                float r = 0.38f + (float)Rng.Next(ref seed) * (stone ? 0.55f : 0.42f);
                if (StreamDistance(p) < 3.8f || TrailDistance(p) < r + 2.45f ||
                    p.Length + r > 31 - 0.75f || (p - Grove).Length < 6 ||
                    (p.z < 5 && Math.Abs(p.x) < 5.4f))
                    continue;
                if (list.Exists(o => (o.at - p).Length < r + o.radius + (stone ? 1.4f : 3)))
                    continue;
                list.Add(new Obstacle(stone ? ObstacleKind.Stone : ObstacleKind.Tree, p, r));
            }
            Outskirts.Grow(list, true);
            return list.ToArray();
        }

        public static bool Clear(Obstacle[] obstacles, Point from, Point to, float radius)
        {
            Point line = to - from;
            float squared = line.LengthSquared;
            if (squared < 1e-8f)
                return Open(obstacles, from, radius);
            float midX = (from.x + to.x) * .5f, midZ = (from.z + to.z) * .5f;
            float halfX = Math.Abs(line.x) * .5f + radius, halfZ = Math.Abs(line.z) * .5f + radius;
            foreach (var o in obstacles)
            {
                if (Math.Abs(o.at.x - midX) > halfX + o.radius || Math.Abs(o.at.z - midZ) > halfZ + o.radius) continue;
                Point offset = o.at - from;
                float along = Math.Max(0, Math.Min(1, offset.Dot(line) / squared));
                float gap = o.radius + radius;
                if ((offset - line * along).LengthSquared < gap * gap)
                    return false;
            }
            return true;
        }

        // Rounded stones narrow toward the top. Restore clearance gradually on the
        // way down, even if the player lets go of the stick directly above a rock.
        static float Gap(Obstacle o, float radius, float elevation) =>
            o.kind == ObstacleKind.Stone ? Math.Max(0, o.radius + radius - 1.15f * elevation) : o.radius + radius;

        public static bool Open(Obstacle[] obstacles, Point point, float radius, float elevation = 0)
        {
            if (point.LengthSquared > (Radius - radius) * (Radius - radius))
                return false;
            foreach (var o in obstacles)
            {
                float gap = Gap(o, radius, elevation);
                if ((o.at - point).LengthSquared < gap * gap)
                    return false;
            }
            return true;
        }

        public static Point Resolve(Obstacle[] obstacles, Point point, float radius = Rules.Body, float elevation = 0)
        {
            for (int i = 0; i < 8; i++)
            {
                point = point.Limit(Radius - radius - 0.0001f);
                bool moved = false;
                foreach (var o in obstacles)
                {
                    var offset = point - o.at;
                    float gap = Gap(o, radius, elevation);
                    if (offset.LengthSquared >= gap * gap)
                        continue;
                    Point away = offset.LengthSquared < 1e-8f ? new Point(1, 0) : offset.Unit;
                    point = o.at + away * (gap + 0.0001f);
                    moved = true;
                }
                if (!moved)
                    return point;
            }
            // A target between overlapping circles (e.g. a tap along a rail).
            for (int i = 1; i <= 40; i++)
                foreach (var direction in Directions)
                {
                    Point candidate = point + direction * (i * 0.12f);
                    if (Open(obstacles, candidate, radius, elevation))
                        return candidate;
                }
            return Start;
        }

        static readonly Point[] Directions = {
            new Point(1,0), new Point(-1,0), new Point(0,1), new Point(0,-1)
        };

        internal static Pickup[] Pickups()
        {
            var list = new List<Pickup>();
            // Follow the stars to the bridge, then the two loops meet at the fork.
            foreach (float z in new float[] { -19, -16, -13, -10, -7 })
                list.Add(new Pickup(new Point(-.54f, z)));
            list.Add(new Pickup(new Point(0, 1.2f), PickupKind.Teleport));
            list.Add(new Pickup(new Point(-17, 18), PickupKind.Hammer));
            void Coins(Point[] line, int start, int end)
            {
                for (int i = start; i <= end; i++)
                {
                    Point a = line[i - 1], v = line[i] - a;
                    int n = (int)(v.Length / 3);
                    for (int j = 1; j <= n; j++)
                    {
                        var at = a + v * (j / (float)n);
                        if ((at - Start).Length < 4.6f || (at - Rival).Length < 3 ||
                            list.Exists(o => (o.at - at).Length < (o.kind == PickupKind.Coin ? 2.99f : 5.99f)))
                            continue;
                        list.Add(new Pickup(at));
                    }
                }
            }
            Coins(Trail, 5, Trail.Length - 1);
            Coins(Shore, 1, Shore.Length - 1);
            return list.ToArray();
        }

        internal static Point Sample(ref uint seed, float range = Radius) =>
            new Point((float)(Rng.Next(ref seed) * 2 - 1) * range, (float)(Rng.Next(ref seed) * 2 - 1) * range);

        internal static Point Spawn(GameState state, float clearance)
        {
            Point best = Start;
            float quality = -1;
            for (int i = 0; i < 120; i++)
            {
                Point p = Sample(ref state.rng);
                if (!Open(state.obstacles, p, 1.2f) ||
                    (state.realm == Realm.Forest && StreamDistance(p) < 3.5f) ||
                    Worlds.TrailDistance(state.realm, p) > 2)
                    continue;
                float distance = Radius * 2;
                foreach (var c in state.players)
                    if (c.Alive)
                        distance = Math.Min(distance, (c.position - p).Length);
                foreach (var pick in state.pickups)
                    if (pick.active && (pick.at - p).Length < 1.4f)
                        distance = 0;
                if (distance > quality)
                { quality = distance; best = p; }
                if (distance >= clearance)
                    break;
            }
            return best;
        }
    }
}
