using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;

namespace Island.World
{
    public sealed partial class CityView
    {
        static float BlockDistance(Point p)
        {
            float d = 100;
            var blocks = City.Blocks;
            for (int i = 0; i < blocks.Length; i++)
            {
                var block = blocks[i];
                var delta = p - block.at;
                d = Min(d, Max(Abs(delta.x), Abs(delta.z)) - block.half);
            }
            return d;
        }

        static float Pavement(float distance) => SmoothStep(0, .106f, InverseLerp(1.32f, .94f, distance));
        public static float Ground(Point p) => Pavement(BlockDistance(p));

        // Stamp the contact shade once. Walking and jumping use the same rounded
        // transition up to the pavement as the rendered road.
        void Roads(GameState state)
        {
            const int span = 560, stride = span + 1, tiles = 8, cells = span / tiles;
            const float step = .25f, edge = span * step * .5f;
            var shade = new float[stride * stride];
            foreach (var o in state.obstacles)
            {
                float x = (o.at.x + edge) / step;
                float z = (o.at.z + edge) / step;
                float r = (o.radius * 1.45f + .68f) / step;
                for (int j = Max(0, FloorToInt(z - r)); j <= Min(span, z + r); j++)
                    for (int i = Max(0, FloorToInt(x - r)); i <= Min(span, x + r); i++)
                    {
                        float dx = i - x, dz = j - z;
                        float t = Clamp01(1 - (dx * dx + dz * dz) / (r * r));
                        int index = j * stride + i;
                        shade[index] = Max(shade[index], t * t * .86f);
                    }
            }

            var ground = paint.Material("CityRoad");
            for (int tx = 0; tx < tiles; tx++)
                for (int tz = 0; tz < tiles; tz++)
                {
                    var b = new Batch();
                    for (int j = 0; j <= cells; j++)
                        for (int i = 0; i <= cells; i++)
                        {
                            int ix = tx * cells + i, iz = tz * cells + j;
                            var p = new Point(ix * step - edge, iz * step - edge);
                            float d = BlockDistance(p);
                            float h = Pavement(d);
                            float edgeShade = .64f * Clamp01(1 - d / .91f);
                            float ao = 1 - Max(edgeShade, shade[iz * stride + ix]);
                            float wear = Clamp01(City.TrailDistance(p) * .34f);
                            float grass = Max(Clamp01(1 - d * .79f), Clamp01((p.Length - Forest.Radius + 4.9f) * .19f));
                            int k = b.Vertex(new Vector3(p.x, h, p.z), up, new Color(h / .106f, wear, grass, ao));
                            if (i > 0 && j > 0)
                                b.Quad(k - cells - 2, k - 1, k, k - cells - 1);
                        }
                    b.Draw(paint, root, "Sunken cobbles", ground, false);
                }
        }

        static void Kerb(Batch b, Front wall, float half, Scatter rng)
        {
            float extent = half + 1.2f;
            int count = RoundToInt(extent * 2 / .84f);
            float step = extent * 2 / count;
            for (int i = 0; i < count; i++)
            {
                if (rng.Roll < .12f) continue;
                float u = -extent + step * (i + .5f);
                wall.Box(u, .058f, 1.16f, step - .022f, .118f, .22f,
                    Dye(Limestone, rng.Range(.57f, .89f)), rng.Range(-1.15f, 1.15f));
            }
        }
    }
}
