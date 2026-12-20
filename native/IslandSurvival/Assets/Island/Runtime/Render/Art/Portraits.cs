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
            var rig = wardrobe.Rig(style.body);
            var model = Object.Instantiate(rig.model);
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
                using var tailor = new Tailoring(paint, fabric, rig, model.transform, model.transform);
                float height = tailor.Fit(style.body, style);
                tailor.Animate(.28f, 0, 0, 0, 0);
                model.transform.rotation = Quaternion.Euler(0, rig.fours ? 142 : 166, 0);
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
                if (rig.fours)
                {
                    lens.fieldOfView = 30;
                    lens.farClipPlane = Frame(lens.transform, 30, Extent(skin, height));
                }
                else
                {
                    lens.fieldOfView = Mathf.Clamp(26 + (height - 1.56f) * 18, 26, 43);
                    lens.transform.SetPositionAndRotation(new Vector3(0, 1.28f, -3.48f), Quaternion.Euler(3, 0, 0));
                }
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

        // The rest-pose box of a body, up to the top of its hat. Drawn
        // antennae and tails have loose bounds of their own, so leave them out.
        public static Bounds Extent(SkinnedMeshRenderer skin, float top)
        {
            var mesh = skin.sharedMesh.bounds;
            var box = new Bounds(skin.transform.TransformPoint(mesh.center), Vector3.zero);
            for (int i = 0; i < 8; i++)
                box.Encapsulate(skin.transform.TransformPoint(mesh.center + Vector3.Scale(mesh.extents,
                    new Vector3(i & 1, i >> 1 & 1, i >> 2 & 1) * 2 - Vector3.one)));
            box.Encapsulate(new Vector3(box.center.x, skin.transform.root.position.y + top, box.center.z));
            return box;
        }

        // Fit a long body whole in a square picture, seen a little from above.
        // Returns a far plane that keeps all of it.
        public static float Frame(Transform lens, float fov, Bounds box)
        {
            var turn = Quaternion.Euler(8, 0, 0);
            float r = .9f * box.extents.magnitude, distance = r / Mathf.Sin(.5f * fov * Mathf.Deg2Rad);
            lens.SetPositionAndRotation(box.center - turn * Vector3.forward * distance, turn);
            return distance + r + 1;
        }

        // The picker's card: the face is the picture. Frame the head, the
        // chest and the top of the front legs, and let the rest run off the card.
        public static float Close(Transform lens, float fov, Transform model, float top)
        {
            // Aim between the eyes and the nose, so a long muzzle stays on the card.
            var head = Rig.Joint(model, "Crown").TransformPoint(0, .3f, .2f);
            var turn = Quaternion.Euler(6, 0, 0);
            float r = .43f * top, distance = r / Mathf.Sin(.5f * fov * Mathf.Deg2Rad);
            lens.SetPositionAndRotation(head - Vector3.up * (.13f * top) - turn * Vector3.forward * distance, turn);
            return distance + r + 3;
        }

        public void Dispose()
        {
            foreach (var item in recent) Object.Destroy(item.picture);
            recent.Clear();
        }
    }
}
