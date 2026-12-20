using System.IO;
using System.Linq;
using Island.Simulation;
using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Island.Editor
{
    public static class IslandIcon
    {
        const string Path = "Assets/Island/Dragon.png";

        // The card of a four-legged body is its face. Frame the skull and a
        // little chest, make room for ears, a horn or gills without letting them
        // shrink the face, and let the rest of the body run off the card.
        // Returns a far plane that keeps all of the body.
        static float Close(Transform lens, float fov, Transform model, SkinnedMeshRenderer skin)
        {
            var hood = Island.Art.Rig.Joint(model, "Hood");
            var mesh = skin.sharedMesh;
            var bones = skin.bones;
            var binds = mesh.bindposes;
            var weights = mesh.boneWeights;
            var points = mesh.vertices;
            Bounds skull = new Bounds(hood.position, Vector3.zero), head = skull;
            for (int i = 0; i < points.Length; i++)
            {
                // A vertex follows two joints at most. Take the stronger one.
                var w = weights[i];
                int joint = w.weight0 >= w.weight1 ? w.boneIndex0 : w.boneIndex1;
                if (!bones[joint].IsChildOf(hood))
                    continue;
                var p = bones[joint].TransformPoint(binds[joint].MultiplyPoint3x4(points[i]));
                head.Encapsulate(p);
                if (bones[joint] == hood)
                    skull.Encapsulate(p);
            }
            float Wide(Bounds box) => Mathf.Max(box.size.x, box.size.y);
            float r = .75f * Mathf.Lerp(Wide(skull), Wide(head), .35f);
            var aim = Vector3.Lerp(skull.center, head.center, .35f);
            // Sit the face above the middle, but keep the ear tips on the card.
            aim.y = Mathf.Max(aim.y - .22f * r, head.max.y + .03f - r);
            var turn = Quaternion.Euler(6, 0, 0);
            float distance = r / Mathf.Sin(.5f * fov * Mathf.Deg2Rad);
            lens.SetPositionAndRotation(aim - turn * Vector3.forward * distance, turn);
            return distance + r + 3;
        }

        // Render a close-up from the editable, skinned model in an isolated preview scene.
        static void Portrait(Outfit body, string file, int size, float fov)
        {
            var preview = new PreviewRenderUtility();
            var fabric = new Material(Resources.Load<Shader>("Shaders/Hero"));
            var sky = new Material(AssetDatabase.LoadAssetAtPath<Shader>("Assets/Island/Editor/IconSky.shader"));
            try
            {
                var actor = preview.InstantiatePrefabInScene(Resources.Load<GameObject>("Models/Island" + body));
                var skin = actor.GetComponentInChildren<SkinnedMeshRenderer>();
                skin.sharedMaterial = fabric;
                // A four-legged body turns three-quarters to the lens, and its face fills the card.
                bool fours = Island.Art.Rig.Fours(actor.transform);
                actor.transform.rotation = Quaternion.Euler(0, fours ? 150 : 166, 0);
                var light = preview.lights[0];
                light.intensity = 1;
                light.transform.rotation = Quaternion.Euler(40, -32, 0);
                light.color = new Color(1, .96f, .86f);
                light.shadows = LightShadows.None;
                preview.lights[1].intensity = 0;
                var camera = preview.camera;
                preview.cameraFieldOfView = fov;
                camera.fieldOfView = preview.cameraFieldOfView;
                camera.nearClipPlane = .05f;
                camera.farClipPlane = 12;
                camera.transform.SetPositionAndRotation(new Vector3(0, 1.26f, -3.48f), Quaternion.Euler(3.4f, 0, 0));
                if (fours)
                    camera.farClipPlane = Close(camera.transform, fov, actor.transform, skin);
                var back = GameObject.CreatePrimitive(PrimitiveType.Quad);
                back.GetComponent<Renderer>().sharedMaterial = sky;
                back.transform.localScale = Vector3.one * 3;
                back.transform.position = new Vector3(0, 1, 1.1f);
                if (fours)
                {
                    // Hang the sky just inside the far plane, square to the lens.
                    float far = camera.farClipPlane - .2f;
                    var lens = camera.transform;
                    back.transform.SetPositionAndRotation(lens.position + lens.forward * far, lens.rotation);
                    back.transform.localScale = Vector3.one * (2.2f * far * Mathf.Tan(.5f * fov * Mathf.Deg2Rad));
                }
                preview.AddSingleGO(back);
                preview.BeginStaticPreview(new Rect(0, 0, size, size));
                preview.Render(true, false);
                var icon = preview.EndStaticPreview();
                File.WriteAllBytes(file, icon.EncodeToPNG());
                Object.DestroyImmediate(icon);
            }
            finally
            {
                preview.Cleanup();
                Object.DestroyImmediate(sky);
                Object.DestroyImmediate(fabric);
            }
        }

        [MenuItem("Island/Render wardrobe portraits")]
        public static void Portraits()
        {
            const string dir = "Assets/Island/Resources/UI/Cast";
            Directory.CreateDirectory(dir);
            for (int i = 0; i < (int)Outfit.Custom; i++)
            {
                var body = (Outfit)i;
                var file = dir + "/" + body + ".png";
                bool tall = body == Outfit.Unicorn || body == Outfit.Bunny || body == Outfit.Robot;
                Portrait(body, file, 320, tall ? 29.6f : body == Outfit.Axolotl ? 25.6f : 24.5f);
                AssetDatabase.ImportAsset(file, ImportAssetOptions.ForceSynchronousImport);
                var importer = (TextureImporter)AssetImporter.GetAtPath(file);
                importer.textureCompression = TextureImporterCompression.Uncompressed;
                importer.mipmapEnabled = true;
                importer.wrapMode = TextureWrapMode.Clamp;
                importer.SaveAndReimport();
            }
        }

        [MenuItem("Island/Render dragon icon")]
        public static void Render()
        {
            Portrait(Outfit.Dragon, Path, 1024, 18.8f);
            AssetDatabase.ImportAsset(Path, ImportAssetOptions.ForceSynchronousImport);
            var importer = (TextureImporter)AssetImporter.GetAtPath(Path);
            importer.textureType = TextureImporterType.Default;
            importer.textureCompression = TextureImporterCompression.Uncompressed;
            importer.mipmapEnabled = false;
            importer.SaveAndReimport();
            var source = AssetDatabase.LoadAssetAtPath<Texture2D>(Path);
            foreach (var target in new[] { NamedBuildTarget.Unknown, NamedBuildTarget.Standalone })
            {
                var sizes = PlayerSettings.GetIconSizes(target, IconKind.Application);
                PlayerSettings.SetIcons(target, Enumerable.Repeat(source, sizes.Length).ToArray(), IconKind.Application);
            }
            foreach (var kind in PlayerSettings.GetSupportedIconKinds(NamedBuildTarget.iOS))
            {
                var icons = PlayerSettings.GetPlatformIcons(NamedBuildTarget.iOS, kind);
                foreach (var slot in icons)
                    slot.SetTexture(source);
                PlayerSettings.SetPlatformIcons(NamedBuildTarget.iOS, kind, icons);
            }
            AssetDatabase.SaveAssets();
        }
    }
}
