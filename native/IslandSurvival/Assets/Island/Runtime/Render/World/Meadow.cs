using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;
using static UnityEngine.Mathf;

namespace Island.World
{
    public static class Meadow
    {
        // The reflection camera can omit subpixel blades, gravel and litter.
        // Keep the silhouettes of larger plants and stones in the mirror.
        public const int DetailLayer = 6;

#if UNITY_EDITOR
        // A tiled underlayer of small bent blades, seen from above. RG stores
        // the signed slope of each folded leaf, B its value in the thatch and
        // A its colour variation. Keep the full bake off the player's device.
        public static Color32[] BakeTurf()
        {
            const int size = 512, mask = size - 1;
            var pixels = new Color[size * size];
            var rng = new Scatter(7411);
            for (int i = 0; i < pixels.Length; i++)
                pixels[i] = new Color(.5f, .5f, rng.Range(.16f, .37f), rng.Range(.28f, .61f));
            for (int tuft = 0; tuft < 1940; tuft++)
            {
                float cx = rng.Roll * size, cy = rng.Roll * size;
                float phase = rng.Roll * Batch.Tau;
                float hue = rng.Range(.13f, .76f);
                float value = rng.Range(.56f, .96f);
                for (int k = 0; k < 6; k++)
                {
                    float a = phase + 2.4f * k + rng.Range(-.42f, .42f);
                    float u = Cos(a), v = Sin(a);
                    float span = rng.Range(12, 33);
                    float half = rng.Range(1.18f, 3.64f);
                    float curl = rng.Range(-.24f, .24f) * span;
                    float border = half + Abs(curl) + 2;
                    int left = FloorToInt(cx + Min(0, u * span) - border);
                    int right = CeilToInt(cx + Max(0, u * span) + border);
                    int bottom = FloorToInt(cy + Min(0, v * span) - border);
                    int top = CeilToInt(cy + Max(0, v * span) + border);
                    for (int y = bottom; y <= top; y++)
                        for (int x = left; x <= right; x++)
                        {
                            float t = ((x - cx) * u + (y - cy) * v) / span;
                            if (t < 0 || t >= 1)
                                continue;
                            float s = (y - cy) * u - (x - cx) * v - curl * 4 * t * (1 - t);
                            float width = half * (1 - t) * (.53f + 2.41f * t);
                            float d = Abs(s) - width;
                            if (d > 1.6f)
                                continue;
                            int index = (y & mask) * size + (x & mask);
                            var under = pixels[index];
                            under.b *= 1 - .13f * Clamp01(1.6f - d);
                            float slope = Clamp(s * .84f, -1, 1) * .66f;
                            float ridge = Clamp01(1 - Abs(s));
                            float tone = value * (.41f + .69f * t + .17f * ridge);
                            var blade = new Color(.5f - .5f * v * slope, .5f + .5f * u * slope,
                                tone, hue + .21f * t);
                            pixels[index] = Color.Lerp(under, blade, .5f - d);
                        }
                }
            }
            return System.Array.ConvertAll(pixels, c => (Color32)c);
        }
#endif

        internal enum Plant { Fern, Rosette, Blossom, Heliconia, Mushrooms }

        internal readonly struct Patch
        {
            public readonly Point at;
            public readonly float size;
            public readonly Plant plant;

            public Patch(Point location, float scale, Plant family)
            {
                at = location;
                size = scale;
                plant = family;
            }
        }

