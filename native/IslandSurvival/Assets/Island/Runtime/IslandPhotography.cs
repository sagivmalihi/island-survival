#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using Island.Simulation;
using Island.World;
using Unity.Profiling;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.UIElements;
using Object = UnityEngine.Object;

namespace Island
{
    // Review player only. Use the real camera, meshes and shadow settings. The
    // first ten views match the water study so we can compare exactly the same sites.
    internal sealed class IslandPhotography
    {
        readonly IslandGame game;
        readonly string dir;
        readonly Camera camera;
        readonly IslandView view;
        readonly WaitForEndOfFrame end = new WaitForEndOfFrame();

        IslandPhotography(IslandGame game, string folder)
        {
            this.game = game;
            view = game.View;
            camera = view.camera.Camera;
            dir = folder;
            Directory.CreateDirectory(dir);
        }

        static string Option(string key, string fallback = null)
        {
            var args = Environment.GetCommandLineArgs();
            int i = Array.IndexOf(args, key);
            return i < 0 ? fallback : args[i + 1];
        }

        public static bool TryStart(IslandGame game)
        {
            string tour = Option("-islandTour");
            if (tour != null)
            {
                game.StartCoroutine(new WorldPhotography(game, tour).Tour());
                return true;
            }
            string wardrobe = Option("-islandCast");
            if (wardrobe != null)
            {
                game.StartCoroutine(new WorldPhotography(game, wardrobe).Wardrobe());
                return true;
            }
            string gaits = Option("-islandGaits");
            if (gaits != null)
            {
                // With -islandBody, that body only, four legs or two.
                game.StartCoroutine(new WorldPhotography(game, gaits).Gaits(Option("-islandBody")));
                return true;
            }
            string mazes = Option("-islandMaze");
            if (mazes != null)
            {
                // With -islandRealm, one maze only: enough to look at the screens at another window size.
                string one = Option("-islandRealm");
                game.StartCoroutine(new WorldPhotography(game, mazes).Mazes(
                    one == null ? null : (Realm)Enum.Parse(typeof(Realm), one, true)));
                return true;
            }
            string timed = Option("-islandMazeTimings");
            if (timed != null)
            {
                game.StartCoroutine(new WorldPhotography(game, Application.temporaryCachePath).MazeTimings(int.Parse(timed)));
                return true;
            }
            string survey = Option("-islandWorlds");
            if (survey != null)
            {
                game.StartCoroutine(new WorldPhotography(game, survey).Run());
                return true;
            }
            string folder = Option("-islandArt");
            if (folder == null) return false;
            var shots = new IslandPhotography(game, folder);
            game.StartCoroutine(shots.Run());
            return true;
        }

