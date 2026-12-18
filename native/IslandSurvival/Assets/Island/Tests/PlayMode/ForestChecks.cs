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

        [Test]
        public void DistantTrunksAndCrownsUseFewerTrianglesInTheSameMesh()
        {
            var trees = game.View.scene.GetComponentsInChildren<MeshFilter>(true).Select(f => f.sharedMesh)
                .Where(m => m && (m.name == "Chestnut" || m.name == "Leaf canopy" || m.name == "Coral blossoms")).ToArray();
            int trunks = trees.Count(m => m.name == "Chestnut");
            Assert.That(trunks, Is.GreaterThan(100));
            Assert.That(trees.Length, Is.EqualTo(2 * trunks));
            Assert.That(trees.Count(m => m.name != "Chestnut" && m.lodCount == 2), Is.GreaterThan(0));
            foreach (var mesh in trees)
            {
                // A crown made only of full-length two-column fans already
                // has the minimum mesh that preserves the bend in each leaf.
                if (mesh.lodCount == 1)
                {
                    Assert.That(mesh.name, Is.EqualTo("Leaf canopy"));
                    Assert.That(mesh.GetIndexCount(0), Is.GreaterThan(0));
                    Assert.That(mesh.GetIndexCount(0) % 12, Is.Zero);
                    continue;
                }
                Assert.That(mesh.lodCount, Is.EqualTo(2), mesh.name);
                var near = mesh.GetLod(0, 0);
                var far = mesh.GetLod(0, 1);
                Assert.That(near.indexStart, Is.Zero);
                Assert.That(far.indexStart, Is.EqualTo(near.indexCount));
                Assert.That(far.indexCount, Is.InRange(3u, near.indexCount - 3u));
                Assert.That(far.indexCount % 3, Is.Zero);
                // The one-argument overload only reports level zero.
                Assert.That(near.indexCount, Is.EqualTo(mesh.GetIndexCount(0)));
                Assert.That(far.indexCount, Is.EqualTo(mesh.GetIndexCount(0, 1)));
                Assert.That(far.indexStart + far.indexCount, Is.EqualTo(mesh.GetIndexCount(0, -1)));
            }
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
        public void WardrobeAdditionsPreservePreviousSelections()
        {
            Assert.That(LocalProfile.ReadLook("", 10), Is.EqualTo(Outfit.Custom));
            Assert.That(LocalProfile.ReadLook("", 1), Is.EqualTo(Outfit.Fox));
            Assert.That(LocalProfile.ReadLook("", 9), Is.EqualTo(Outfit.Explorer));
            Assert.That(LocalProfile.ReadLook("Capybara", 10), Is.EqualTo(Outfit.Capybara));
            Assert.That(LocalProfile.ReadLook("Penguin", 1), Is.EqualTo(Outfit.Penguin));
            Assert.That(LocalProfile.ReadLook("Custom", 0), Is.EqualTo(Outfit.Custom));
            Assert.That(LocalProfile.ReadLook("420", 1), Is.EqualTo(Outfit.Dragon));
        }

        [Test]
        public void LocalAlbumRetainsSixValidatedDesignsWithoutFreeText()
        {
            using var local = new LocalProfile(true);
            var styles = Cast.Select((body, index) => new Design
            {
                version = 1, body = body, coat = 0x3388ff, pattern = Pattern.Hearts,
                garment = Garment.Skirt, variation = index
            }).ToArray();
            foreach (var style in styles) local.Keep(style);
            local.Keep(styles[7]);
            local.Keep(default);
            local.Store("never copied", Outfit.Custom, false);
            var json = local.EncodeDesigns();
            StringAssert.DoesNotContain("never copied", json);
            using var restored = new LocalProfile(true);
            restored.RestoreDesigns(json);
            Assert.That(restored.Designs.Count, Is.EqualTo(6));
            CollectionAssert.AreEqual(new[] { 7, 11, 10, 9, 8, 6 }, restored.Designs.Select(d => d.variation));
            Assert.That(restored.Latest.Equals(styles[7]), Is.True);
            restored.RestoreDesigns("broken");
            Assert.That(restored.Latest.Equals(styles[7]), Is.True);
            restored.RestoreDesigns("{\"items\":[{\"version\":1,\"body\":420}]}");
            Assert.That(restored.Designs, Is.Empty);
            restored.Store("", Outfit.Custom, false);
            Assert.That(restored.Look, Is.EqualTo(Outfit.Dragon));
        }

        [Test]
        public void AlbumRemovalPersistsOnlyTheChosenVersionAndFallsBackAfterTheLast()
        {
            using var local = new LocalProfile(true);
            var cat = new Design { version = 1, body = Outfit.Cat, hat = Hat.Crown };
            var twin = cat;
            twin.antennae = Sketch.Curl;
            var bunny = new Design { version = 1, body = Outfit.Bunny };
            local.Keep(cat);
            local.Keep(twin);
            local.Keep(bunny);
            local.Store("test", Outfit.Custom, true);
            local.Mute();
            Assert.That(local.RemoveDesign(twin), Is.True);
            Assert.That(local.RemoveDesign(twin), Is.False);
            Assert.That(local.RemoveDesign(default), Is.False);
            using var restored = new LocalProfile(true);
            restored.RestoreDesigns(local.EncodeDesigns());
            CollectionAssert.AreEqual(new[] { bunny, cat }, restored.Designs);
            Assert.That(local.RemoveDesign(bunny), Is.True);
            Assert.That(local.Latest.Equals(cat), Is.True);
            Assert.That(local.Look, Is.EqualTo(Outfit.Custom));
            Assert.That(local.RemoveDesign(cat), Is.True);
            restored.RestoreDesigns(local.EncodeDesigns());
            Assert.That(restored.Designs, Is.Empty);
            Assert.That(local.Look, Is.EqualTo(Outfit.Dragon));
            Assert.That(local.Name, Is.EqualTo("test"));
            Assert.That(local.Fox, Is.True);
            Assert.That(local.Sound, Is.False);
            local.Keep(cat);
            local.Store("test", Outfit.Fox, true);
            Assert.That(local.RemoveDesign(cat), Is.True);
            Assert.That(local.Look, Is.EqualTo(Outfit.Fox));
        }

        [UnityTest]
        public IEnumerator ChangingDesignReleasesPiecesAndRestoresTheStockColors()
        {
            var actor = game.View.actors[0];
            var body = actor.skin.sharedMaterial;
            game.Home.Create();
            game.Studio.Propose("נסיכה בשמלה ורודה ושיער סגול עם כנפי פרפר");
            yield return null;
            var style = game.Studio.Preview;
            Assert.That(style.garment, Is.EqualTo(Garment.Dress));
            Assert.That(style.back, Is.EqualTo(Back.Butterfly));
            Assert.That(actor.Costume, Is.EqualTo(Outfit.Custom));
            Assert.That(body.GetVector("_DyeCoat").w, Is.EqualTo(1));
            var pieces = actor.root.GetComponentsInChildren<MeshFilter>().Where(f =>
                f.name == "Pleats" || f.name == "Headpiece" || f.name == "Butterfly").ToArray();
            Assert.That(pieces.Length, Is.EqualTo(4));
            var meshes = pieces.Select(m => m.sharedMesh).ToArray();
            game.Studio.Back();
            yield return null;
            yield return null;
            Assert.That(actor.Costume, Is.EqualTo(Outfit.Dragon));
            Assert.That(body.GetVector("_DyeCoat"), Is.EqualTo(Vector4.zero));
            Assert.That(pieces.All(part => !part) && meshes.All(mesh => !mesh), Is.True);
        }

        [UnityTest]
        public IEnumerator ANewWorldChangesMusicAndReleasesThePreviousLandscape()
        {
            var music = game.GetComponents<AudioSource>().Single(source => source.loop);
            foreach (var realm in new[] { Realm.Reef, Realm.City, Realm.Forest })
            {
                var scene = game.View.scene;
                var melody = music.clip;
                game.Home.Begin();
                game.Dialogs.Travel(realm);
                Assert.That(game.ScreenPage, Is.EqualTo(Page.Loading));
                for (int frame = 0; frame < 12 && game.ScreenPage == Page.Loading; frame++)
                    yield return null;
                yield return null;
                Assert.That(scene == null, Is.True);
                Assert.That(game.View.Realm, Is.EqualTo(realm));
                Assert.That(game.State.realm, Is.EqualTo(realm));
                Assert.That(game.View.water != null, Is.EqualTo(realm == Realm.Forest));
                Assert.That(music.clip, Is.Not.EqualTo(melody));
                Assert.That(music.mute, Is.True);
                game.Hud.Pause();
                game.Dialogs.Navigate(Page.Confirm);
                game.Dialogs.Navigate(Page.Home);
            }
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
            game.Dialogs.Travel(Island.Simulation.Realm.Forest);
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

        static readonly Outfit[] Cast = Enumerable.Range(0, (int)Outfit.Custom).Select(i => (Outfit)i).ToArray();

        [Test]
        public void TheJumpLiftsEveryCostumeAndLeavesTheShadowOnTheTrail()
        {
            var actor = game.View.actors[0];
            var shadow = actor.root.Find("Soft shadow");
            var knee = actor.skin.bones.Single(b => b.name == "ShinL");
            var wing = actor.skin.bones.Single(b => b.name == "WingR");
            var contact = shadow.GetComponent<MeshRenderer>().sharedMaterial;
            foreach (var costume in Cast)
            {
                actor.Wear(costume);
                for (int tick = 0; tick <= Rules.JumpTicks; tick++)
                {
                    actor.Show(Vector3.zero, 0, 0, true, 1f / Rules.Rate, jumpTick: tick);
                    Assert.That(actor.Position.y, Is.EqualTo(Rules.Elevation(tick)).Within(.001f));
                    Assert.That(shadow.position.y, Is.EqualTo(.026f).Within(.001f));
                    if (tick == Rules.JumpTicks / 2)
                    {
                        Assert.That(Quaternion.Angle(knee.localRotation, Quaternion.identity), Is.GreaterThan(70));
                        Assert.That(Quaternion.Angle(wing.localRotation, Quaternion.identity), Is.GreaterThan(17));
                        Assert.That(contact.GetVector("_LeftFoot").z, Is.Zero);
                        Assert.That(contact.GetVector("_RightFoot").z, Is.Zero);
                    }
                }
                Assert.That(Quaternion.Angle(knee.localRotation, Quaternion.identity), Is.LessThan(5), "straighten on landing");
                Assert.That(contact.GetVector("_LeftFoot").z, Is.GreaterThan(.8f));
                Assert.That(contact.GetVector("_RightFoot").z, Is.GreaterThan(.8f));
            }
        }

        [Test]
        public void SketchFollowsTheHeadAndJumpLightsOnlyTheRequestedTips()
        {
            var view = game.View;
            var actor = view.actors[0];
            var hood = actor.skin.bones.Single(b => b.name == "Hood");
            var tail = actor.skin.bones.Single(b => b.name == "Tail");
            Assert.That(view.actors.Length, Is.EqualTo(Rules.Slots));
            var d = new Design { version = 1, body = Outfit.Bunny, antennae = Sketch.Curl,
                tailCount = 3, tailLight = TailLight.Middle };
            actor.Wear(Outfit.Custom, d);
            actor.Show(Vector3.zero, 0, 0, true, 0);
            var stem = hood.Find("Drawn antennae").GetComponent<MeshFilter>().sharedMesh;
            var idle = stem.vertices;
            var light = tail.parent.Find("Jump lights");
            Assert.That(light.gameObject.activeSelf, Is.False);
            Assert.That(tail.localScale.x, Is.LessThan(.01f));
            actor.Show(Vector3.zero, 0, 0, true, 0, jumpTick: Rules.JumpTicks / 2);
            var lit = light.GetComponent<MeshFilter>().sharedMesh.normals;
            Assert.That(light.gameObject.activeSelf, Is.True);
            Assert.That(lit[0].z, Is.Zero);
            Assert.That(lit[4].z, Is.GreaterThan(.24f));
            Assert.That(lit[8].z, Is.Zero);
            var air = stem.vertices;
            Assert.That((air[0] - idle[0]).magnitude, Is.LessThan(.01f), "attached at the root");
            Assert.That((air[air.Length - 1] - idle[idle.Length - 1]).magnitude, Is.GreaterThan(.05f), "tips flex");
            d.antennae = Sketch.Trace(new Point[] { default, new Point(.5f, .9f), new Point(.3f, .93f) });
            actor.Wear(Outfit.Custom, d);
            Assert.AreSame(stem, hood.Find("Drawn antennae").GetComponent<MeshFilter>().sharedMesh);
            actor.React(Cue.Land, Gear.Sword);
            actor.Show(Vector3.zero, 0, 0, true, .07f);
            Assert.That(light.gameObject.activeSelf, Is.False);
            actor.Wear(Outfit.Dragon);
            Assert.That(tail.localScale, Is.EqualTo(Vector3.one));
            Assert.That(hood.Find("Drawn antennae").gameObject.activeSelf, Is.False);
        }

        [Test]
        public void ReturningToIdleDuringAJumpRestoresBothFeet()
        {
            var actor = game.View.actors[0];
            actor.Show(Vector3.zero, 0, 1, true, .15f, jumpTick: Rules.JumpTicks / 2);
            actor.root.gameObject.SetActive(false);
            actor.ResetPose(Island.Simulation.Forest.Start, 0, Outfit.Fox);
            actor.Show(Vector3.zero, 0, 0, true, 0);
            foreach (string name in new[] { "ThighL", "ThighR", "ShinL", "ShinR", "FootL", "FootR" })
            {
                var bone = actor.skin.bones.Single(b => b.name == name);
                Assert.That(Quaternion.Angle(bone.localRotation, Quaternion.identity), Is.LessThan(1), name);
            }
        }

        [Test]
        public void WaterKeepsTheFootfallsWhenSwitchingReflectionModes()
        {
            var camera = game.View.camera;
            var water = game.View.water;
            Assert.IsTrue(water.HasPanoramas);
            var root = game.View.scene.Find("Turquoise lagoon");
            var material = root.GetChild(0).GetComponent<MeshRenderer>().sharedMaterial;
            Assert.IsTrue(material.IsKeywordEnabled("RIVER_PANORAMAS"));
            camera.Pose(new Vector3(-8,.61f,-8.5f),Quaternion.LookRotation(Vector3.right),Vector3.zero);
            water.UseLive(true);
            water.Frame();
            var mirror = game.View.scene.Find("Water reflection").GetComponent<Camera>();
            Assert.IsTrue(mirror.enabled && material.IsKeywordEnabled("RIVER_LIVE"));
            Assert.That(mirror.cullingMask & (1 << Island.World.Lagoon.Layer),Is.Zero);
            Assert.That(mirror.cullingMask & (1 << Island.World.Meadow.DetailLayer),Is.Zero);
            Assert.AreSame(mirror.targetTexture,material.GetTexture("_MirrorImage"));
            Assert.That(mirror.transform.position.y,
                Is.EqualTo(2*Island.World.Surface.SeaLevel - .61f).Within(.001f));

            var start = new Vector3(-.98f,2.46f,3.75f - Island.Simulation.Forest.Radius);
            camera.Camera.fieldOfView = 50;
            camera.Pose(start,Quaternion.Euler(11,7,0),Vector3.zero);
            water.Frame();
            Assert.IsFalse(mirror.enabled);
            camera.Pose(start,Quaternion.Euler(11,180,0),Vector3.zero);
            water.Frame();
            Assert.IsTrue(mirror.enabled);

            var p = new Vector3(5,0,-8);
            water.Advance(4);
            water.Contact(p,1);
            water.UseLive(false);
            water.Advance(4.3f);
            Assert.IsFalse(mirror.enabled || material.IsKeywordEnabled("RIVER_LIVE"));
            Assert.That(material.GetFloat("_RingTime"), Is.EqualTo(4.3f));
            Assert.IsTrue(material.IsKeywordEnabled("RIVER_PANORAMAS"));
            water.Advance(6);
            Assert.That(material.GetFloat("_RingTime"), Is.LessThan(0));
            water.Contact(p,1);
            water.Reset();
            Assert.That(material.GetFloat("_RingTime"), Is.LessThan(0));
        }

        [Test]
        public void EveryCostumeBlinksAndReopensItsEyes()
        {
            var actor = game.View.actors[0];
            foreach (var costume in Cast)
            {
                actor.Wear(costume);
                var mesh = actor.skin.sharedMesh;
                Assert.That(mesh.blendShapeCount, Is.EqualTo(1));
                float full = mesh.GetBlendShapeFrameWeight(0, 0);
                Assert.That(full, Is.GreaterThan(0));
                bool closed = false;
                for (int frame = 0; frame < 8 * 60; frame++)
                {
                    actor.Show(Vector3.zero, 0, 0, true, 1f / 60);
                    float blink = actor.skin.GetBlendShapeWeight(0) / full;
                    if (blink > .99f) closed = true;
                    if (closed && blink == 0) break;
                }
                Assert.That(closed, Is.True, costume.ToString());
                Assert.That(actor.skin.GetBlendShapeWeight(0), Is.Zero);
            }
        }

        [Test]
        public void AllCostumesAnimateOnTheSameFeetAndTail()
        {
            var actor = game.View.actors[0];
            var joints = actor.skin.bones;
            var foot = joints.Single(b => b.name == "FootL");
            var tip = joints.Single(b => b.name == "Tip");
            var wing = joints.Single(b => b.name == "WingR");
            var snapshot = new Mesh();
            try
            {
                foreach (var costume in Cast.Append(Outfit.Dragon))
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