        // Larger plants leave small pools of shade in the ground mesh. Surface
        // and Meadow walk the same layout, independent of how many leaves we draw.
        internal static IEnumerable<Patch> Patches()
        {
            // Open a corridor down the path, framing the home camera and bridge.
            yield return new Patch(new Point(-2.17f, -20.43f), .68f, Plant.Mushrooms);
            yield return new Patch(new Point(-2.31f, -19.79f), .97f, Plant.Blossom);
            yield return new Patch(new Point(2.29f, -20.24f), 1.03f, Plant.Blossom);
            yield return new Patch(new Point(2.93f, -19.77f), 1.02f, Plant.Heliconia);
            yield return new Patch(new Point(2.21f, -18.07f), .77f, Plant.Mushrooms);
            yield return new Patch(new Point(-2.46f, -16.75f), .99f, Plant.Heliconia);
            yield return new Patch(new Point(-2.24f, -15.41f), .82f, Plant.Blossom);
            yield return new Patch(new Point(2.59f, -16.28f), .88f, Plant.Blossom);
            yield return new Patch(new Point(-2.6f, -12.61f), .87f, Plant.Fern);
            yield return new Patch(new Point(-2.43f, -12.07f), .78f, Plant.Blossom);
            yield return new Patch(new Point(2.43f, -12.21f), .86f, Plant.Heliconia);
            yield return new Patch(new Point(-2.37f, -3.94f), .82f, Plant.Blossom);
            yield return new Patch(new Point(2.62f, -3.66f), .88f, Plant.Fern);
            yield return new Patch(new Point(2.24f, -3.12f), .58f, Plant.Mushrooms);

            var rng = new Scatter(7325);
            foreach (var path in new[] { Forest.TrailPoints, Forest.ShorePoints })
                for (int j = 1; j < path.Count; j++)
                {
                    var edge = path[j] - path[j - 1];
                    float span = edge.Length;
                    for (int side = -1; side <= 1; side += 2)
                        for (float along = rng.Range(.2f, 1.41f); along < span; along += rng.Range(1.11f, 2.19f))
                        {
                            var p = path[j - 1] + edge * (along / span) + edge.Unit.Right * (side * rng.Range(2.12f, 3.29f));
                            if (!ClearPatch(p) || (p.z < -3 && p.z > -21 && Abs(p.x) < 3.1f))
                                continue;
                            float pick = rng.Roll;
                            var family = pick < .33f ? Plant.Fern : pick < .57f ? Plant.Rosette :
                                pick < .82f ? Plant.Blossom : pick < .93f ? Plant.Heliconia : Plant.Mushrooms;
                            yield return new Patch(p, rng.Range(.49f, .92f), family);
                        }
                }

            // The inland ground cover grows in little communities instead of
            // lining up at uniform intervals all the way across the island.
            for (int i = 0; i < 540; i++)
            {
                float edge = i < 108 ? 29 : Forest.Radius - 2;
                var center = new Point(rng.Range(-edge, edge), rng.Range(-edge, edge));
                if (i >= 108 && center.LengthSquared < 30 * 30) continue;
                if (!ClearPatch(center) || Forest.TrailDistance(center) < 3.5f)
                    continue;
                float start = rng.Roll * Batch.Tau;
                for (int j = 0; j < 4; j++)
                {
                    float angle = start + j * 2.4f;
                    var p = center + new Point(Sin(angle), Cos(angle)) * (.43f * j);
                    if (!ClearPatch(p))
                        continue;
                    Plant family = j == 0 ? Plant.Heliconia : rng.Roll < .66f ? Plant.Rosette : Plant.Fern;
                    if (i >= 108 && j == 0 && i % 3 != 0)
                        family = i % 2 == 0 ? Plant.Blossom : Plant.Mushrooms;
                    yield return new Patch(p, rng.Range(.66f, 1.08f) * (1 - j * .11f), family);
                }
            }
        }

        static bool ClearPatch(Point p) => p.LengthSquared < (Forest.Radius - .8f) * (Forest.Radius - .8f) &&
            !Forest.OnBridge(p) && Ground(p) > SeaLevel + .17f &&
            Forest.StreamDistance(p) > 3.35f && Forest.TrailDistance(p) > 1.94f;

        public static void Boulders(Transform parent, Paint paint, GameState state)
        {
            var rng = new Scatter(5972);
            var rock = new Batch();
            var litter = new Batch();
            foreach (var o in state.obstacles)
            {
                if (o.kind == ObstacleKind.Rail)
                    continue;
                if (o.kind == ObstacleKind.Stone)
                    Fieldstone.Outcrop(rock, rng, o.at, o.radius);

                bool pink = o.kind == ObstacleKind.Blossom;
                int count = pink ? 110 : o.kind == ObstacleKind.Tree ? 18 : 7;
                for (int j = 0; j < count; j++)
                {
                    var point = o.at + Project(rng.Circle(o.radius + rng.Range(-.07f, pink ? 3.47f : 1.51f)));
                    if (Forest.OnBridge(point) || Ground(point) < SeaLevel + .13f)
                        continue;
                    Leaves.Fallen(litter, rng, point, pink);
                }
            }
            if (rock.Count > 0)
                rock.Draw(paint, parent, "Mossy boulders", paint.Material("Fieldstone"));
            if (litter.Count > 0)
                litter.Draw(paint, parent, "Leaf litter", paint.Material("Understory"), false).gameObject.layer = DetailLayer;
        }

