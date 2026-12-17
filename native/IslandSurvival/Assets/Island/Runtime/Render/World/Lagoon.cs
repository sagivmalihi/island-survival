using System;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using UnityEngine.Rendering.Universal;
using static UnityEngine.Mathf;

namespace Island.World
{
    // One shared surface for the stream and the sea. A calm, shallow stream can
    // keep very small ripples, while the open sea has an actual moving silhouette.
    public sealed class Lagoon : IDisposable
    {
        public const float ChartSpan = 256;
        public const int Layer = 4;
        const float Level = Surface.SeaLevel;
        const int MaxRings = 8;
        static readonly int Ripples = Shader.PropertyToID("_Ripples");
        static readonly int RingTime = Shader.PropertyToID("_RingTime");
        static readonly int MirrorImage = Shader.PropertyToID("_MirrorImage");
        static readonly int MirrorAmount = Shader.PropertyToID("_MirrorAmount");
        static readonly Vector3[] Perches = {
            new(-7, Level + .09f, -8.95f),
            new(7, Level + .09f, -7.05f),
            new(3.75f, Level + .09f, Forest.Radius + 2.6f)
        };
        public static int ReflectionCount => Perches.Length;
        public static Vector3 ReflectionPosition(int index) => Perches[index];

        readonly Vector4[] rings = new Vector4[MaxRings];
        readonly Camera primary;
        readonly Material water;
        readonly Transform parent;
        Camera mirror;
        RenderTexture target;
        int next;
        float time, lastSplash;
        bool available;
        public bool Live { get; private set; }
        public bool HasPanoramas { get; }

        public Lagoon(Transform root, Paint paint, Camera view)
        {
            primary = view;
            parent = root;
            water = paint.water;
            water.SetFloat("_ChartSpan", ChartSpan);
            HasPanoramas = true;
            for (int i = 0; i < Perches.Length; i++)
            {
                var map = Resources.Load<Cubemap>("Coast/Reach" + i);
                if (map)
                    water.SetTexture("_Reach" + i, map);
                else
                    HasPanoramas = false;
            }
            if (HasPanoramas)
                water.EnableKeyword("RIVER_PANORAMAS");
            UseLive(!Application.isMobilePlatform);
        }

        public static void Build(Transform parent, Paint paint)
        {
            // A denser band out to the sandbar, progressively larger cells
            // toward the horizon. Omit cells completely under dry land.
            const int cells = 40;
            const int tiles = 11;
            const int half = cells * tiles / 2;
            float Sample(int i)
            {
                float signed = i - half;
                float far = Max(0, Abs(signed) - 182);
                return signed * .41f + Sign(signed) * far * far * .099f;
            }
            var sea = Island.Shared.Palette.Group(parent, "Turquoise lagoon");
            for (int tx = 0; tx < tiles; tx++)
                for (int tz = 0; tz < tiles; tz++)
                {
                    var mesh = new Batch();
                    for (int row = 0; row <= cells; row++)
                        for (int col = 0; col <= cells; col++)
                        {
                            float x = Sample(tx * cells + col), z = Sample(tz * cells + row);
                            int k = mesh.Vertex(new Vector3(x, Level, z), Vector3.up, Color.white);
                            if (row == 0 || col == 0)
                                continue;
                            if (x * x + z * z < (Forest.Radius - 1.6f) * (Forest.Radius - 1.6f) && Abs(z - Forest.StreamZ(x)) > 4.75f)
                                continue;
                            mesh.Quad(k - cells - 2, k - 1, k, k - cells - 1);
                        }
                    if (!mesh.HasFaces) continue;
                    var patch = mesh.Bake(paint, "Water surface");
                    var bounds = patch.bounds;
                    bounds.Expand(new Vector3(.4f, .66f, .4f));
                    patch.bounds = bounds;
                    var tile = Paint.Place(sea, "Tide", patch, paint.water, false);
                    tile.gameObject.layer = Layer;
                }
        }

        public void Reset()
        {
            Array.Clear(rings, 0, rings.Length);
            next = 0;
            lastSplash = -5;
            water.SetVectorArray(Ripples, rings);
            water.SetFloat(RingTime, -1);
        }

        public void Contact(Vector3 position, float strength)
        {
            rings[next] = new Vector4(position.x, position.z, time, strength);
            next = (next + 1) % MaxRings;
            lastSplash = time;
            water.SetVectorArray(Ripples, rings);
        }

        public void Advance(float clock)
        {
            time = clock;
            water.SetFloat(RingTime, time - lastSplash > 1.47f ? -1 : time);
        }

        // A second camera and the opaque colour/depth copies are desktop-only.
        // The mobile path uses editor-baked, parallax-corrected panoramas and
        // the same refracted pebbles, surf and contact waves as the live path.
        public void UseLive(bool enabled)
        {
            if (enabled == Live)
                return;
            Live = enabled;
            if (!enabled)
                ReleaseMirror();
        }