        void Pose(int id, float t, float dt)
        {
            Vector3 eye, target;
            bool actor = id == 2 || id == 4 || id == 6 || id >= 10 && id <= 16 || id == 21;
            bool both = id == 6 || id == 14 || id == 16;
            Point point = id switch
            {
                4 => new Point(3.8f, Forest.Radius - 1.07f),
                6 => new Point(0, -13.6f),
                10 or 11 or 12 => Forest.Start,
                13 => new Point(-4.09f, 9.74f),
                14 => new Point(-.86f, -9.1f),
                15 => new Point(-8.1f, -9.2f),
                16 => new Point(0, -17.1f),
                21 => new Point(2.6f, 6.1f),
                _ => new Point(.26f, -8.83f)
            };
            var pos = Surface.At(point);
            float facing = id switch
            {
                2 => 68, 4 => -9, 10 or 11 => 159, 13 => -46, 14 => 189, 15 => 80,
                _ => 0
            };
            view.actors[0].root.gameObject.SetActive(actor);
            view.actors[1].root.gameObject.SetActive(both);
            void Place(int slot, Point at, float yaw, Outfit suit, float speed, float jump)
            {
                var player = view.actors[slot];
                if (dt == 0) player.ResetPose(at, yaw, suit);
                player.Show(Surface.At(at), yaw, speed, true, dt, 0, jump);
            }
            if (actor)
                Place(0, point, facing, id == 11 ? Outfit.Fox : Outfit.Dragon, id == 16 ? 1.6f : 0,
                    id == 16 ? Rules.JumpTicks * .46f : 0);
            if (both)
                Place(1, id == 14 ? new Point(.88f, -9.23f) : Forest.Rival, 162, Outfit.Fox, 0, 0);
            camera.fieldOfView = 52;
            float a = t * .42f;
            switch (id)
            {
                case 0: eye = new Vector3(9.36f-a, 1.13f, -9.44f+.26f*a); target = new Vector3(1.3f, -.46f, -7.35f+.08f*a); break;
                case 1: eye = new Vector3(-2.3f+a, .88f, Forest.Radius + .95f); target = new Vector3(.95f+.43f*a, 2.08f, Forest.Radius + 9.27f); break;
                case 2: eye = new Vector3(-3.96f+.4f*a, 3.55f, -11.15f-.46f*a); target = pos+new Vector3(.44f, 1.16f, -.37f); break;
                case 3: eye = new Vector3(-14.75f+a, .7f, -8.34f); target = new Vector3(-7, -.03f, -8.6f); break;
                case 4: eye = new Vector3(5.9f-a, 3.63f, Forest.Radius - 5.72f); target = pos+new Vector3(-.92f, .8f, .29f); break;
                case 5: eye = new Vector3(4.55f+.37f*a, 1.11f, -7.40f-.42f*a); target = new Vector3(7.48f, -.8f, -6.61f); break;
                case 6: eye = new Vector3(-.98f+a, 2.46f, -18.95f+.38f*a); target = pos+new Vector3(-.27f, 1.43f, 0); break;
                case 7: eye = new Vector3(25.82f+a, 1.16f, -18.6f); target = new Vector3(28, -.1f, -13); break;
                case 8: eye = new Vector3(8.28f-a, .65f, -7.47f+.12f*a); target = new Vector3(0, .21f, -8.24f); break;
                case 9: eye = new Vector3(-4.6f+a, 1.23f, Forest.Radius + 1.9f); target = new Vector3(2.62f+.43f*a, 2.42f, Forest.Radius + 11.4f); break;
                case 10:
                case 11:
                    camera.fieldOfView = 38;
                    target = pos+Vector3.up*.96f;
                    eye = pos+new Vector3(.08f+a, 1.19f, -3.49f);
                    break;
                case 12:
                    eye = pos+new Vector3(-.98f, 2.46f, -5.25f);
                    target = pos+new Vector3(-.25f, 1.43f, 0);
                    camera.fieldOfView = 50;
                    break;
                case 13: eye = new Vector3(1.24f-a, 1.61f+.18f*a, 4.33f+.18f*a); target = new Vector3(-6.49f, 2.81f+.85f*a, 11); break;
                case 14:
                    camera.fieldOfView = 35;
                    eye = new Vector3(-.2f+a, 1.64f, -13.62f);
                    target = new Vector3(0, 1.31f, -8.93f);
                    break;
                case 15: eye = new Vector3(-3.56f-.23f*a, .62f+.16f*a, -10.91f-.3f*a); target = pos+Vector3.up*.61f; break;
                case 16: eye = pos+new Vector3(1.84f, 1.53f, -4.25f); target = pos+Vector3.up*1.67f; break;
                case 17: eye = new Vector3(-.71f-.68f*a, .78f+.19f*a, -15.89f); target = new Vector3(-5.51f, .91f, -17.21f); break;
                case 18: eye = new Vector3(19-1.96f*a, 6.63f+.27f*a, -41+1.08f*a); target = new Vector3(7, 1.87f, -21); break;
                case 19: eye = new Vector3(-2.43f, 1.02f, 6); target = new Vector3(-7, 6.45f, 12); break;
                case 20: eye = new Vector3(-15+1.2f*a, 1.15f, Forest.Radius - 4.54f + .62f*a); target = new Vector3(-18, 3.16f, Forest.Radius + 15); break;
                case 21: eye = new Vector3(4.05f, 1.42f, 1.39f); target = pos+Vector3.up*1.31f; break;
                default: throw new ArgumentOutOfRangeException(nameof(id));
            }
            Vector3 focus = actor ? pos+Vector3.up*.81f : eye+Vector3.up*110;
            view.camera.Pose(eye, Quaternion.LookRotation(target-eye), focus);
            const float start = 37.23f;
            if (id == 15 && dt == 0)
            {
                view.water.Advance(start+t-.3f);
                view.water.Contact(pos, 1);
            }
            view.Compose(game.State, start+t, eye, focus, id == 2 || id == 4 || id == 6 || id == 12 || id == 21);
        }

