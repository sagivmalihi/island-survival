using static Island.Shared.Palette;
using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

namespace Island.Art
{
    // All generated meshes and materials live as long as a single island, including restarts.
    public sealed class Paint : IDisposable
    {
        readonly List<Object> assets = new List<Object>();
        public readonly Material land, cord, wood, water, sky, gold, cloud, pet, magic, unlit;
        public readonly Material shadow, silk, firefly;
        readonly Material previousSky;

        public Paint()
        {
            previousSky = RenderSettings.skybox;
            BindScans();
            sky = Material("Summer");
            water = Material("Lagoon");
            land = Material("Trail");
            cord = Surface("Hemp and bronze", cut: .58f, gloss: .19f);
            // Unlike rope on the bridge, costume pieces must stay opaque
            // when the camera follows close behind the player.
            silk = Surface("Costume fabric", gloss: .29f, glow: .21f);
            wood = Material("Stone");
            wood.EnableKeyword("_TIMBER");
            cloud = Surface("Clouds", glow: 0.21f);
            gold = Surface("Medallions", gloss: 0.86f, glow: 0.21f);
            magic = Surface("Sea glass", gloss: 0.78f, glow: 0.78f);
            unlit = Surface("Light", glow: 0.47f);
            pet = Material("Hero");
            shadow = Material("SoftSpot");
            firefly = Material("Firefly");
            RenderSettings.skybox = sky;
        }

        static void BindScans()
        {
            // Each scan is shared by multiple materials. The OpenGL normals
            // are stored as linear RGB, not Unity's platform normal packing.
            void Scan(string key, string name)
            {
                var path = "Coast/" + name;
                Shader.SetGlobalTexture(key, Load<Texture2D>(path + "_diff_1k"));
                Shader.SetGlobalTexture(key + "N", Load<Texture2D>(path + "_nor_gl_1k"));
            }
            Scan("_Bark", "bark_brown_02");
            Scan("_Cliff", "rocky_terrain_03");
            Scan("_Soil", "grass_path_2");
            Scan("_Plank", "rough_wood");
            Scan("_Sand", "coast_sand_01");
            Scan("_Pebble", "river_small_rocks");
            Shader.SetGlobalTexture("_Turf", Load<Texture2D>("Coast/Turf"));
            Shader.SetGlobalTexture("_Waves", Load<Texture2D>("Coast/Waves"));
            Shader.SetGlobalTexture("_Cumulus", Load<Texture2D>("Coast/Cumulus"));
            Shader.SetGlobalTexture("_CloudNoise", Load<Texture2D>("Coast/CloudNoise"));
            Shader.SetGlobalTexture("_Shallows", Load<Texture2D>("Coast/Shallows"));
        }

        internal static T Load<T>(string path) where T : Object
        {
            var asset = Resources.Load<T>(path);
            if (!asset)
                throw new InvalidOperationException("Missing island art at Resources/" + path);
            return asset;
        }

        public Material Material(string name)
        {
            var shader = Resources.Load<Shader>("Shaders/" + name);
            if (shader == null || !shader.isSupported)
                throw new InvalidOperationException("Missing island shader " + name);
            return Track(new Material(shader) { name = name });
        }

        Material Surface(string name, float cut = 0,
            float gloss = 0, float glow = 0)
        {
            var m = Material("Storybook");
            m.name = name;
            m.SetFloat("_Cutaway", cut);
            m.SetFloat("_Gloss", gloss);
            m.SetFloat("_Glow", glow);
            return m;
        }

        public T Track<T>(T asset) where T : Object { assets.Add(asset); return asset; }

        public void Dispose()
        {
            RenderSettings.skybox = previousSky;
            foreach (var obj in assets)
                if (obj)
                    Object.Destroy(obj);
            assets.Clear();
        }

        public static Color Tip(Color color, float wind) { color.a = wind; return color; }

        public static Transform Place(Transform parent, string name, Mesh mesh, Material mat, bool cast = true)
        {
            var t = Group(parent, name);
            t.gameObject.AddComponent<MeshFilter>().sharedMesh = mesh;
            var r = t.gameObject.AddComponent<MeshRenderer>();
            r.sharedMaterial = mat;
            r.shadowCastingMode = cast ? ShadowCastingMode.On : ShadowCastingMode.Off;
            r.lightProbeUsage = LightProbeUsage.Off;
            r.reflectionProbeUsage = ReflectionProbeUsage.Off;
            return t;
        }
    }

    // Render-only, seeded decoration. Never consumes the simulation's random stream.
    public sealed class Scatter
    {
        readonly System.Random random;
        public Scatter(int seed) { random = new System.Random(seed); }
        public float Roll => (float)random.NextDouble();
        public float Range(float a, float b) => Mathf.Lerp(a, b, Roll);
        public int Index(int n) => random.Next(n);
        public Vector3 Circle(float r)
        {
            float a = Roll * Batch.Tau;
            return new Vector3(Mathf.Cos(a) * r, 0, Mathf.Sin(a) * r);
        }
    }
}
