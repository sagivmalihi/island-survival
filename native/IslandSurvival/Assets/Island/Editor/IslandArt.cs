using System.IO;
using Island.Simulation;
using Island.World;
using UnityEditor;
using UnityEngine;
using static UnityEngine.Mathf;

namespace Island.Editor
{
    // These are build inputs. Never generate the wave spectrum, the shore field
    // or the leaves on a player's phone/tablet at startup.
    public static class IslandArt
    {
        const string ResourcesPath = "Assets/Island/Resources/";
        const string Coast = ResourcesPath + "Coast/";

        [MenuItem("Island/Bake leaves and water")]
        public static void Bake()
        {
            Save("Turf", 512, Meadow.BakeTurf(), true);
            Save("Waves", 256, Spectrum(256), true);
            var noise = Clouds(512);
            Save("CloudNoise", 512, noise, true);
            Save("Cumulus", Cumulus.Width, Cumulus.Bake(noise, IslandView.SunAngle * Vector3.back),
                true, height: Cumulus.Height);
            Save("Shallows", 2048, Soundings(2048), false);
            var atlas = BranchAtlas.Bake();
            Save("BranchAtlas", atlas.width, atlas.GetPixels32(), false, true);
            Object.DestroyImmediate(atlas);
            AssetDatabase.SaveAssets();
            Debug.Log("Island leaf and water inputs baked");
        }

        // Bake these from the review player so they contain the actual Metal
        // shaders, including trees, shoreline geometry and waterfall spray.
        [MenuItem("Island/Import water panoramas")]
        public static void ImportPanoramas()
        {
            string folder = Path.GetFullPath(Path.Combine(Application.dataPath, "../../Reports/Panoramas"));
            for (int i = 0; i < Lagoon.ReflectionCount; i++)
            {
                string name = "Reach" + i + ".png";
                string path = Coast + name;
                File.Copy(Path.Combine(folder, name), path, true);
                AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceSynchronousImport);
                var settings = (TextureImporter)AssetImporter.GetAtPath(path);
                settings.textureShape = TextureImporterShape.TextureCube;
                settings.generateCubemap = TextureImporterGenerateCubemap.FullCubemap;
                settings.npotScale = TextureImporterNPOTScale.None;
                settings.mipmapEnabled = settings.sRGBTexture = true;
                settings.filterMode = FilterMode.Trilinear;
                settings.wrapMode = TextureWrapMode.Clamp;
                settings.isReadable = false;
                settings.maxTextureSize = 2048;
                settings.textureCompression = TextureImporterCompression.CompressedHQ;
                settings.SaveAndReimport();
                var cube = AssetDatabase.LoadAssetAtPath<Cubemap>(path);
                if (!cube || cube.width != 256)
                    throw new System.InvalidOperationException("Expected a six-face 256px cube at " + path);
            }
            Debug.Log("Island reflection maps imported");
        }

        public static void BakeReview()
        {
            Bake();
            IslandBuild.Review();
        }

        public static void BuildWithPanoramas()
        {
            ImportPanoramas();
            IslandIcon.Render();
            IslandBuild.Mac();
            IslandBuild.Review();
        }

