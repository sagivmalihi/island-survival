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
        public readonly Material land, foliage, solid, wood, water, sky, gold, cloud, pet, magic, tuft, unlit;
        public readonly Material shadow;
        readonly Material previousSky;

        public Paint()
        {
            previousSky = RenderSettings.skybox;
            sky = Material("Summer");
            water = Material("Lagoon");
            land = Surface("Wild grass and sand", ground: 1);
            solid = Surface("Bark and stone", cut: 1);
            wood = Surface("Footbridge", cut: .58f);
            foliage = Surface("Canopy", wind: 0.09f, cut: 1);
            tuft = Surface("Meadow", wind: 0.047f, cut: .6f);
            cloud = Surface("Clouds", glow: 0.21f);
            gold = Surface("Medallions", gloss: 0.86f, glow: 0.21f);
            magic = Surface("Sea glass", gloss: 0.78f, glow: 0.78f);
            unlit = Surface("Light", glow: 0.47f);
            pet = Surface("Felt", gloss: 0.057f);
            pet.SetFloat("_LinearColors", 1);
            shadow = Material("SoftSpot");
            RenderSettings.skybox = sky;
        }

        Material Material(string name)
        {
            var shader = Resources.Load<Shader>("Shaders/" + name);
            if (shader == null || !shader.isSupported)
                throw new InvalidOperationException("Missing island shader " + name);
            return Track(new Material(shader) { name = name });
        }

        Material Surface(string name, float wind = 0, float ground = 0, float cut = 0,
            float gloss = 0, float glow = 0)
        {
            var m = Material("Storybook");
            m.name = name;
            m.SetFloat("_Wind", wind);
            m.SetFloat("_Ground", ground);
            m.SetFloat("_Cutaway", cut);
            m.SetFloat("_Gloss", gloss);
            m.SetFloat("_Glow", glow);
            return m;
        }

        public T Track<T>(T asset) where T : Object { assets.Add(asset); return asset; }

        public void Dispose()
        {
            if (RenderSettings.skybox == sky)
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
