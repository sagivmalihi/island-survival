using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;

namespace Island.World
{
    public static class Meadow
    {
        static readonly int[] Petals = { 0xfffdea, 0xffdd39, 0xff7268, 0xfffbe5, 0xff9bc7, 0xffb531 };
        static readonly int[] Greens = { 0x419e48, 0x82bd31, 0x3b963b, 0xa1c82c, 0x7eba33 };

        public static void Build(Transform parent, Paint palette)
        {
            // Small cells keep the meadow outside the camera frustum off the GPU.
            var rng = new Scatter(1720);
            for (int x = -3; x < 3; x++)
                for (int z = -3; z < 3; z++)
                {
                    var grass = new Batch();
                    var solid = new Batch();
                    for (int i = 0; i < 690; i++)
                    {
                        var p = new Point((x + rng.Roll) * 10.5f, (z + rng.Roll) * 10.5f);
                        if (p.LengthSquared > 30.7f * 30.7f || Forest.StreamDistance(p) < 2.6f)
                            continue;
                        Vector3 baseAt = At(p, -.024f);
                        float path = Forest.TrailDistance(p);
                        if (path < 2.01f)
                        {
                            if (rng.Roll < (path < 1.4f ? .057f : .187f) && !Forest.OnBridge(p))
                                Gravel(solid, rng, baseAt, path < 1.4f ? .066f : .126f);
                            continue;
                        }
                        // Irregular bands along the trail, larger broken clumps further back.
                        var patch = Grass(p);
                        float scale = rng.Range(.148f, .405f) * (path < 2.42f ? .68f : 1);
                        var color = Color.Lerp(C(Greens[rng.Index(Greens.Length)]), patch, .29f);
                        if (i % 13 == 0 && path > 2.48f)
                        {
                            Leaves.Spray(grass, rng, baseAt, scale * 1.61f, color, 8, 1.12f);
                            if (rng.Roll < .07f)
                                Leaves.Mushroom(solid, baseAt, scale * 1.47f, C(0xf64b27));
                        }
                        else
                            Tuft(grass, rng, baseAt, scale, color);
                        if (i % 27 == 0)
                        {
                            var petals = C(Petals[rng.Index(Petals.Length)]);
                            for (int j = 0; j < 4; j++)
                            {
                                var head = baseAt + rng.Circle(rng.Range(.07f, .46f)) + Vector3.up * rng.Range(.16f, .33f);
                                grass.Puff(head, new Vector3(.054f, .046f, .05f), petals, 5, 3);
                            }
                        }
                    }

                    if (grass.Count > 0)
                        grass.Draw(palette, parent, "Grass", palette.tuft, false);
                    if (solid.Count > 0)
                        solid.Draw(palette, parent, "Trail details", palette.solid, false);
                }

            // Hero flowers: clusters with a clear silhouette where the camera looks down the path.
            var plants = new Batch();
            var blossoms = new Batch();
            foreach (var path in new[] { Forest.TrailPoints, Forest.ShorePoints })
                for (int j = 1; j < path.Count; j++)
                {
                    var delta = path[j] - path[j - 1];
                    for (float t = .03f; t < 1; t += 1.53f / delta.Length)
                        for (int s = -1; s <= 1; s += 2)
                        {
                            var p = path[j - 1] + delta * t + delta.Unit.Right * (s * rng.Range(2.27f, 2.91f));
                            if (p.Length > 29.8f || Forest.TrailDistance(p) < 1.8f || Forest.StreamDistance(p) < 3.61f)
                                continue;
                            var at = At(p);
                            if (rng.Roll < .41f)
                                Leaves.Spray(plants, rng, at, rng.Range(.38f, .77f), C(Greens[rng.Index(Greens.Length)]), 10, 1.29f);
                            bool near = p.z < -10 && Mathf.Abs(p.x) < 5;
                            if (!near && rng.Roll < .78f)
                                continue;
                            Bed(blossoms, plants, rng, at, near ? .155f : .115f);
                        }
                }
            foreach (var p in new[] {
                new Point(-2.44f,-20.6f), new Point(2.56f,-20.7f), new Point(-2.25f,-15.6f),
                new Point(2.73f,-17.2f), new Point(2.45f,-12.2f), new Point(-2.75f,-12.4f),
                new Point(-3.27f,-16.7f), new Point(-2.45f,-2.2f), new Point(2.57f,-3.4f) })
            {
                var at = At(p);
                Bed(blossoms, plants, rng, at, .199f);
                Leaves.Spray(plants, rng, at + Vector3.right * (.39f * Mathf.Sign(at.x)), .72f, C(0x448b43), 12);
                Leaves.Mushroom(blossoms, at + Vector3.forward * .33f, .41f, C(0xf5412f));
                Leaves.Mushroom(blossoms, at + Vector3.forward * .64f, .27f, C(0xff9634));
            }
            plants.Draw(palette, parent, "Ferns", palette.tuft, false);
            blossoms.Draw(palette, parent, "Wayside daisies", palette.solid);
        }

        static void Bed(Batch flowers, Batch grass, Scatter rng, Vector3 center, float size)
        {
            Color petal = C(Petals[rng.Index(Petals.Length)]);
            for (int i = 0; i < 3; i++)
            {
                var p = center + rng.Circle(rng.Range(.05f, .41f));
                var normal = new Vector3(rng.Range(-.58f, .58f), .85f, rng.Range(-.97f, .09f)).normalized;
                Leaves.Spray(grass, rng, p, size * 1.52f, C(0x67b338), 5);
                Leaves.Daisy(flowers, p, size * rng.Range(.69f, 1.15f), i == 0 ? C(0xfff8de) : petal, normal);
            }
        }

        static void Gravel(Batch b, Scatter rng, Vector3 at, float size)
        {
            var color = Color.Lerp(C(0xad693d), C(0xffdfa3), rng.Roll);
            b.Puff(at + Vector3.up * .018f, new Vector3(1, .51f, .77f) * size * rng.Range(.55f, 1.33f), color, 6, 3, .19f);
        }

        static void Tuft(Batch b, Scatter rng, Vector3 at, float size, Color tint)
        {
            int count = 3 + rng.Index(4);
            for (int i = 0; i < count; i++)
            {
                Vector3 d = rng.Circle(1);
                var v = at + d * size * .24f;
                var w = new Vector3(d.z, 0, -d.x) * (size * rng.Range(.085f, .209f));
                var n = (Vector3.up + d * .61f).normalized;
                Color baseColor = Tip(Dye(tint, .73f), 0);
                var top = v + (d * rng.Range(.19f, .7f) + Vector3.up * rng.Range(.45f, 1.31f)) * size;
                b.Tri(b.Vertex(v - w, n, baseColor), b.Vertex(v + w, n, baseColor),
                    b.Vertex(top, n, Tip(Dye(tint, 1.17f), size * 2.65f)));
            }
        }
    }
}