        static void Save(string name, int size, Color32[] pixels, bool repeat, bool atlas = false, int height = 0)
        {
            var t = new Texture2D(size, height == 0 ? size : height, TextureFormat.RGBA32, false, true);
            t.SetPixels32(pixels);
            t.Apply();
            string path = (atlas ? ResourcesPath : Coast) + name + ".png";
            File.WriteAllBytes(path, t.EncodeToPNG());
            Object.DestroyImmediate(t);
            AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceSynchronousImport);
            var settings = (TextureImporter)AssetImporter.GetAtPath(path);
            settings.sRGBTexture = false;
            settings.mipmapEnabled = repeat || atlas;
            settings.wrapMode = repeat ? TextureWrapMode.Repeat : TextureWrapMode.Clamp;
            settings.filterMode = repeat || atlas ? FilterMode.Trilinear : FilterMode.Bilinear;
            settings.anisoLevel = name == "Waves" || name == "Turf" ? 4 : atlas ? 2 : 1;
            settings.isReadable = false;
            settings.alphaIsTransparency = false;
            settings.maxTextureSize = Max(2048, size);
            settings.textureCompression = name == "Cumulus"
                ? TextureImporterCompression.CompressedHQ
                : TextureImporterCompression.Uncompressed;
            settings.SaveAndReimport();
        }

        // The two channels of signed wave slopes come from the same periodic
        // height function. A warped cell edge in B supplies veins of caustic light.
        static Color32[] Spectrum(int size)
        {
            var rng = new System.Random(84);
            float Roll() => (float)rng.NextDouble();
            var values = new Color32[size * size];
            var spectrum = new Vector4[63];
            for (int i = 0; i < spectrum.Length; i++)
            {
                float a = Roll() * PI * 2;
                float frequency = 2 + Pow(Roll(), 1.35f) * 26;
                spectrum[i] = new Vector4(Round(frequency * Cos(a)), Round(frequency * Sin(a)),
                    2 * PI * Roll(), (.65f + .35f * Roll()) / Sqrt(frequency));
            }
            var cells = new Vector2[12 * 12];
            for (int i = 0; i < cells.Length; i++)
                cells[i] = new Vector2(Roll() * .86f + .07f, Roll() * .86f + .07f);
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                {
                    float u = x / (float)size, v = y / (float)size;
                    float sx = 0, sy = 0, h = 0;
                    foreach (var w in spectrum)
                    {
                        float a = (u * w.x + v * w.y) * PI * 2 + w.z;
                        float q = Cos(a) * w.w / Sqrt(w.x * w.x + w.y * w.y);
                        sx += q * w.x;
                        sy += q * w.y;
                        h += w.w * Sin(a);
                    }
                    float px = 12 * u + .19f * sx, py = 12 * v + .19f * sy;
                    float first = 3, second = 3;
                    for (int b = FloorToInt(py) - 1; b <= FloorToInt(py) + 1; b++)
                        for (int a = FloorToInt(px) - 1; a <= FloorToInt(px) + 1; a++)
                        {
                            var site = cells[(b + 24) % 12 * 12 + (a + 24) % 12];
                            float dx = site.x + a - px, dy = site.y + b - py;
                            float dist = dx * dx + dy * dy;
                            if (dist < first) { second = first; first = dist; }
                            else if (dist < second) second = dist;
                        }
                    values[y * size + x] = new Color(.5f + .14f * sx, .5f + .14f * sy,
                        Exp(-10 * (Sqrt(second) - Sqrt(first))), .5f + .136f * h);
                }
            return values;
        }

        // A periodic cloud field with the same derivatives across tile boundaries.
        static Color32[] Clouds(int size)
        {
            var spectrum = new float[size * size];
            var rng = new System.Random(748);
            for (int octave = 0; octave < 6; octave++)
            {
                int n = 8 << octave;
                var lattice = new float[n * n];
                for (int k = 0; k < lattice.Length; k++)
                    lattice[k] = (float)rng.NextDouble() - .5f;
                float At(int x, int y) => lattice[x % n + y % n * n];
                for (int y = 0; y < size; y++)
                    for (int x = 0; x < size; x++)
                    {
                        float u = (float)(x * n) / size, v = (float)(y * n) / size;
                        int a = FloorToInt(u), b = FloorToInt(v);
                        u = SmoothStep(0, 1, u - a);
                        v = SmoothStep(0, 1, v - b);
                        float h = Lerp(Lerp(At(a, b), At(a + 1, b), u),
                            Lerp(At(a, b + 1), At(a + 1, b + 1), u), v);
                        spectrum[y * size + x] += h * .61f * Pow(.55f, octave);
                    }
            }
            var values = new Color32[size * size];
            for (int i = 0; i < values.Length; i++)
                values[i] = new Color(.5f + spectrum[i], 0, 0, 1);
            return values;
        }

        static Color32[] Soundings(int size)
        {
            // RG encodes signed depth below mean water level. Filtering the two
            // bytes linearly and then decoding preserves tiny changes at the edge.
            const float span = Lagoon.ChartSpan;
            var values = new Color32[size * size];
            for (int z = 0; z < size; z++)
                for (int x = 0; x < size; x++)
                {
                    var p = new Point(((x + .5f) / size - .5f) * span, ((z + .5f) / size - .5f) * span);
                    float r = p.Length;
                    float d = Surface.SeaLevel - Surface.Ground(p);
                    if (r > Forest.Radius + 1.8f)
                    {
                        float shift = (PerlinNoise(p.x * .19f + 54, p.z * .19f + 19) - .5f) * .5f;
                        d += Max(0, r - Forest.Radius - 1.8f) * (.25f + shift * .42f);
                    }
                    int packed = RoundToInt(Clamp01((d + .25f) * .25f) * 65535);
                    values[z * size + x] = new Color32((byte)(packed >> 8), (byte)packed, 0, 0);
                }
            // B records contact with piers, skerries and rocks. A marks the
            // turbulent wakes of individual falls, including the side cascades.
            void Stamp(Vector3 center, float radius, bool fall)
            {
                float cx = (center.x / span + .5f) * size - .5f;
                float cy = (center.z / span + .5f) * size - .5f;
                float reach = (radius + (fall ? 1.64f : .64f)) * size / span;
                for (int y = Max(0, FloorToInt(cy - reach)); y <= Min(size - 1, CeilToInt(cy + reach)); y++)
                    for (int x = Max(0, FloorToInt(cx - reach)); x <= Min(size - 1, CeilToInt(cx + reach)); x++)
                    {
                        float dx = x - cx, dy = y - cy;
                        float distance = Sqrt(dx * dx + dy * dy) * span / size;
                        float start = fall ? .41f * radius : .66f * radius;
                        float f = 1 - InverseLerp(start, reach * span / size, distance);
                        int i = y * size + x;
                        byte strength = (byte)RoundToInt(255 * f);
                        if (fall)
                            values[i].a = (byte)Max(values[i].a, strength);
                        else
                            values[i].b = (byte)Max(values[i].b, strength);
                    }
            }
            Shoreline.Chart(Stamp);
            Horizon.Chart(Stamp);
            return values;
        }
    }
}
