using System.Collections;
using System.Collections.Generic;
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
        static readonly string[] Feet = { "_LeftFoot", "_RightFoot" }, Paws = { "_LeftFoot", "_RightFoot", "_LeftPaw", "_RightPaw" };

        // A joint of the live model. A replaced model is only destroyed at the
        // end of the frame, so never search the whole actor.
        static Transform Joint(Island.Art.Actor actor, string name)
        {
            var model = actor.skin.transform;
            while (model.parent != actor.root)
                model = model.parent;
            return Island.Art.Rig.Joint(model, name);
        }

        // The runtime tells a four-legged body by its joints, never by species.
        static bool Fours(Island.Art.Actor actor) => Joint(actor, "Saddle");
        static bool Beast(Outfit body) => Island.Art.Rig.Fours(Resources.Load<GameObject>("Models/Island" + body).transform);
        static bool Gallops(Outfit body) => Resources.LoadAll<AnimationClip>("Models/Island" + body).Any(c => c.name == "Gallop");

        [Test]
        public void TheJumpLiftsEveryCostumeAndLeavesTheShadowOnTheTrail()
        {
            var actor = game.View.actors[0];
            var shadow = actor.root.Find("Soft shadow");
            var contact = shadow.GetComponent<MeshRenderer>().sharedMaterial;
            foreach (var costume in Cast)
            {
                actor.Wear(costume);
                bool fours = Fours(actor);
                var knee = Joint(actor, "ShinL");
                var wing = Joint(actor, "WingR");
                var legs = new[] { "ThighL", "ShinL", "ArmL", fours ? "ForeL" : "ArmR" }.Select(n => Joint(actor, n)).ToArray();
                var rest = new Quaternion[legs.Length];
                var soles = fours ? Paws : Feet;
                for (int tick = 0; tick <= Rules.JumpTicks; tick++)
                {
                    actor.Show(Vector3.zero, 0, 0, true, 1f / Rules.Rate, jumpTick: tick);
                    Assert.That(actor.Position.y, Is.EqualTo(Rules.Elevation(tick)).Within(.001f));
                    Assert.That(shadow.position.y, Is.EqualTo(.026f).Within(.001f));
                    if (tick == 0)
                        for (int i = 0; i < legs.Length; i++)
                            rest[i] = legs[i].localRotation;
                    if (tick == Rules.JumpTicks / 2)
                    {
                        if (fours)
                        {
                            // The leap clip tucks the legs at the top.
                            float bend = legs.Select((leg, i) => Quaternion.Angle(leg.localRotation, rest[i])).Sum();
                            Assert.That(bend, Is.GreaterThan(40), costume + " leaps");
                        }
                        else
                        {
                            Assert.That(Quaternion.Angle(knee.localRotation, Quaternion.identity), Is.GreaterThan(70));
                            Assert.That(Quaternion.Angle(wing.localRotation, Quaternion.identity), Is.GreaterThan(17));
                        }
                        foreach (var sole in soles)
                            Assert.That(contact.GetVector(sole).z, Is.Zero, costume + sole);
                    }
                }
                if (!fours)
                    Assert.That(Quaternion.Angle(knee.localRotation, Quaternion.identity), Is.LessThan(5), "straighten on landing");
                foreach (var sole in soles)
                    Assert.That(contact.GetVector(sole).z, Is.GreaterThan(.8f), costume + sole + " lands");
                if (!fours)
                    foreach (var paw in new[] { "_LeftPaw", "_RightPaw" })
                        Assert.That(contact.GetVector(paw), Is.EqualTo(Vector4.zero), "two contacts on two feet");
            }
        }

        [Test]
        public void SketchFollowsTheHeadAndJumpLightsOnlyTheRequestedTips()
        {
            var view = game.View;
            var actor = view.actors[0];
            Assert.That(view.actors.Length, Is.EqualTo(Rules.Slots));
            var d = new Design { version = 1, body = Outfit.Bunny, antennae = Sketch.Curl,
                tailCount = 3, tailLight = TailLight.Middle };
            actor.Wear(Outfit.Custom, d);
            // A four-legged body wears them on its Crown and Rump sockets.
            bool fours = Fours(actor);
            var hood = Joint(actor, fours ? "Crown" : "Hood");
            var tail = Joint(actor, "Tail");
            var hips = fours ? Joint(actor, "Rump") : tail.parent;
            actor.Show(Vector3.zero, 0, 0, true, 0);
            var stem = hood.Find("Drawn antennae").GetComponent<MeshFilter>().sharedMesh;
            var idle = stem.vertices;
            var light = hips.Find("Jump lights");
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
            Assert.That(Joint(actor, "Tail").localScale, Is.EqualTo(Vector3.one));
            Assert.That(hood.Find("Drawn antennae").gameObject.activeSelf, Is.False);
            Assert.That(actor.root.GetComponentsInChildren<MeshFilter>().Any(f => f.name == "Drawn antennae"), Is.False);
        }

        [Test]
        public void ReturningToIdleDuringAJumpRestoresEveryFoot()
        {
            var actor = game.View.actors[0];
            var contact = actor.root.Find("Soft shadow").GetComponent<MeshRenderer>().sharedMaterial;
            // A knocked-out hunter comes back in another body while its root is
            // hidden. Dress an upright body and every four-legged one that way,
            // from another skeleton, from the other family and from itself.
            var beasts = Cast.Where(Beast).ToArray();
            Assert.That(beasts, Is.Not.Empty, "a four-legged body to test");
            foreach (var next in beasts.Prepend(Outfit.Robot))
                foreach (var first in new[] { Outfit.Robot, beasts[0], next })
                {
                    actor.ResetPose(Island.Simulation.Forest.Start, 0, first);
                    actor.Show(Vector3.zero, 0, 1, true, .15f, jumpTick: Rules.JumpTicks / 2);
                    actor.root.gameObject.SetActive(false);
                    actor.ResetPose(Island.Simulation.Forest.Start, 0, next);
                    actor.Show(Vector3.zero, 0, 0, true, 0);
                    string label = first + " to " + next + " ";
                    if (Fours(actor))
                    {
                        foreach (var sole in Paws)
                            Assert.That(contact.GetVector(sole).z, Is.GreaterThan(.8f), label + sole);
                        // A model dressed while hidden still plays: the head
                        // and tail follow-through may not pile up on a still pose.
                        var hood = Joint(actor, "Hood");
                        var before = hood.localRotation;
                        for (int i = 0; i < 40; i++)
                            actor.Show(Vector3.zero, 0, 0, true, 1f / 60);
                        Assert.That(Quaternion.Angle(before, hood.localRotation), Is.LessThan(25), label + "head");
                        var paw = Joint(actor, "PawL");
                        var rest = paw.position;
                        float moved = 0;
                        for (int i = 0; i < 30; i++)
                        {
                            actor.Show(Vector3.zero, 0, 1, true, 1f / 60);
                            moved = Mathf.Max(moved, Vector3.Distance(paw.position, rest));
                        }
                        Assert.That(moved, Is.GreaterThan(.05f), label + "walks");
                        continue;
                    }
                    foreach (string name in new[] { "ThighL", "ThighR", "ShinL", "ShinR", "FootL", "FootR" })
                    {
                        var bone = Joint(actor, name);
                        Assert.That(Quaternion.Angle(bone.localRotation, Quaternion.identity), Is.LessThan(1), label + name);
                    }
                }
        }

        // The six leg joints that no follow-through touches.
        static readonly string[] Limbs = { "ThighL", "ThighR", "ShinL", "ArmL", "ArmR", "ForeL" };

        static Quaternion[] Stance(Island.Art.Actor actor) => Limbs.Select(n => Joint(actor, n).localRotation).ToArray();

        // How far a stance is from the nearest one in a recorded gait, in degrees over the six joints.
        static float Apart(Quaternion[] stance, List<Quaternion[]> gait) =>
            gait.Min(other => stance.Select((q, i) => Quaternion.Angle(q, other[i])).Sum());

        [UnityTest]
        public IEnumerator FourLegsGallopOnLandAndSwimInTheReef()
        {
            var beasts = Cast.Where(Beast).ToArray();
            Assert.That(beasts, Is.Not.Empty, "a four-legged body to test");
            var actor = game.View.actors[0];
            var walks = new Dictionary<Outfit, List<Quaternion[]>>();
            foreach (var body in beasts)
            {
                actor.ResetPose(Island.Simulation.Forest.Start, 0, body);
                var at = actor.Position;
                var walk = new List<Quaternion[]>();
                for (int i = 0; i < 90; i++)
                {
                    actor.Show(at, 0, 1, true, 1f / 120);
                    if (i >= 20) walk.Add(Stance(actor));
                }
                walks[body] = walk;
                Assert.That(walk.Skip(1).Max(w => Apart(w, new List<Quaternion[]> { walk[0] })), Is.GreaterThan(20), body + " walks");
                if (!Gallops(body))
                    continue;
                // A sprint is another gait, not the walk played faster.
                float run = 0;
                for (int i = 0; i < 90; i++)
                {
                    actor.Show(at, 0, Rules.RunSpeed / Rules.Speed, true, 1f / 120);
                    if (i >= 50) run += Apart(Stance(actor), walk) / 40;
                }
                Assert.That(actor.Sprint, Is.GreaterThan(.95f), body + " sprints");
                Assert.That(run, Is.GreaterThan(12), body + " gallops");
            }

            game.Home.Begin();
            game.Dialogs.Travel(Realm.Reef);
            for (int frame = 0; frame < 12 && game.ScreenPage == Page.Loading; frame++)
                yield return null;
            yield return null;
            Assert.That(game.View.Realm, Is.EqualTo(Realm.Reef));
            game.Hud.Pause();
            actor = game.View.actors[0];
            foreach (var body in beasts)
            {
                actor.ResetPose(game.State.players[0].position, 0, body);
                var floor = actor.Position;
                float swim = 0, lift = 0;
                for (int i = 0; i < 90; i++)
                {
                    actor.Show(floor, 0, 1, true, 1f / 120);
                    if (i < 50) continue;
                    swim += Apart(Stance(actor), walks[body]) / 40;
                    lift += (actor.Position.y - floor.y) / 40;
                }
                Assert.That(lift, Is.GreaterThan(.1f), body + " floats");
                Assert.That(swim, Is.GreaterThan(12), body + " swims with its own stroke");
            }
            game.Dialogs.Navigate(Page.Confirm);
            game.Dialogs.Navigate(Page.Home);
        }

        [Test]
        public void AFourLeggedBodyWearsItsCostumeOnItsSockets()
        {
            var actor = game.View.actors[0];
            foreach (var body in Cast.Where(Beast))
            {
                var style = new Design { version = 1, body = body, hat = Hat.Crown, back = Back.Cape,
                    garment = Garment.Skirt, tailCount = 2 };
                actor.Wear(Outfit.Custom, style);
                // Real wings have finger joints under their roots.
                bool winged = Joint(actor, "WingL").GetComponentsInChildren<Transform>().Any(t => t.name.StartsWith("WingF"));
                Transform Piece(string name) => actor.root.GetComponentsInChildren<MeshFilter>().Single(f => f.name == name).transform;
                Assert.That(Piece("Headpiece").IsChildOf(Joint(actor, "Crown")), Is.True, body + " hat");
                Assert.That(Piece("Cape").IsChildOf(Joint(actor, "Saddle")), Is.True, body + " cape");
                Assert.That(Piece("Pleats").IsChildOf(Joint(actor, "Saddle")), Is.True, body + " skirt");
                Assert.That(Piece("Plume tails").IsChildOf(Joint(actor, "Rump")), Is.True, body + " tails");
                Assert.That(Joint(actor, "Tail").localScale.x, Is.LessThan(.01f), body + " stock tail tucked");
                // The badge clears the hat, and the ears of a bare head.
                Assert.That(actor.Height, Is.GreaterThan(actor.skin.sharedMesh.bounds.max.y), body + " badge");
                var wings = style;
                wings.back = Back.Butterfly;
                actor.Wear(Outfit.Custom, wings);
                actor.Show(actor.Position, 0, 0, true, 1f / 60);
                Assert.That(actor.root.GetComponentsInChildren<MeshFilter>().Count(f => f.name == "Butterfly"), Is.EqualTo(2));
                // Each wing stands up from the back: its tip is above its root.
                foreach (var filter in actor.root.GetComponentsInChildren<MeshFilter>().Where(f => f.name == "Butterfly"))
                {
                    var box = filter.GetComponent<MeshRenderer>().bounds;
                    Assert.That(box.max.y - filter.transform.position.y, Is.GreaterThan(box.size.y * .6f), body + " wings rise");
                }
                if (winged)
                {
                    // Real wings make way for studio wings and come back without them.
                    Assert.That(Joint(actor, "WingL").localScale.x, Is.LessThan(.01f), body + " own wings tucked");
                    actor.Wear(Outfit.Custom, style);
                    Assert.That(Joint(actor, "WingL").localScale.x, Is.EqualTo(1).Within(.001f), body + " own wings back");
                    Assert.That(Joint(actor, "WingR").localScale.x, Is.EqualTo(1).Within(.001f), body + " own wings back");
                }
            }
            actor.Wear(game.Home.Selected == Outfit.Custom ? Outfit.Dragon : game.Home.Selected);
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
        public void EveryCostumeAnimatesItsOwnFeetAndTail()
        {
            var actor = game.View.actors[0];
            string[] joints = { "Root", "Chest", "Hood", "Tail", "Tip", "ThighL", "ThighR", "ShinL", "ShinR",
                "FootL", "FootR", "ArmL", "ArmR", "WingL", "WingR" };
            string[] fours = { "Neck", "ForeL", "ForeR", "PawL", "PawR", "Saddle", "Crown", "Rump" };
            Transform[] upright = null;
            var snapshot = new Mesh();
            try
            {
                foreach (var costume in Cast.Append(Outfit.Dragon))
                {
                    var before = actor.skin.bones;
                    bool wasUpright = !Fours(actor);
                    actor.Wear(costume);
                    bool legs = Fours(actor);
                    foreach (var name in legs ? joints.Concat(fours) : joints)
                        Assert.That(Joint(actor, name), Is.Not.Null, costume + " needs " + name);
                    if (!legs)
                    {
                        // Every upright body shares one skeleton and only swaps
                        // its mesh, so consecutive upright costumes keep the joints.
                        Assert.That(actor.skin.bones.Select(b => b.name), Is.EqualTo((upright ?? actor.skin.bones).Select(b => b.name)));
                        Assert.That(actor.skin.bones.Length, Is.EqualTo(15));
                        if (wasUpright)
                            CollectionAssert.AreEqual(before, actor.skin.bones);
                        upright = actor.skin.bones;
                    }
                    Assert.That(actor.skin.sharedMesh.subMeshCount, Is.EqualTo(1));
                    var foot = Joint(actor, "FootL");
                    var tip = Joint(actor, "Tip");
                    var wing = Joint(actor, "WingR");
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
                        if (legs)
                        {
                            // Wide enough for a low axolotl and for a dragon with its wings out.
                            Assert.That(bounds.max.y, Is.InRange(.4f, 2.2f), costume + " head height");
                            Assert.That(Mathf.Max(bounds.size.x, bounds.size.z), Is.InRange(.6f, 3.2f), costume + " length");
                        }
                        else
                        {
                            Assert.That(bounds.max.y, Is.InRange(1.12f, 2.1f), "costume height");
                            Assert.That(bounds.size.x, Is.InRange(.52f, 2.35f), "silhouette width");
                        }
                    }
                    Assert.That(stride, Is.GreaterThan(.05f), costume + " feet move");
                    Assert.That(swing, Is.GreaterThan(.02f), costume + " tip moves");
                    // Four-legged bodies have wing sockets, not wings, unless a clip flaps them.
                    if (!legs)
                        Assert.That(flap, Is.GreaterThan(1f), "wings move");
                }
            }
            finally { Object.Destroy(snapshot); }
        }

        [UnityTest]
        public IEnumerator ChangingBodyInMidJumpKeepsPlaceAndFacingAndLeavesNothingBehind()
        {
            var actor = game.View.actors[0];
            // The home page wears its selection on the player every frame, so
            // cycle within one frame and finish on that selection.
            var home = game.Home.Selected;
            Assert.That(home, Is.Not.EqualTo(Outfit.Custom));
            var style = new Design { version = 1, body = Outfit.Wolf, hat = Hat.Crown, back = Back.Cape,
                glasses = Eyewear.Glasses, garment = Garment.Skirt, tailCount = 2, antennae = Sketch.Curl };
            Assert.That(style.Valid, Is.True);
            int tick = 0, models = 0, pieces = 0, fabrics = 0;
            int Models() => Object.FindObjectsByType<SkinnedMeshRenderer>(FindObjectsInactive.Include).Length;
            int Pieces() => Resources.FindObjectsOfTypeAll<Mesh>().Count(m => m.name is "Headpiece" or "Pleats" or "Cape" or "Plume tails" or "Drawn antennae");
            int Fabrics() => Resources.FindObjectsOfTypeAll<Material>().Count(m => m.shader == actor.skin.sharedMaterial.shader);
            for (int round = 0; round < 2; round++)
            {
                actor.ResetPose(Island.Simulation.Forest.Start, 37, home);
                var at = actor.Position;
                foreach (var costume in Cast.Append(Outfit.Custom).Append(home))
                {
                    for (int frame = 0; frame < 3; frame++)
                    {
                        tick = tick % (Rules.JumpTicks - 1) + 1;
                        actor.Show(at, 37 + 9 * frame, 1.6f, true, 1f / 60, jumpTick: tick);
                    }
                    var where = actor.Position;
                    float facing = actor.Facing;
                    var material = actor.skin.sharedMaterial;
                    actor.Wear(costume, costume == Outfit.Custom ? style : default);
                    Assert.That(actor.Position, Is.EqualTo(where), costume + " stays put");
                    Assert.That(actor.Facing, Is.EqualTo(facing), costume + " keeps facing");
                    Assert.AreSame(material, actor.skin.sharedMaterial, "one fabric for every body");
                    actor.Show(at, facing, 1.6f, true, 1f / 60, jumpTick: tick);
                    Assert.That(actor.Position.y, Is.EqualTo(at.y + Rules.Elevation(tick)).Within(.001f), costume + " stays in the air");
                    Assert.That(actor.root.GetComponentsInChildren<SkinnedMeshRenderer>(), Has.Length.EqualTo(1));
                    Assert.That(actor.skin.bones.All(b => b && b.IsChildOf(actor.root)), Is.True);
                }
                yield return null;
                // A replaced model and its costume are gone after the frame.
                Assert.That(actor.root.GetComponentsInChildren<SkinnedMeshRenderer>(true), Has.Length.EqualTo(1));
                // The first round loads every body. The second may not add a thing.
                if (round == 0)
                {
                    models = Models();
                    pieces = Pieces();
                    fabrics = Fabrics();
                    continue;
                }
                Assert.That(Models(), Is.EqualTo(models), "models");
                Assert.That(Pieces(), Is.EqualTo(pieces), "costume meshes");
                Assert.That(Fabrics(), Is.EqualTo(fabrics), "materials");
            }
        }
    }
}
