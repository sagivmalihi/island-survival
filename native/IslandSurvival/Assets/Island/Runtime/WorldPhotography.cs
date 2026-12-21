#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.IO;
using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using Island.UI;
using Island.World;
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

        // One body at a time on the same patch of ground: from the side, from
        // the play camera, armed and dressed, then swimming in the reef. A
        // person looks at the sheets; nothing here judges the art.
        public IEnumerator Gaits(string only)
        {
            Application.logMessageReceived += Fail;
            game.ReviewDelta = 1f / 30;
            yield return null;
            yield return null;
            var bodies = new List<Outfit>();
            for (int i = 0; i < (int)Outfit.Custom; i++)
                if (only == null ? Rig.Fours(Resources.Load<GameObject>("Models/Island" + (Outfit)i).transform)
                    : string.Equals(only, ((Outfit)i).ToString(), StringComparison.OrdinalIgnoreCase))
                    bodies.Add((Outfit)i);
            if (bodies.Count == 0)
                throw new ArgumentException("No body to photograph");
            var panel = game.Kit.safe.parent;
            const float dt = 1f / Rules.Rate, fast = Rules.RunSpeed / Rules.Speed;
            foreach (var realm in new[] { Realm.Forest, Realm.Reef })
            {
                panel.style.display = DisplayStyle.Flex;
                game.Home.Begin();
                game.Dialogs.Travel(realm);
                yield return new WaitUntil(() => game.ScreenPage == Page.Play);
                for (int i = 0; i < 5; i++) yield return null;
                game.Hud.Map();
                yield return null;
                panel.style.display = DisplayStyle.None;
                var view = game.View;
                var floor = new Landscape(realm);
                Point place = realm == Realm.Forest ? Forest.Start : game.State.players[0].position;
                Vector3 at = floor.At(place);
                var model = view.actors[0];
                float clock = 9, facing = 90;
                bool play = false;
                Gear held = Gear.Sword;

                void Step(float speed, int count = 1, float jump = 0)
                {
                    for (int i = 0; i < count; i++)
                    {
                        model.Show(at, facing, speed, true, dt, jumpTick: jump, gear: held);
                        clock += dt;
                    }
                }
                IEnumerator Snap(string name)
                {
                    foreach (var actor in view.actors)
                        if (actor != model) actor.root.gameObject.SetActive(false);
                    Vector3 eye, look = at + Vector3.up * .62f;
                    if (play)
                    {
                        for (int i = 0; i < 24; i++)
                            view.camera.Follow(at, 0, model.Sprint, 0, true, .5f, 99);
                        eye = view.camera.Camera.transform.position;
                    }
                    else
                    {
                        eye = at + new Vector3(0, 1.05f, -4.6f);
                        view.camera.Camera.fieldOfView = 34;
                        view.camera.Pose(eye, Quaternion.LookRotation(look - eye), look);
                    }
                    view.Compose(game.State, clock, eye, look, false);
                    yield return Frame(name);
                }
                void Stand(Outfit body, float angle, Design design = default)
                {
                    facing = angle;
                    held = Gear.Sword;
                    model.ResetPose(place, angle, design.Valid ? Outfit.Custom : body, design);
                }

                foreach (var body in bodies)
                {
                    string tag = body + "-";
                    if (realm == Realm.Reef)
                    {
                        play = false;
                        Stand(body, 90);
                        Step(0, 24);
                        yield return Snap(tag + "k-float");
                        Step(1, 30);
                        for (int i = 0; i < 3; i++)
                        {
                            yield return Snap(tag + "k-swim-" + i);
                            Step(1, 4);
                        }
                        play = true;
                        Stand(body, 0);
                        Step(1, 30);
                        yield return Snap(tag + "k-swim-play");
                        continue;
                    }
                    play = false;
                    Stand(body, 90);
                    Step(0, 24);
                    yield return Snap(tag + "a-idle");
                    Step(1, 30);
                    for (int i = 0; i < 4; i++)
                    {
                        yield return Snap(tag + "b-walk-" + i);
                        Step(1, 3);
                    }
                    Step(fast, 20);
                    for (int i = 0; i < 4; i++)
                    {
                        yield return Snap(tag + "c-run-" + i);
                        Step(fast, 2);
                    }
                    Stand(body, 90);
                    Step(1, 30);
                    model.React(Cue.Jump, Gear.Sword);
                    int shot = 0;
                    for (int t = 1; t <= Rules.JumpTicks; t++)
                    {
                        Step(1, 1, t);
                        if (t == 3 || t == 7 || t == 10 || t == 14 || t == 18)
                            yield return Snap(tag + "d-jump-" + shot++);
                    }
                    model.React(Cue.Land, Gear.Sword);
                    Step(1, 2);
                    yield return Snap(tag + "d-jump-" + shot);

                    play = true;
                    Stand(body, 0);
                    Step(0, 20);
                    yield return Snap(tag + "e-play-idle");
                    Step(1, 31);
                    yield return Snap(tag + "e-play-walk");
                    Step(fast, 21);
                    yield return Snap(tag + "e-play-run");
                    Stand(body, 0);
                    Step(1, 30);
                    model.React(Cue.Jump, Gear.Sword);
                    Step(1, 1, 10);
                    yield return Snap(tag + "e-play-jump");
                    // Turning: the body banks while the play camera stays put.
                    Stand(body, 0);
                    Step(1, 30);
                    facing = 70;
                    Step(1, 3);
                    yield return Snap(tag + "e-play-turn");

                    play = false;
                    Stand(body, 142);
                    Step(0, 20);
                    yield return Snap(tag + "f-front");
                    Stand(body, 38);
                    Step(0, 20);
                    yield return Snap(tag + "f-back");
                    Stand(body, 142);
                    Step(0, 10);
                    model.React(Cue.Swing, Gear.Sword);
                    Step(0, 4);
                    yield return Snap(tag + "g-sword");
                    Stand(body, 118);
                    Step(0, 10);
                    model.React(Cue.Swing, Gear.Hammer);
                    Step(0, 5);
                    yield return Snap(tag + "g-hammer");
                    foreach (var gear in new[] { Gear.Bow, Gear.Bazooka })
                    {
                        Stand(body, 118);
                        held = gear;
                        Step(0, 12);
                        yield return Snap(tag + "h-" + gear);
                    }
                    held = Gear.Wand;
                    Step(1, 30);
                    yield return Snap(tag + "h-Wand-walk");

                    var looks = new[]
                    {
                        new Design { version = 1, body = body, hat = Hat.Crown, back = Back.Cape, glasses = Eyewear.Glasses, garment = Garment.Skirt },
                        new Design { version = 1, body = body, hat = Hat.Wizard, back = Back.Butterfly, pattern = Pattern.Stars, tailCount = 3, coat = 0x7d5fd0, belly = 0xfff1c9 },
                        new Design { version = 1, body = body, hat = Hat.Space, back = Back.Jetpack, glasses = Eyewear.Mask, aura = Aura.Stardust },
                        new Design { version = 1, body = body, hat = Hat.Antlers, back = Back.Pack, garment = Garment.Tutu, pattern = Pattern.Stripes, coat = 0x3fa9c9 }
                    };
                    for (int i = 0; i < looks.Length; i++)
                    {
                        Stand(body, i % 2 == 0 ? 128 : 52, looks[i]);
                        Step(0, 20);
                        yield return Snap(tag + "i-look-" + i);
                        Stand(body, 90, looks[i]);
                        Step(1, 31 + i);
                        yield return Snap(tag + "j-look-walk-" + i);
                    }
                }
                foreach (var actor in view.actors) actor.root.gameObject.SetActive(false);
                panel.style.display = DisplayStyle.Flex;
                game.Dialogs.Navigate(Page.Confirm);
                game.Dialogs.Navigate(Page.Home);
                yield return null;
                yield return null;
            }
            Debug.Log("ISLAND_GAITS_PASSED");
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
