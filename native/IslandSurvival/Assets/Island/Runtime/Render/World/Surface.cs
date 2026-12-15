using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    public static class Surface
    {
        public const float SeaLevel = -0.33f;

        public static float Deck(float z)
        {
            float d = (z - Forest.BridgeZ) / Forest.BridgeHalfLength;
            return 0.09f + 0.33f * (1 - d * d);
        }

        public static float Ground(Point p)
        {
            float bank = Mathf.Clamp01((Forest.StreamDistance(p) - 1.95f) / 1.95f);
            float distance = p.Length;
            float edge = Clamp01((distance - 30.5f) / 2.3f);
            float hills = 0.29f * Sin(p.x * 0.27f) * Cos(p.z * 0.27f) + 0.19f * Sin(p.z * 0.39f - p.x * 0.08f);
            hills *= Clamp01((Abs(p.x) + Max(0, p.z) - 3) / 8) * Clamp01((bank - .76f) / .24f);
            hills *= 1 - Clamp01((distance - 26) / 4);
            return Mathf.Lerp(Mathf.Lerp(-0.54f, Max(hills, -.246f), bank), -0.87f, edge);
        }

        public static float Height(Point p) => Forest.OnBridge(p) ? Deck(p.z) : Ground(p);
        public static Vector3 At(Point p, float up = 0) => new Vector3(p.x, Height(p) + up, p.z);
        public static Vector3 Flat(Point p) => new Vector3(p.x, 0, p.z);
        public static Point Project(Vector3 p) => new Point(p.x, p.z);
        public static float Yaw(Point d) => Atan2(d.x, d.z) * Rad2Deg;
        public static Point Direction(float yaw) => new Point(Sin(yaw * Deg2Rad), Cos(yaw * Deg2Rad));
        public static Vector3 Normal(Point p)
        {
            if (Forest.OnBridge(p))
                return new Vector3(0, 1, 0.04125f * (p.z - Forest.BridgeZ)).normalized;
            const float d = 0.09f;
            var right = new Point(d, 0);
            var forward = new Point(0, d);
            return new Vector3(Ground(p - right) - Ground(p + right), 2 * d, Ground(p - forward) - Ground(p + forward)).normalized;
        }

        public static Color Grass(Point p)
        {
            float a = Mathf.PerlinNoise(p.x * .17f + 91, p.z * .19f + 22);
            float b = Mathf.PerlinNoise(p.x * .7f - 21, p.z * .7f + 51);
            Color lawn = Color.Lerp(C(0x489b54), C(0xc6db46), a * .7f + b * .34f);
            return Dye(lawn, 0.96f + 0.12f * b);
        }

        public static Color Pigment(Point p)
        {
            float d = Forest.TrailDistance(p);
            float bank = Forest.StreamDistance(p);
            float n = Mathf.PerlinNoise(p.x * .57f - 17, p.z * .59f + 74);
            float fine = Mathf.PerlinNoise(p.x * 2, p.z * 2);
            float path = d + (n - .5f) * 0.87f + (fine - .5f) * .32f;
            var earth = Color.Lerp(C(0xd99759), C(0xffdb8a), .43f * n + .32f * fine + .22f * Clamp01(2 - d));
            var lawn = Grass(p);
            var color = Color.Lerp(earth, C(0xd8b564), Clamp01((path - 1.46f) / .48f));
            color = Color.Lerp(color, lawn, Clamp01((path - 1.94f) / .51f));
            float shore = Min(30.9f - p.Length, bank - 2.49f);
            return Color.Lerp(Dye(C(0xfed58c), .89f + .17f * n), color, Clamp01(shore + (n - .5f) * 1.5f));
        }

        public static void Build(Transform root, Paint palette, GameState state)
        {
            var shore = new Batch();
            // Split the terrain into tiles, sharing the same vertex positions along every seam.
            const int tiles = 4, res = 64;
            for (int tx = 0; tx < tiles; tx++)
                for (int tz = 0; tz < tiles; tz++)
                {
                    var b = new Batch();
                    for (int row = 0; row <= res; row++)
                        for (int col = 0; col <= res; col++)
                        {
                            Point p = new Point((tx * res + col) * .26f - 33.28f, (tz * res + row) * .26f - 33.28f);
                            Color dye = Pigment(p);
                            // Paint soft occlusion around roots and the bases of rocks.
                            foreach (var o in state.obstacles)
                            {
                                if (o.kind == ObstacleKind.Rail)
                                    continue;
                                float d = (p - o.at).LengthSquared;
                                float span = o.radius * 2.15f;
                                if (d < span * span)
                                    dye = Dye(dye, Lerp(.53f, 1, d / (span * span)));
                            }
                            int k = b.Vertex(new Vector3(p.x, Ground(p), p.z), Normal(p), dye);
                            if (row != 0 && col != 0 && p.LengthSquared < 33 * 33)
                                b.Quad(k - res - 2, k - 1, k, k - res - 1);
                        }
                    b.Draw(palette, root, "Meadow " + tx + "." + tz, palette.land, false);
                }

            var r = Vector3.right * 124;
            var f = Vector3.forward * 124;
            var y = Vector3.up * SeaLevel;
            shore.Face(y - r - f, y - r + f, y + r + f, y + r - f, Color.white);
            shore.Draw(palette, root, "Turquoise lagoon", palette.water, false);
        }
    }
}
