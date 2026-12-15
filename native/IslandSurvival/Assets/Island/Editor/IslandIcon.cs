using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Island.Editor
{
    public static class IslandIcon
    {
        const string Path = "Assets/Island/Dragon.png";

        // Render a close-up from the editable, skinned model in an isolated preview scene.
        [MenuItem("Island/Render dragon icon")]
        public static void Render()
        {
            var preview = new PreviewRenderUtility();
            var fabric = new Material(Resources.Load<Shader>("Shaders/Storybook"));
            var sky = new Material(AssetDatabase.LoadAssetAtPath<Shader>("Assets/Island/Editor/IconSky.shader"));
            try
            {
                var dragon = preview.InstantiatePrefabInScene(Resources.Load<GameObject>("Models/IslandDragon"));
                fabric.SetFloat("_LinearColors", 1);
                fabric.SetFloat("_Glow", .058f);
                fabric.SetFloat("_Gloss", .04f);
                dragon.GetComponentInChildren<SkinnedMeshRenderer>().sharedMaterial = fabric;
                dragon.transform.rotation = Quaternion.Euler(0, 166, 0);
                var light = preview.lights[0];
                light.intensity = 1;
                light.transform.rotation = Quaternion.Euler(40, -32, 0);
                light.color = new Color(1, .96f, .86f);
                light.shadows = LightShadows.None;
                preview.lights[1].intensity = 0;
                var camera = preview.camera;
                preview.cameraFieldOfView = 18.8f;
                camera.fieldOfView = preview.cameraFieldOfView;
                camera.nearClipPlane = .05f;
                camera.farClipPlane = 12;
                camera.transform.SetPositionAndRotation(new Vector3(0, 1.26f, -3.27f), Quaternion.Euler(3.4f, 0, 0));
                var back = GameObject.CreatePrimitive(PrimitiveType.Quad);
                back.GetComponent<Renderer>().sharedMaterial = sky;
                back.transform.localScale = Vector3.one * 3;
                back.transform.position = new Vector3(0, 1, 1.1f);
                preview.AddSingleGO(back);
                preview.BeginStaticPreview(new Rect(0, 0, 1024, 1024));
                preview.Render(true, false);
                var icon = preview.EndStaticPreview();
                File.WriteAllBytes(Path, icon.EncodeToPNG());
                Object.DestroyImmediate(icon);
            }
            finally
            {
                preview.Cleanup();
                Object.DestroyImmediate(sky);
                Object.DestroyImmediate(fabric);
            }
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