        void Save(string filename)
        {
            var photo = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(dir, filename + ".png"), photo.EncodeToPNG());
            Object.Destroy(photo);
        }

        IEnumerator Run()
        {
            game.enabled = false;
            game.Kit.safe.style.display = DisplayStyle.None;
            bool maps = Option("-panoramas") == "1";
            bool live = !maps && Option("-reflections") != "baked";
            view.water.UseLive(live);
            Debug.Log($"ISLAND_ART {Screen.width}x{Screen.height} live={live} maps={view.water.HasPanoramas}");
            yield return null;
            int samples = int.Parse(Option("-measure", "0"));
            int frames = int.Parse(Option("-frames", "0"));
            if (frames > 0)
                yield return Film(frames);
            else if (samples > 0)
                yield return Measure(samples);
            else if (maps)
            {
                Pose(3, 0, 0);
                yield return null;
                yield return Panoramas();
            }
            else
            {
                string list = Option("-views", "0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21");
                foreach (string value in list.Split(','))
                {
                    int id = int.Parse(value);
                    view.water.Reset();
                    Pose(id, 0, 0);
                    yield return null;
                    yield return end;
                    Save(id.ToString("00"));
                }
            }
            Debug.Log("ISLAND_ART_READY");
            Application.Quit(0);
        }

        // A motion review samples the same live scene on a fixed timeline,
        // independent of how long it takes to encode each source frame.
        IEnumerator Film(int frames)
        {
            int fps = int.Parse(Option("-rate", "30"));
            float dt = 1f / fps;
            var soundtrack = game.GetComponent<AudioSource>().clip;
            if (soundtrack)
            {
                var data = new float[soundtrack.samples*soundtrack.channels];
                soundtrack.GetData(data, 0);
                using var writer = new BinaryWriter(File.Create(Path.Combine(dir, "song.f32le")));
                foreach (float f in data) writer.Write(f);
            }
            foreach (string shot in Option("-views", "03,15,07,10,11,13,14,04,play").Split(','))
            {
                bool play = shot == "play";
                string folder = Path.Combine(dir, shot);
                Directory.CreateDirectory(folder);
                int id = play ? -1 : int.Parse(shot);
                view.water.Reset();
                if (play)
                {
                    game.Kit.safe.style.display = DisplayStyle.Flex;
                    game.enabled = true;
                    game.ReviewDelta = dt;
                    view.scene.Find("Finds").gameObject.SetActive(true);
                    game.Home.Begin();
                    game.Dialogs.Travel(Island.Simulation.Realm.Forest);
                }
                else
                {
                    Pose(id, 0, 0);
                    yield return null;
                }
                for (int i = 0; i < frames; i++)
                {
                    float t = i*dt;
                    if (play)
                    {
                        game.Hud.Move(Vector2.up);
                        game.Hud.Sprint(t > .38f && t < 2.24f);
                        game.Hud.Jump(t >= 1.04f && t < 1.14f);
                        game.Hud.Strike(t > 2.32f);
                    }
                    else
                    {
                        if (id == 15 && (i == 0 || i%(fps*2) == fps))
                            view.water.Contact(view.actors[0].Position, .58f);
                        Pose(id, t, dt);
                    }
                    yield return null;
                    yield return end;
                    var img = ScreenCapture.CaptureScreenshotAsTexture();
                    File.WriteAllBytes(Path.Combine(folder, i.ToString("0000")+".jpg"), img.EncodeToJPG(98));
                    Object.Destroy(img);
                }
                Debug.Log($"ISLAND_FILM {shot} {frames} frames");
                if (play) break;
            }
        }

