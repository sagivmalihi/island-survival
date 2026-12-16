using System.Collections;
using System.IO;
using System.Linq;
using Island.Simulation;
using Island.UI;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;
using UnityEngine.UIElements;

namespace Island.Tests
{
    public class ForestChecks
    {
        IslandGame game;

        [UnitySetUp]
        public IEnumerator Forest()
        {
            yield return SceneManager.LoadSceneAsync("Forest");
            yield return null;
            game = Object.FindAnyObjectByType<IslandGame>();
            Assert.That(game.ScreenPage, Is.EqualTo(Page.Home));
        }

        [UnityTest]
        public IEnumerator ShutterNeedsALivePreview()
        {
            game.Home.Camera();
            var button = game.Kit.safe.Q<VisualElement>("Shutter");
            Assert.That(button.enabledSelf, Is.False);
            yield return null;
            Assert.That(button.enabledSelf, Is.True);
            game.Dialogs.Preview(null, Hebrew.Denied);
            Assert.That(button.enabledSelf, Is.False);
            game.Dialogs.Back();
            Assert.That(game.ScreenPage, Is.EqualTo(Page.Home));
        }

        [Test]
        public void LosingFocusClosesTheCameraAndDiscardsUncapturedFrames()
        {
            game.Home.Camera();
            game.SendMessage("OnApplicationFocus", false);
            Assert.That(game.ScreenPage, Is.EqualTo(Page.Home));
            game.Home.Camera();
            game.SendMessage("OnApplicationPause", true);
            Assert.That(game.ScreenPage, Is.EqualTo(Page.Home));
            Assert.That(game.Kit.safe.Q<VisualElement>("Profile photo").style.display.value, Is.EqualTo(DisplayStyle.None));
        }

        [Test]
        public void ReviewBuildMakesTheMusicButKeepsBothChannelsQuiet()
        {
            var sources = game.GetComponents<AudioSource>();
            Assert.That(sources.Length, Is.EqualTo(2));
            Assert.That(sources.All(source => source.mute), Is.True);
            var tune = sources.Single(source => source.loop).clip;
            Assert.That(tune.length, Is.GreaterThan(30));
            var samples = new float[tune.samples * tune.channels];
            Assert.That(tune.GetData(samples, 0), Is.True);
            float peak = 0;
            foreach (var amplitude in samples)
                peak = Mathf.Max(peak, Mathf.Abs(amplitude));
            Assert.That(peak, Is.InRange(.1f, .99f));
        }

        [Test]
        public void CacheLoadsAndDeletesOnlyTheSyntheticImage()
        {
            string file = Path.Combine(Application.temporaryCachePath, System.Guid.NewGuid().ToString("N") + ".png");
            try
            {
                using (var local = new LocalProfile(true, file))
                {
                    var image = new Texture2D(240, 240);
                    image.SetPixels32(Enumerable.Repeat(new Color32(35, 120, 190, 255), 240 * 240).ToArray());
                    image.Apply();
                    Assert.That(local.SetPhoto(image), Is.True);
                }
                Assert.That(File.Exists(file), Is.True);
                using (var restored = new LocalProfile(true, file))
                {
                    Assert.That(restored.Photo.width, Is.EqualTo(240));
                    Assert.That(restored.Photo.height, Is.EqualTo(240));
                    Assert.That(restored.SetPhoto(null), Is.True);
                    Assert.That(restored.Photo == null, Is.True);
                    Assert.That(File.Exists(file), Is.False);
                }
                // A missing parent directory produces the same error path as unavailable storage.
                using (var missing = new LocalProfile(true, Path.Combine(file, "badge.png")))
                {
                    var image = new Texture2D(2, 2);
                    Assert.That(missing.SetPhoto(image), Is.False);
                    Assert.That(missing.Photo == null, Is.True);
                    Object.Destroy(image);
                }
            }
            finally { File.Delete(file); }
        }

