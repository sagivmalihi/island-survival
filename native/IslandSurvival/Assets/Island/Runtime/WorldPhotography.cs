#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.IO;
using System.Collections.Generic;
using Island.Simulation;
using Island.UI;
using UnityEngine;
using UnityEngine.UIElements;
using Object = UnityEngine.Object;

namespace Island
{
    // Review-only captures from the running player. The three destination
    // postcards are crops of these same 3D scenes with the HUD hidden.
    internal sealed partial class WorldPhotography
    {
        readonly IslandGame game;
        readonly string dir;
        readonly WaitForEndOfFrame end = new WaitForEndOfFrame();

        public WorldPhotography(IslandGame game, string folder)
        {
            this.game = game;
            dir = folder;
            Directory.CreateDirectory(dir);
        }

        IEnumerator Frame(string name, bool postcard = false)
        {
            yield return null;
            yield return end;
            var shot = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(dir, name + ".png"), shot.EncodeToPNG());
            if (postcard)
            {
                int w = 2 * Mathf.FloorToInt(.432f * shot.height);
                var crop = new Texture2D(w, shot.height, TextureFormat.RGB24, false);
                crop.SetPixels(shot.GetPixels((shot.width - w) / 2, 0, w, shot.height));
                crop.Apply();
                File.WriteAllBytes(Path.Combine(dir, game.State.realm + ".jpg"), crop.EncodeToJPG(96));
                Object.Destroy(crop);
            }
            Object.Destroy(shot);
        }

        IEnumerator Landscape(Realm realm)
        {
            var panel = game.Kit.safe.parent;
            panel.style.display = DisplayStyle.Flex;
            game.Home.Begin();
            game.Dialogs.Travel(realm);
            yield return new WaitUntil(() => game.ScreenPage == Page.Play);
            for (int i = 0; i < 5; i++) yield return null;
            yield return Frame(realm + "-play");
            game.Hud.Map();
            yield return Frame(realm + "-map");
            panel.style.display = DisplayStyle.None;
            var view = game.View;
            foreach (var actor in view.actors)
                actor.root.gameObject.SetActive(false);

            IEnumerator See(string name, Vector3 eye, Vector3 target, float fov, bool card = false)
            {
                view.camera.Camera.fieldOfView = fov;
                view.camera.Pose(eye, Quaternion.LookRotation(target - eye), target);
                // There is no player in this photograph. Bypass the gameplay
                // cutaway so the landmark at the focal point remains visible.
                view.Compose(game.State, 6.7f, eye, eye, false);
                Shader.SetGlobalVector("_IslandEye", eye + Vector3.up * .25f);
                yield return Frame(realm + "-" + name, card);
            }

            if (realm == Realm.Forest)
                yield return See("bridge", new Vector3(-.53f, 1.56f, -17), new Vector3(0, 1.88f, -7), 48, true);
            if (realm == Realm.Reef)
            {
                yield return See("gate", new Vector3(-1, 1.55f, -23.9f), new Vector3(1, 2.5f, -15), 56, true);
                yield return See("surface", new Vector3(1, 1.5f, -8), new Vector3(-1, 6, -3), 60);
                yield return See("clam", new Vector3(1.5f, 1.45f, -11.87f), new Vector3(3, .64f, -8.85f), 52);
                yield return See("crown", new Vector3(-6, 2.5f, 7), new Vector3(.71f, 1.9f, 12.74f), 54);
                yield return See("west", new Vector3(-11, 1.2f, 3), new Vector3(-12, 2, 11), 57);
                yield return See("deep", new Vector3(23, 1.58f, -3), new Vector3(22, 1.3f, 4), 61);
                yield return See("bed", new Vector3(-2, 1.6f, -20), new Vector3(-4, .75f, -17.4f), 48);
            }
            if (realm == Realm.City)
            {
                yield return See("tramway", new Vector3(.8f, 1.7f, -19), new Vector3(0, 4, 3), 60, true);
                yield return See("clock", new Vector3(1.3f, 1.2f, -8), new Vector3(0, 5.1f, 3), 59);
                yield return See("station", new Vector3(.3f, 1.4f, 2), new Vector3(-1, 3, 11), 58);
                yield return See("fountain", new Vector3(-1.8f, 1.7f, 9), new Vector3(4, 2.1f, 14), 53);
                yield return See("garden", new Vector3(2, 1.2f, 17), new Vector3(-2, 1.2f, 25), 54);
                yield return See("west", new Vector3(-16, 1.5f, -10), new Vector3(-15, 3.5f, 6), 58);
                yield return See("detail", new Vector3(1.2f, 1.5f, -17), new Vector3(-3.55f, 1.8f, -15), 57);
            }
            panel.style.display = DisplayStyle.Flex;
            game.Dialogs.Navigate(Page.Confirm);
            game.Dialogs.Navigate(Page.Home);
            yield return Frame(realm + "-home");
        }