        // Controlled GPU comparisons. Keep the cameras and shadow settings
        // identical and vary only the water path. Gameplay pacing is measured
        // by the separate real-time Soak.
        IEnumerator Measure(int count)
        {
            if (!FrameTimingManager.IsFeatureEnabled())
                throw new InvalidOperationException("Build the review player with frame timings enabled");
            var sample = new FrameTiming[1];
            using var triangles = ProfilerRecorder.StartNew(ProfilerCategory.Render,"Triangles Count");
            using var calls = ProfilerRecorder.StartNew(ProfilerCategory.Render,"Draw Calls Count");
            Application.targetFrameRate = 60;
            var path = Path.Combine(dir, "cost.csv");
            File.WriteAllText(path, "view,mirrors,frames,gpu50ms,gpu95ms,triangles,draws\n");
            var list = Option("-views", "12,06,03,02,04,13,19,15").Split(',');
            foreach (string value in list)
            {
                int id = int.Parse(value);
                foreach (bool live in new[]{ true, false })
                {
                    view.water.UseLive(live);
                    var gpu = new List<double>(count);
                    var meshes = new List<long>(count);
                    var draws = new List<long>(count);
                    view.water.Reset();
                    Pose(id, 0, 0);
                    for (int k = 0; k < count + 46; k++)
                    {
                        Pose(id, .001f*k, .01667f);
                        yield return null;
                        FrameTimingManager.CaptureFrameTimings();
                        if (k < 46) continue;
                        if (FrameTimingManager.GetLatestTimings(1, sample) > 0 && sample[0].gpuFrameTime > 0)
                            gpu.Add(sample[0].gpuFrameTime);
                        if (triangles.LastValue > 0) meshes.Add(triangles.LastValue);
                        if (calls.LastValue > 0) draws.Add(calls.LastValue);
                    }
                    if (gpu.Count == 0)
                        throw new InvalidOperationException("No GPU timings were returned");
                    gpu.Sort();
                    meshes.Sort();
                    draws.Sort();
                    string line = string.Format(System.Globalization.CultureInfo.InvariantCulture,
                        "{0},{1},{2},{3:F3},{4:F3},{5},{6}", value, live ? "live" : "baked", gpu.Count,
                        gpu[gpu.Count/2],gpu[(int)((gpu.Count-1)*.95)], meshes.Count > 0 ? meshes[meshes.Count/2] : 0,
                        draws.Count > 0 ? draws[draws.Count/2] : 0);
                    Debug.Log("ISLAND_GPU " + line);
                    File.AppendAllText(path, line+"\n");
                }
            }
        }

        IEnumerator Panoramas()
        {
            var snap = new GameObject("River capture").AddComponent<Camera>();
            snap.CopyFrom(camera);
            snap.cullingMask = camera.cullingMask & ~(1 << Lagoon.Layer);
            snap.enabled = snap.allowMSAA = snap.allowHDR = false;
            snap.nearClipPlane = .04f;
            snap.transform.rotation = Quaternion.identity;
            const int edge = 256;
            var rt = new RenderTexture(edge, edge, 24, RenderTextureFormat.ARGB32) { dimension = TextureDimension.Cube };
            rt.Create();
            var strip = new Texture2D(edge * 6, edge, TextureFormat.RGB24, false);
            for (int i = 0; i < Lagoon.ReflectionCount; i++)
            {
                snap.transform.position = Lagoon.ReflectionPosition(i);
                if (!snap.RenderToCubemap(rt)) throw new InvalidOperationException("Cubemap render failed");
                var previous = RenderTexture.active;
                for (int face = 0; face < 6; face++)
                {
                    Graphics.SetRenderTarget(rt, 0, (CubemapFace)face);
                    strip.ReadPixels(new Rect(0, 0, edge, edge), face * edge, 0, false);
                }
                RenderTexture.active = previous;
                // Metal returns the faces with the ground at the top in
                // ReadPixels. A horizontal Unity cubemap strip expects sky up.
                var pixels = strip.GetPixels32();
                int stride = strip.width;
                for (int y = 0; y < edge / 2; y++)
                    for (int x = 0; x < stride; x++)
                    {
                        int a = y * stride + x, b = (edge-1-y) * stride + x;
                        (pixels[a], pixels[b]) = (pixels[b], pixels[a]);
                    }
                strip.SetPixels32(pixels);
                strip.Apply();
                File.WriteAllBytes(Path.Combine(dir, "Reach" + i + ".png"), strip.EncodeToPNG());
                yield return null;
            }
            Object.Destroy(strip);
            rt.Release();
            Object.Destroy(rt);
            Object.Destroy(snap.gameObject);
        }
    }
}
#endif