        public static void Build(Transform parent, Paint palette)
        {
            var fine = palette.Material("Understory");
            fine.SetFloat("_Fine", 1);
            var flowers = palette.Material("Understory");
            var rng = new Scatter(1720);
            var wildflowers = new Scatter(7308);
            var shade = new RootShade();

            // Split into cells so the many tiny blades behind the camera cost
            // nothing to draw. Only the larger plants cast shadows.
            var beds = new Batch[8, 8];
            Batch Garden(Point p)
            {
                int x = Clamp(FloorToInt(p.x / 17) + 4, 0, 7);
                int z = Clamp(FloorToInt(p.z / 17) + 4, 0, 7);
                return beds[x, z] ??= new Batch();
            }

            foreach (var patch in Patches())
            {
                var garden = Garden(patch.at);
                var pos = At(patch.at, -.022f);
                var color = Grass(patch.at);
                float size = patch.size;
                shade.Stamp(patch.at, .38f * size, .48f);
                switch (patch.plant)
                {
                    case Plant.Fern:
                        Leaves.Fern(garden, rng, pos, size, color);
                        break;
                    case Plant.Rosette:
                        Leaves.Rosette(garden, rng, pos, size, color);
                        break;
                    case Plant.Blossom:
                        Leaves.Flowers(garden, rng, pos, size, color);
                        break;
                    case Plant.Heliconia:
                        Leaves.Heliconia(garden, rng, pos, size, color);
                        break;
                    case Plant.Mushrooms:
                        Leaves.Rosette(garden, rng, pos, size * .52f, color);
                        for (int j = 0; j < 3; j++)
                        {
                            var foot = patch.at + Project(rng.Circle(.27f * size));
                            shade.Stamp(foot, size * .29f, .64f);
                            Leaves.Mushroom(garden, At(foot, -.016f), size * (.59f - .125f * j),
                                j == 2 ? C(0xf78521) : C(0xe54826));
                        }
                        break;
                }
            }
            foreach (var bed in beds)
                if (bed != null)
                    bed.Draw(palette, parent, "Wildflowers and ferns", flowers);

            const int tiles = 7;
            for (int x = -tiles; x < tiles; x++)
                for (int z = -tiles; z < tiles; z++)
                {
                    var grass = new Batch();
                    var details = new Batch();
                    // Jitter one root per small square, then vary height and
                    // density together on a wider scale to form grass tussocks.
                    const int grid = 31;
                    for (int row = 0; row < grid; row++)
                        for (int col = 0; col < grid; col++)
                        {
                            var p = new Point((x + (col + rng.Roll) / grid) * 10.5f, (z + (row + rng.Roll) / grid) * 10.5f);
                            if (p.LengthSquared > (Forest.Radius - .29f) * (Forest.Radius - .29f) || Forest.OnBridge(p))
                                continue;
                            float altitude = Ground(p);
                            if (altitude < SeaLevel + .16f)
                                continue;
                            float path = Forest.TrailDistance(p);
                            float patch = PerlinNoise(p.x * .58f + 13, p.z * .62f + 37);
                            if (path < 1.57f + .57f * patch)
                            {
                                float verge = InverseLerp(.45f, 1.85f, path);
                                if (rng.Roll < .028f + verge * .13f)
                                {
                                    float width = Lerp(.06f, .126f, verge);
                                    Gravel(details, rng, p, width);
                                    shade.Stamp(p, width * 1.57f, .55f);
                                }
                                else if (rng.Roll < .009f + verge * .09f)
                                {
                                    Leaves.Fallen(details, rng, p, false);
                                    shade.Stamp(p, .106f, .33f);
                                }
                                continue;
                            }

                            // The dry edge of the sand has only a few short,
                            // sun-bleached blades above the water plants.
                            float shore = Min(Forest.Radius + .1f - p.Length, Forest.StreamDistance(p) - 2.59f);
                            float dry = InverseLerp(.46f, 1.47f, shore + (patch - .5f) * .85f);
                            if (shore < 1.7f)
                                dry *= InverseLerp(SeaLevel + .16f, SeaLevel + .3f, altitude);
                            if (dry < 1 && rng.Roll > dry)
                                continue;
                            float fringe = Min(dry, InverseLerp(1.61f, 2.45f, path));
                            float size = (.11f + .208f * patch) * rng.Range(.69f, 1.18f) * Lerp(.51f, 1, fringe);
                            var tint = Color.Lerp(Grass(p), C(0x85ac3d), rng.Range(.02f, .49f));
                            tint = Color.Lerp(C(0xb0ad56), tint, dry);
                            var root = new Vector3(p.x, altitude - .024f, p.z);
                            Tuft(grass, rng, root, size, tint);
                            shade.Stamp(p, size * 1.12f + .058f, .47f);
                            if (wildflowers.Roll < .013f && Forest.StreamDistance(p) > 3.8f)
                                Leaves.Wildflowers(grass, wildflowers, p, size);
                        }

                    if (grass.Count > 0)
                    {
                        var tile = grass.Draw(palette, parent, "Grass", fine, false);
                        tile.gameObject.layer = DetailLayer;
                        CullGrass(tile);
                    }
                    if (details.Count != 0)
                        details.Draw(palette, parent, "Trail details", flowers, false).gameObject.layer = DetailLayer;
                }
            shade.Bind(palette);
        }

        // Fine contact marks around blades, stones and mushroom stems. One
        // byte per texel and one terrain sample replace thousands of decals.
        sealed class RootShade
        {
            const int Width = 2048;
            const float Half = Forest.Radius + 1, Scale = Width / (Half * 2);
            readonly byte[] pixels = new byte[Width * Width];

