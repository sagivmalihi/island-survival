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
            // Vary the sand bars without moving the bridge, main paths or map.
            float distance = p.Length;
            float shore = Forest.StreamDistance(p);
            float cut = 0;
            if (distance > Forest.Radius - 3 || shore < 4.55f)
                cut = (PerlinNoise(49 + p.x * .31f, 56 + p.z * .31f) - .5f) * 1.35f +
                    (PerlinNoise(33 + p.x * 1.15f, 47 + p.z * 1.15f) - .5f) * .38f;
            float bank = Clamp01((shore - 1.95f + cut * Clamp01((Abs(p.x) - 2.2f) * .6f) *
                Clamp01((4.45f - shore) * 1.5f)) / 1.95f);
            float edge = Clamp01((distance - Forest.Radius + .5f + cut * 1.23f) / 2.3f);
            float hills = 0.29f * Sin(p.x * 0.27f) * Cos(p.z * 0.27f) + 0.19f * Sin(p.z * 0.39f - p.x * 0.08f);
            hills *= Clamp01((Abs(p.x) + Max(0, p.z) - 3) / 8) * Clamp01((bank - .76f) / .24f);
            hills *= 1 - Clamp01((distance - Forest.Radius + 5) / 4);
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

        // The same broad washes of colour carry across turf, grass blades and ferns.
        static float Glade(Point p)
        {
            float broad = PerlinNoise(p.x * .14f + 91, p.z * .12f + 22);
            float fine = PerlinNoise(p.x * .69f - 21, p.z * .57f + 51);
            return Clamp01(1.54f * broad + .47f * fine - .48f);
        }

        public static Color Grass(Point p) => Color.Lerp(C(0x307446), C(0xaccd49), Glade(p));

        // R is distance into the worn track. G is the beach, B is the meadow tint,
        // and A is reserved for soft contact shadows under roots, rocks and plants.
        // The shader adds the fine edge breakup at pixel scale.
        static Color Layers(Point p, float height)
        {
            float margin = PerlinNoise(p.x * .42f - 17, p.z * .39f + 74) - .5f;
            float wear = PerlinNoise(p.x * 1.68f + 39, p.z * 1.73f + 18) - .5f;
            float distance = Forest.TrailDistance(p) + margin * 1.04f + wear * .39f;
            float shore = Min(Forest.Radius + .4f - p.Length, Forest.StreamDistance(p) - 2.71f);
            float coast = Clamp01(1 - (shore + .85f * margin) / 1.86f);
            float sand = coast * Lerp(.74f, 1.15f, Clamp01(-height * 4.6f));
            return new Color(Clamp01(1 - distance / 3.25f), Clamp01(sand), Glade(p), 1);
        }

        const int Tiles = 8, Resolution = 68, Span = Tiles * Resolution;
        const float Step = .26f, Extent = Span * Step * .5f;

        static float[] Shade(GameState state)
        {
            // Stamp only vertices inside the footprint. Chunk edges use the same
            // sample as their neighbour, including the two banks under the bridge.
            var darkness = new float[(Span + 1) * (Span + 1)];
            void Stamp(Point p, float radius, float strength)
            {
                float cx = (p.x + Extent) / Step, cz = (p.z + Extent) / Step;
                float r = radius / Step;
                int left = Max(0, CeilToInt(cx - r)), right = Min(Span, FloorToInt(cx + r));
                int bottom = Max(0, CeilToInt(cz - r)), top = Min(Span, FloorToInt(cz + r));
                for (int z = bottom; z <= top; z++)
                    for (int x = left; x <= right; x++)
                    {
                        float dx = x - cx, dz = z - cz;
                        float weight = Max(0, 1 - (dx * dx + dz * dz) / (r * r));
                        int i = x + z * (Span + 1);
                        darkness[i] = Max(darkness[i], strength * weight * weight);
                    }
            }
            foreach (var o in state.obstacles)
                if (o.kind != ObstacleKind.Rail)
                    Stamp(o.at, o.radius * 2.05f + .27f, .84f);
            foreach (var patch in Meadow.Patches())
                Stamp(patch.at, patch.size * 1.18f, .67f);
            return darkness;
        }

        public static void Build(Transform root, Paint palette, GameState state)
        {
            // Split the terrain into tiles, sharing the same vertex positions along every seam.
            var shade = Shade(state);
            for (int tx = 0; tx < Tiles; tx++)
                for (int tz = 0; tz < Tiles; tz++)
                {
                    float dx = Max(0, Abs((tx + .5f) * Resolution * Step - Extent) - Resolution * Step * .5f);
                    float dz = Max(0, Abs((tz + .5f) * Resolution * Step - Extent) - Resolution * Step * .5f);
                    const float coast = Forest.Radius + 2.1f;
                    if (dx * dx + dz * dz > coast * coast) continue;
                    var b = new Batch();
                    for (int row = 0; row <= Resolution; row++)
                        for (int col = 0; col <= Resolution; col++)
                        {
                            int x = tx * Resolution + col, z = tz * Resolution + row;
                            Point p = new Point(x * Step - Extent, z * Step - Extent);
                            float h = Ground(p);
                            var layers = Layers(p, h);
                            layers.a -= shade[x + z * (Span + 1)];
                            int k = b.Vertex(new Vector3(p.x, h, p.z), Normal(p), layers);
                            if (row != 0 && col != 0 && p.LengthSquared < coast * coast)
                                b.Quad(k - Resolution - 2, k - 1, k, k - Resolution - 1);
                        }
                    b.Draw(palette, root, "Meadow " + tx + "." + tz, palette.land, false);
                }

            Lagoon.Build(root, palette);
        }
    }
}