        [UnityTest]
        public IEnumerator PauseDrainsTheStickAndBlocksSimTicks()
        {
            game.Home.Begin();
            var start = game.Player.position;
            game.Hud.Move(Vector2.up);
            for (int i = 0; i < 40 && game.State.tick < 4; i++)
                yield return null;
            Assert.That(game.Player.position.z, Is.GreaterThan(start.z));
            // The menu can open between a touch and the next simulation tick.
            game.Hud.Sprint(true);
            game.Hud.Jump(true);
            game.Hud.Pause();
            var position = game.Player.position;
            int tick = game.State.tick;
            for (int i = 0; i < 6; i++)
                yield return null;
            Assert.That(game.State.tick, Is.EqualTo(tick));
            game.Dialogs.Back();
            for (int i = 0; i < 40 && game.State.tick == tick; i++)
                yield return null;
            Assert.That(game.State.tick, Is.GreaterThan(tick));
            Assert.That(game.Player.position.z, Is.EqualTo(position.z));
            Assert.That(game.Player.jumpTick, Is.Zero);
            Assert.That(game.Player.jumpHeld, Is.False);
            tick = game.State.tick;
            game.Hud.Move(Vector2.up);
            for (int i = 0; i < 40 && game.Player.position.z == position.z; i++)
                yield return null;
            float speed = (game.Player.position.z - position.z) * Rules.Rate / (game.State.tick - tick);
            Assert.That(game.Player.position.z, Is.GreaterThan(position.z));
            Assert.That(speed, Is.EqualTo(Rules.Speed).Within(.01f));
        }

        [Test]
        public void TheJumpLiftsBothCostumesAndLeavesTheShadowOnTheTrail()
        {
            var actor = game.View.actors[0];
            var shadow = actor.root.Find("Soft shadow");
            var knee = actor.skin.bones.Single(b => b.name == "ShinL");
            foreach (var costume in new[] { Outfit.Dragon, Outfit.Fox })
            {
                actor.Wear(costume);
                for (int tick = 0; tick <= Rules.JumpTicks; tick++)
                {
                    actor.Show(Vector3.zero, 0, 0, true, 1f / Rules.Rate, jumpTick: tick);
                    Assert.That(actor.Position.y, Is.EqualTo(Rules.Elevation(tick)).Within(.001f));
                    Assert.That(shadow.position.y, Is.EqualTo(.026f).Within(.001f));
                    if (tick == Rules.JumpTicks / 2)
                        Assert.That(Quaternion.Angle(knee.localRotation, Quaternion.identity), Is.GreaterThan(70));
                }
                Assert.That(Quaternion.Angle(knee.localRotation, Quaternion.identity), Is.LessThan(5), "straighten on landing");
            }
        }

        [Test]
        public void BothCostumesAnimateOnTheSameFeetAndTail()
        {
            var actor = game.View.actors[0];
            var joints = actor.skin.bones;
            var foot = joints.Single(b => b.name == "FootL");
            var tip = joints.Single(b => b.name == "Tip");
            var wing = joints.Single(b => b.name == "WingR");
            var snapshot = new Mesh();
            try
            {
                foreach (var costume in new[] { Outfit.Dragon, Outfit.Fox, Outfit.Dragon })
                {
                    actor.Wear(costume);
                    CollectionAssert.AreEqual(joints, actor.skin.bones);
                    Assert.That(actor.skin.sharedMesh.subMeshCount, Is.EqualTo(1));
                    Vector3 left = foot.position, tail = tip.position;
                    Quaternion sail = wing.localRotation;
                    float stride = 0, swing = 0, flap = 0;
                    for (int i = 0; i < 60; i++)
                    {
                        actor.Show(Vector3.zero, 0, 1, true, 1f / 60);
                        if (i == 12)
                        {
                            left = foot.position;
                            tail = tip.position;
                            sail = wing.localRotation;
                        }
                        if (i <= 12)
                            continue;
                        stride = Mathf.Max(stride, Vector3.Distance(foot.position, left));
                        swing = Mathf.Max(swing, Vector3.Distance(tip.position, tail));
                        flap = Mathf.Max(flap, Quaternion.Angle(wing.localRotation, sail));
                        actor.skin.BakeMesh(snapshot);
                        snapshot.RecalculateBounds();
                        var bounds = snapshot.bounds;
                        Assert.That(bounds.min.y, Is.InRange(-.16f, .34f), "sole height");
                        Assert.That(bounds.max.y, Is.InRange(1.12f, 2.1f), "costume height");
                        Assert.That(bounds.size.x, Is.InRange(.52f, 2.35f), "silhouette width");
                    }
                    Assert.That(stride, Is.GreaterThan(.05f), "feet move");
                    Assert.That(swing, Is.GreaterThan(.02f), "tip moves");
                    Assert.That(flap, Is.GreaterThan(1f), "wings move");
                }
            }
            finally { Object.Destroy(snapshot); }
        }
    }
}
