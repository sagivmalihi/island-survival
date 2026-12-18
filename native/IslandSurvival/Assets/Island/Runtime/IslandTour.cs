#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.IO;
using Island.Simulation;
using Island.UI;
using UnityEngine;
using UnityEngine.UIElements;
using Object = UnityEngine.Object;

namespace Island
{
    // Fixed-step movie from the same player that handles interactive input.
    // Encode frames offline so disk speed never determines the motion.
    internal sealed partial class WorldPhotography
    {
        public IEnumerator Tour()
        {
            Application.logMessageReceived += Fail;
            game.ReviewDelta = 1f / 30;
            var panel = game.Kit.safe.parent;
            int frame = 0;
            var folder = Path.Combine(dir, "frames");
            Directory.CreateDirectory(folder);
            yield return null;
            yield return null;

            IEnumerator Shoot(int count, Action<int> move = null)
            {
                for (int i = 0; i < count; i++)
                {
                    move?.Invoke(i);
                    yield return null;
                    yield return end;
                    var image = ScreenCapture.CaptureScreenshotAsTexture();
                    File.WriteAllBytes(Path.Combine(folder, (frame++).ToString("D4") + ".jpg"), image.EncodeToJPG(96));
                    Object.Destroy(image);
                }
            }

            void Score()
            {
                var clip = game.GetComponent<AudioSource>().clip;
                var notes = new float[clip.samples * clip.channels];
                clip.GetData(notes, 0);
                using var output = new BinaryWriter(File.Create(Path.Combine(dir, game.State.realm + ".f32le")));
                foreach (float note in notes) output.Write(note);
                Debug.Log($"ISLAND_SCORE {game.State.realm} begins at frame {frame}");
            }

            IEnumerator Play(Realm realm)
            {
                game.Home.Begin();
                if (realm == Realm.Reef) yield return Shoot(45);
                game.Dialogs.Travel(realm);
                yield return new WaitUntil(() => game.ScreenPage == Page.Play);
                Score();
                yield return Shoot(93, i =>
                {
                    game.Hud.Move(Vector2.up);
                    game.Hud.Sprint(i > 11 && i < 78);
                    game.Hud.Jump(i == (realm == Realm.Reef ? 35 : 22));
                    game.Hud.Strike(i >= 72);
                });
                game.Hud.Map();
                panel.style.display = DisplayStyle.None;
                foreach (var actor in game.View.actors)
                    actor.root.gameObject.SetActive(false);
            }

            IEnumerator Glide(int count, Vector3 from, Vector3 to, Vector3 target, float fov, float clock)
            {
                var view = game.View;
                return Shoot(count, i =>
                {
                    float t = (float)i / (count - 1);
                    var eye = Vector3.Lerp(from, to, t);
                    view.camera.Camera.fieldOfView = fov;
                    view.camera.Pose(eye, Quaternion.LookRotation(target - eye), target);
                    view.Compose(game.State, clock + i / 30f, eye, eye, false);
                    Shader.SetGlobalVector("_IslandEye", eye + Vector3.up * .25f);
                });
            }

            void Return()
            {
                game.View.scene.Find("Finds").gameObject.SetActive(true);
                panel.style.display = DisplayStyle.Flex;
                game.Dialogs.Navigate(Page.Confirm);
                game.Dialogs.Navigate(Page.Home);
            }

            Score();
            yield return Shoot(22);
            game.Home.Browse();
            yield return Shoot(38);
            game.Dialogs.Navigate(Page.Studio);
            string phrase = Hebrew.Ideas[0];
            yield return Shoot(147, i =>
            {
                if (i >= 7 && i < 7 + phrase.Length * 2 && i % 2 == 1)
                    game.Studio.Propose(phrase.Substring(0, (i - 7) / 2 + 1));
                if (i > 95 && i <= 139)
                    game.Studio.Turn(360f / 44);
            });
            game.Studio.Keep(game.Studio.Preview);

            yield return Play(Realm.Reef);
            yield return Glide(93, new Vector3(-1.6f, 1.4f, -25.1f), new Vector3(.3f, 2.2f, -20.6f),
                new Vector3(1, 2.5f, -15), 56, 5.15f);
            yield return Glide(57, new Vector3(22, 1.4f, -3.6f), new Vector3(23.7f, 1.8f, -2),
                new Vector3(22, 1.3f, 4), 57, 5.75f);
            Return();
            game.Home.Create();
            game.Studio.Propose(Hebrew.Ideas[1]);
            yield return Shoot(60);
            game.Studio.Keep(game.Studio.Preview);

            yield return Play(Realm.City);
            yield return Glide(80, new Vector3(-.3f, 1.55f, -18.3f), new Vector3(1.5f, 2.71f, -11.6f),
                new Vector3(0, 4.4f, 4), 60, 5.2f);
            yield return Glide(82, new Vector3(-1.5f, 1.85f, 8.5f), new Vector3(-3.2f, 1.46f, 11.7f),
                new Vector3(4, 2.22f, 14), 57, 7.9f);
            Return();
            game.Home.Create();
            game.Studio.Propose("קפיברה");
            game.Studio.Keep(game.Studio.Preview);
            yield return Shoot(60);
            Debug.Log($"ISLAND_TOUR_PASSED {frame} frames");
            Application.Quit(0);
        }
    }
}
#endif
