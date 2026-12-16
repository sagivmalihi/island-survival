using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Island.Editor
{
    public static class IslandBuild
    {
        const string ScenePath = "Assets/Scenes/Forest.unity";

        [MenuItem("Island/Build Mac player")]
        public static void Mac() => Build(BuildTarget.StandaloneOSX, "Island Survival.app");

        [MenuItem("Island/Build touch review player")]
        public static void Review()
        {
            // macOS and Unity also remember window preferences and log locations
            // outside LocalProfile. Give the automated player its own identity.
            var target = NamedBuildTarget.Standalone;
            var product = PlayerSettings.productName;
            var identifier = PlayerSettings.GetApplicationIdentifier(target);
            bool timing = PlayerSettings.enableFrameTimingStats;
            try
            {
                PlayerSettings.productName = "Island Touch Review";
                PlayerSettings.SetApplicationIdentifier(target, identifier + ".review");
                PlayerSettings.enableFrameTimingStats = true;
                Build(BuildTarget.StandaloneOSX, "Touch Review.app", true);
            }
            finally
            {
                PlayerSettings.enableFrameTimingStats = timing;
                PlayerSettings.productName = product;
                PlayerSettings.SetApplicationIdentifier(target, identifier);
                // A failed batch build can quit before Unity writes the
                // restored identity. Do not leave a review suffix for Mac.
                if (Application.isBatchMode) AssetDatabase.SaveAssets();
            }
        }

        [MenuItem("Island/Export iOS project")]
        public static void ExportIOS() => Build(BuildTarget.iOS, "iOS");

        static void Build(BuildTarget target, string output, bool review = false)
        {
            if (EditorUserBuildSettings.activeBuildTarget != target)
                throw new BuildFailedException("Switch to " + target + " before building.");
            var destination = Path.GetFullPath(Path.Combine(Application.dataPath, "../../Builds", output));
            Directory.CreateDirectory(Path.GetDirectoryName(destination));
            var report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = destination,
                target = target,
                extraScriptingDefines = review ? new[] { "ISLAND_REVIEW" } : Array.Empty<string>(),
                options = BuildOptions.StrictMode
            });
            if (report.summary.result != BuildResult.Succeeded)
                throw new BuildFailedException(string.Join("\n", report.steps.SelectMany(s => s.messages)
                    .Where(m => m.type == LogType.Error || m.type == LogType.Exception).Select(m => m.content)));
            Debug.Log("Built island at " + destination);
        }
    }
}