        void CreateMirror()
        {
            var node = Island.Shared.Palette.Group(parent, "Water reflection");
            mirror = node.gameObject.AddComponent<Camera>();
            mirror.CopyFrom(primary);
            mirror.depth = primary.depth - 2;
            mirror.allowMSAA = false;
            mirror.allowHDR = false;
            mirror.cullingMask = primary.cullingMask & ~((1 << Layer) | (1 << Meadow.DetailLayer));
            mirror.enabled = false;
            var data = mirror.GetUniversalAdditionalCameraData();
            data.renderShadows = data.requiresDepthTexture = data.requiresColorTexture =
                data.renderPostProcessing = false;
            target = new RenderTexture(16, 16, 24, RenderTextureFormat.ARGB32)
            {
                name = "River mirror",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear
            };
        }

        void Enable(bool on)
        {
            if (available == on)
                return;
            available = on;
            mirror.enabled = on;
            var data = primary.GetUniversalAdditionalCameraData();
            data.requiresColorTexture = on;
            data.requiresDepthTexture = on;
            if (on)
                water.EnableKeyword("RIVER_LIVE");
            else
                water.DisableKeyword("RIVER_LIVE");
        }

        // A camera near the beach is often pointing inland. Project a sparse
        // grid over the lower part of its frustum onto the water plane. The
        // soft margin accounts for waves, uneven banks and the space between
        // rays. Far water always has the panoramas to fall back on.
        public static float ReflectionWeight(Vector3 eye, Quaternion rotation, float field, float aspect)
        {
            if (eye.y < Level + .08f) return 0;
            float scale = Tan(.5f*Deg2Rad*field);
            var forward = rotation * Vector3.forward;
            var across = rotation * Vector3.right * (scale * aspect);
            var up = rotation * Vector3.up * scale;
            float best = 0;
            for (int row = 0; row <= 6; row++)
            {
                var mid = forward + up * (row*.32f - .96f);
                for (int x = -4; x <= 4; x++)
                {
                    var d = mid + across * (x*.24f);
                    if (d.y > -.001f) continue;
                    float dist = (Level - eye.y) / d.y;
                    if (dist > 15) continue;
                    var p = Surface.Project(eye+d*dist);
                    float dry = Min(Forest.StreamDistance(p)-2.32f, Forest.Radius + .32f - p.Length);
                    float visible = 1 - Max((dist-8.8f)/6.2f, dry/(.69f+.074f*dist));
                    if (visible >= 1) return 1;
                    best = Max(best, visible);
                }
            }
            // Do not retain the camera for the soft fringe outside the
            // frustum when walking back from the shore to the trail.
            return SmoothStep(0, 1, InverseLerp(.11f,1,best));
        }

        public void Frame()
        {
            if (!Live)
                return;
            var tr = primary.transform;
            var eye = tr.position;
            float amount = HasPanoramas
                ? ReflectionWeight(eye, tr.rotation, primary.fieldOfView, primary.aspect)
                : 1;
            if (amount <= (available ? 0 : .034f) || eye.y < Level + .08f)
            {
                if (mirror) Enable(false);
                return;
            }
            if (!mirror)
                CreateMirror();
            float scale = Min(.5f, 960f / Max(1, Max(primary.pixelWidth, primary.pixelHeight)));
            int w = Max(2, RoundToInt(primary.pixelWidth * scale));
            int h = Max(2, RoundToInt(primary.pixelHeight * scale));
            if (target.width != w || target.height != h || !target.IsCreated())
            {
                mirror.targetTexture = null;
                target.Release();
                target.width = w;
                target.height = h;
                target.Create();
                mirror.targetTexture = target;
                water.SetTexture(MirrorImage, target);
            }
            water.SetFloat(MirrorAmount, amount);
            Enable(true);

            // Reflect eye and view, keeping a right-handed camera. Flip screen
            // Y in the shader and replace the near plane with the water line.
            eye.y = 2 * Level - eye.y;
            mirror.transform.SetPositionAndRotation(eye, Quaternion.LookRotation(
                Vector3.Reflect(tr.forward, Vector3.up), -Vector3.Reflect(tr.up, Vector3.up)));
            mirror.fieldOfView = primary.fieldOfView;
            mirror.aspect = primary.aspect;
            mirror.ResetProjectionMatrix();
            var world = new Vector4(0, 1, 0, -Level - .008f);
            var plane = mirror.cameraToWorldMatrix.transpose * world;
            mirror.projectionMatrix = mirror.CalculateObliqueMatrix(plane);
        }

        void ReleaseMirror()
        {
            if (!mirror)
                return;
            if (primary) Enable(false);
            mirror.targetTexture = null;
            water.SetTexture(MirrorImage, null);
            target.Release();
            UnityEngine.Object.Destroy(target);
            UnityEngine.Object.Destroy(mirror.gameObject);
            mirror = null;
            available = false;
        }

        public void Dispose() => ReleaseMirror();
    }
}