        public IEnumerator Wardrobe()
        {
            Application.logMessageReceived += Fail;
            game.ReviewDelta = 1f / 30;
            yield return null;
            yield return null;
            game.Home.Browse();
            yield return Frame("01-cast");
            game.Dialogs.Back();
            for (int i = 0; i < (int)Outfit.Custom; i++)
            {
                var outfit = (Outfit)i;
                game.Home.Select(outfit);
                for (int j = 0; j < 17; j++) yield return null;
                yield return Frame("cast-" + outfit);
            }
            game.Home.Select(Outfit.Dragon);
            game.Home.Create();
            yield return Frame("02-studio");
            string[] extra = {
                "A wolf with antlers and white angel wings", "a panda with a pink bow and a yellow backpack",
                "Blue tiger with glasses and a cape", "a pink dragon with hearts and a halo",
                "מלכת קרח זאבה עם כתר וכנפיים של פרפר", "צבי ירוק עם תיק ותלתלים",
                "Space axolotl with a top hat", "חתולה עם משקפי שמש וגלימה",
                "purple bunny with starry eyes and a flower crown", "a bat cat with horns and lightning",
                "זאב אסטרונאוט עם כנפיים ופסים", "רובוט ירוק מנומר עם פפיון כחול"
            };
            int index = 0;
            foreach (var set in new[] { Hebrew.Ideas, extra })
                foreach (var phrase in set)
                {
                    game.Studio.Propose(phrase);
                    for (int j = 0; j < 15; j++) yield return null;
                    var style = game.Studio.Preview;
                    if (!style.Valid || game.View.actors[0].Costume != Outfit.Custom)
                        throw new InvalidOperationException("Missing design " + index);
                    yield return Frame("design-" + index.ToString("D2"));
                    if (style.back != Back.None && (index < 12 || style.back == Back.Pack))
                    {
                        game.Studio.Turn(-162);
                        for (int j = 0; j < 13; j++) yield return null;
                        yield return Frame("back-" + index.ToString("D2"));
                    }
                    if (index < 6)
                    {
                        game.Studio.Keep(style);
                        game.Home.Create();
                    }
                    index++;
                }
            // Measure separately from the time spent writing screenshots to disk.
            // Wait for the first frame containing each new skin, then read just
            // one pixel back to make sure Metal has completed that frame.
            var presented = new List<double>();
            var assembled = new List<double>();
            var pixel = new Texture2D(1, 1, TextureFormat.RGB24, false);
            var watch = new System.Diagnostics.Stopwatch();
            for (int i = 0; i < 60; i++)
            {
                yield return end;
                watch.Restart();
                game.Studio.Propose(Hebrew.Ideas[i % Hebrew.Ideas.Length]);
                assembled.Add(watch.Elapsed.TotalMilliseconds);
                yield return null;
                yield return end;
                pixel.ReadPixels(new Rect(0, 0, 1, 1), 0, 0, false);
                presented.Add(watch.Elapsed.TotalMilliseconds);
            }
            Object.Destroy(pixel);
            string Stats(List<double> values)
            {
                values.Sort();
                return $"median={values[29]:F2}ms p95={values[56]:F2}ms max={values[59]:F2}ms";
            }
            Debug.Log($"ISLAND_CREATOR parsing_and_UI {Stats(assembled)} rendered {Stats(presented)}");
            Debug.Log("ISLAND_CAST_PASSED");
            Application.Quit(0);
        }

        public IEnumerator Run()
        {
            Application.logMessageReceived += Fail;
            game.ReviewDelta = 1f / 30;
            yield return null;
            yield return null;
            yield return Frame("home");
            game.Home.Begin();
            yield return Frame("worlds");
            game.Dialogs.Back();
            foreach (var realm in new[] { Realm.Forest, Realm.Reef, Realm.City })
                yield return Landscape(realm);
            Debug.Log("ISLAND_WORLDS_PASSED");
            Application.Quit(0);
        }

        static void Fail(string message, string trace, LogType type)
        {
            if (type == LogType.Error || type == LogType.Assert || type == LogType.Exception)
                Application.Quit(1);
        }
    }
}
#endif