            public void Stamp(Point at, float radius, float amount)
            {
                float cx = (at.x + Half) * Scale - .5f, cy = (at.z + Half) * Scale - .5f;
                float r = radius * Scale;
                int left = Max(0, FloorToInt(cx - r)), right = Min(Width - 1, CeilToInt(cx + r));
                int bottom = Max(0, FloorToInt(cy - r)), top = Min(Width - 1, CeilToInt(cy + r));
                for (int y = bottom; y <= top; y++)
                    for (int x = left; x <= right; x++)
                    {
                        float u = x - cx, v = y - cy;
                        float fade = 1 - (u * u + v * v) / (r * r);
                        if (fade <= 0)
                            continue;
                        int index = x + y * Width;
                        byte value = (byte)(255 * amount * fade * fade);
                        if (value > pixels[index])
                            pixels[index] = value;
                    }
            }

            public void Bind(Paint palette)
            {
                var contact = palette.Track(new Texture2D(Width, Width, TextureFormat.R8, true, true)
                {
                    name = "Under roots",
                    wrapMode = TextureWrapMode.Clamp,
                    filterMode = FilterMode.Trilinear
                });
                contact.SetPixelData(pixels, 0);
                contact.Apply(true, true);
                palette.land.SetTexture("_RootShade", contact);
            }
        }

        // At the widest gameplay FOV (54 degrees), a 10.5 m patch crosses
        // this limit about 40 m from the eye. Even the nearest blades have
        // already sunk into the ground beyond 29 m in the vertex shader.
        static void CullGrass(Transform tile)
        {
            var renderer = tile.GetComponent<MeshRenderer>();
            var group = tile.gameObject.AddComponent<LODGroup>();
            float threshold = .26f * Clamp(QualitySettings.lodBias, .5f, 2);
            group.SetLODs(new[] { new LOD(threshold, new Renderer[] { renderer }) });
            group.localReferencePoint = renderer.localBounds.center;
            group.size = 10.5f;
        }

        static void Gravel(Batch b, Scatter rng, Point p, float size)
        {
            var tint = Color.Lerp(C(0x896849), C(0xdcb581), rng.Roll);
            var spin = Quaternion.FromToRotation(Vector3.up, Normal(p)) * Quaternion.Euler(0, rng.Roll * 360, 0);
            var shape = new Vector3(size, size * .36f, size * rng.Range(.48f, .85f));
            b.Puff(At(p), shape * rng.Range(.6f, 1.29f), Tip(tint, 0), 6, 3, .25f, -.11f, spin);
        }

        static void Tuft(Batch b, Scatter rng, Vector3 at, float size, Color tint)
        {
            float start = rng.Roll * Batch.Tau;
            // A few large bending blades define the silhouette. Five simpler
            // blades fill the gaps at the base with one triangle apiece.
            int count = 7 + rng.Index(3);
            for (int i = 0; i < count; i++)
            {
                float a = start + 2.4f * i + rng.Range(-.31f, .31f);
                Vector3 dir = new Vector3(Cos(a), 0, Sin(a));
                Vector3 across = new Vector3(dir.z, 0, -dir.x);
                var v = at + dir * size * rng.Range(.02f, .52f);
                bool tall = i < 3;
                float spread = rng.Range(.22f, .94f);
                float rise = tall ? rng.Range(.69f, 1.15f) : rng.Range(.44f, .85f);
                var reach = size * (dir * spread + Vector3.up * rise);
                var width = across * (size * rng.Range(.053f, .115f));
                var n = (Vector3.up - dir * .69f).normalized;
                float bend = size * (tall ? 1.9f : 1.38f);
                var blade = Dye(tint, rng.Range(.84f, 1.13f));
                int k = b.Vertex(v - width, n, Tip(Dye(blade, .42f), 0));
                b.Vertex(v + width, n, Tip(Dye(blade, .59f), 0));
                if (!tall)
                {
                    b.Vertex(v + reach, Vector3.up, Tip(Dye(blade, 1.18f), bend));
                    b.Tri(k + 1, k, k + 2);
                    continue;
                }
                var elbow = v + .51f * reach + (Vector3.up - dir) * (.115f * spread * size);
                b.Vertex(elbow - .57f * width, n, Tip(Dye(blade, .96f), bend * .45f));
                b.Vertex(elbow + .57f * width, n, Tip(Dye(blade, 1.08f), bend * .45f));
                b.Vertex(v + reach, Vector3.up, Tip(Color.Lerp(blade, C(0xf8e460), .24f), bend));
                b.Quad(k + 1, k, k + 2, k + 3);
                b.Tri(k + 3, k + 2, k + 4);
            }
        }
    }
}
