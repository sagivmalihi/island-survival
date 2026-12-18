using System;
using System.Collections.Generic;
using System.Linq;
using Island.Simulation;
using UnityEngine;
using UnityEngine.Rendering.Universal;
using Object = UnityEngine.Object;

namespace Island.Art
{
    // Draw only the model and its accessories. Never sample the screen, badge
    // or camera feed. The small cache lives in memory until the scene changes.
    public sealed class Portraits : IDisposable
    {
        const int Layer = 30, Size = 144;
        readonly List<(Design style, Texture2D picture)> recent = new();
        readonly Paint paint;
        readonly Wardrobe wardrobe;

        public Portraits(Paint paint, Wardrobe wardrobe)
        {
            this.paint = paint;
            this.wardrobe = wardrobe;
        }

        public Texture2D[] Album(IReadOnlyList<Design> styles)
        {
            for (int i = recent.Count - 1; i >= 0; i--)
            {
                if (styles.Contains(recent[i].style)) continue;
                Object.Destroy(recent[i].picture);
                recent.RemoveAt(i);
            }
            var album = new Texture2D[styles.Count];
            for (int i = 0; i < styles.Count; i++)
            {
                var style = styles[i];
                var picture = recent.Find(item => item.style.Equals(style)).picture;
                if (!picture)
                {
                    picture = Take(style);
                    recent.Add((style, picture));
                }
                album[i] = picture;
            }
            return album;
        }

        Texture2D Take(Design style)
        {
            var model = Object.Instantiate(wardrobe.rig);
            var fabric = new Material(paint.pet);
            var background = new Color(.07f, .56f, .66f);
            var lens = new GameObject("Album portrait").AddComponent<Camera>();
            lens.enabled = false;
            var previous = RenderTexture.active;
            var tile = RenderTexture.GetTemporary(Size, Size, 24, RenderTextureFormat.ARGB32);
            try
            {
                var skin = model.GetComponentInChildren<SkinnedMeshRenderer>();
                skin.sharedMesh = wardrobe.Skin(style.body);
                skin.sharedMaterial = fabric;
                var bones = skin.bones;
                Transform Joint(string name) => bones.Single(b => b.name == name);
                using var tailor = new Tailoring(paint, fabric, Joint("Hood"), Joint("Chest"),
                    Joint("WingL"), Joint("WingR"), model.transform, Joint("Tail"));
                float height = tailor.Fit(style.body, style);
                tailor.Animate(.28f, 0, 0, 0, 0);
                model.transform.rotation = Quaternion.Euler(0, 166, 0);
                foreach (var renderer in model.GetComponentsInChildren<Renderer>())
                    renderer.gameObject.layer = Layer;

                lens.targetTexture = tile;
                lens.cullingMask = 1 << Layer;
                lens.clearFlags = CameraClearFlags.SolidColor;
                lens.backgroundColor = background;
                lens.allowHDR = false;
                lens.allowMSAA = false;
                lens.aspect = 1;
                lens.nearClipPlane = .1f;
                lens.farClipPlane = 6;
                lens.fieldOfView = Mathf.Clamp(26 + (height - 1.56f) * 18, 26, 43);
                lens.transform.SetPositionAndRotation(new Vector3(0, 1.28f, -3.48f), Quaternion.Euler(3, 0, 0));
                lens.GetUniversalAdditionalCameraData().renderShadows = false;
                lens.Render();
                RenderTexture.active = tile;
                var picture = new Texture2D(Size, Size, TextureFormat.RGBA32, true)
                {
                    name = "Design " + style.body, wrapMode = TextureWrapMode.Clamp
                };
                picture.ReadPixels(new Rect(0, 0, Size, Size), 0, 0, false);
                picture.Apply(true, true);
                return picture;
            }
            finally
            {
                lens.targetTexture = null;
                RenderTexture.active = previous;
                RenderTexture.ReleaseTemporary(tile);
                model.SetActive(false);
                Object.Destroy(lens.gameObject);
                Object.Destroy(model);
                Object.Destroy(fabric);
            }
        }

        public void Dispose()
        {
            foreach (var item in recent) Object.Destroy(item.picture);
            recent.Clear();
        }
    }
}
