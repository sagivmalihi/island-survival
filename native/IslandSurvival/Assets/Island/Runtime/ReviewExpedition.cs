#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.Linq;
using Island.Simulation;
using Island.UI;
using Island.World;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using UnityEngine.UIElements;

namespace Island
{
    internal sealed partial class ReviewRoute
    {
        // A late-game shop fixture in the isolated review player. Purchases,
        // switches, timers, shots and world changes all use the real controls.
        IEnumerator Equipment()
        {
            Require(game.ScreenPage == Page.Play && State.realm == Realm.Forest, "shop fixture starts in forest");
            int price = 0;
            for (int i = 1; i < Weapons.Count; i++) price += Weapons.Get((Gear)i).price;
            Me.coins = price;
            foreach (var c in State.players.Skip(1)) c.stun = Rules.Rate * 15;
            for (int i = 1; i < Weapons.Count; i++)
            {
                var spec = Weapons.Get((Gear)i);
                yield return Tap("Shop");
                Require(game.ScreenPage == Page.Shop, "open store for " + spec.item);
                if (i == 1) yield return Take("41-store");
                yield return Tap("Buy " + spec.item);
                yield return Until(() => Weapons.Owns(Me, spec.gear), 12, "buy " + spec.gear);
                price -= spec.price;
                Require(Me.coins == price && Me.gear == spec.gear, "price and auto-equip " + spec.gear);
            }
            for (int i = 0; i < Weapons.Count; i++)
            {
                var gear = (Gear)i;
                yield return Tap("Choose " + gear);
                yield return Until(() => Me.gear == gear && Me.cooldown == 0, 50, "select " + gear);
                if (Weapons.Get(gear).Ranged)
                {
                    yield return Tap("Attack");
                    Require(State.shots.Take(State.shotCount).Any(s => s.owner == 0 && s.gear == gear),
                        "fired from touch " + gear);
                }
                else yield return Tap("Attack");
                yield return Take("42-" + gear);
            }
            var keyboard = InputSystem.AddDevice<Keyboard>();
            for (int i = 0; i < Weapons.Count; i++)
            {
                var key = (Key)((int)Key.Digit1 + i);
                InputSystem.QueueStateEvent(keyboard, new KeyboardState(key));
                yield return null;
                InputSystem.QueueStateEvent(keyboard, new KeyboardState());
                yield return Until(() => Me.gear == (Gear)i, 8, "shortcut " + key);
            }
            InputSystem.RemoveDevice(keyboard);
            // Keep one thumb on the stick while the second changes weapons.
            var stick = Center("Move") + Vector2.up * (Screen.height / Root.layout.height * 61);
            int finger = ++id;
            Contact(finger, stick, UnityEngine.InputSystem.TouchPhase.Began);
            yield return null;
            yield return null;
            yield return Tap("Gear");
            var after = Me.position;
            for (int i = 0; i < 6; i++) yield return null;
            Require(Me.gear == Gear.Sword && (Me.position - after).Length > .32f,
                "wrap through inventory while still moving");
            Contact(finger, stick, UnityEngine.InputSystem.TouchPhase.Ended);
            yield return null;
            yield return null;
        }

        // Start with a stock body and no text. An identical stroke from
        // either gold dot should end at the same point in the saved curve.
        IEnumerator Freehand()
        {
            yield return Tap("Create");
            yield return Tap("Draw antennae");
            var studio = game.Studio;
            var pad = Root.Q<VisualElement>("Ink");
            Vector2 At(float x, float y) => Device(pad.LocalToWorld(new Vector2(x, y)));
            Vector2 last = default;
            foreach (int side in new[] { -1, 1 })
            {
                int finger = ++id;
                float origin = 270 + side * 32;
                Contact(finger, At(origin, 195), UnityEngine.InputSystem.TouchPhase.Began);
                yield return null;
                yield return null;
                Contact(finger, At(origin + side * 85, 112), UnityEngine.InputSystem.TouchPhase.Moved);
                yield return null;
                yield return null;
                var partialStroke = studio.Preview.antennae;
                Require(studio.Preview.HasAntennae, "draw without typing, side " + side);
                yield return Touch(At(270 - side * 145, 42));
                Require(studio.Preview.antennae == partialStroke, "second finger cannot steal the stroke");
                Contact(finger, At(origin + side * 177, 27), UnityEngine.InputSystem.TouchPhase.Moved);
                yield return null;
                Contact(finger, At(origin + side * 177, 27), UnityEngine.InputSystem.TouchPhase.Ended);
                yield return null;
                yield return null;
                var tip = Sketch.Read(studio.Preview.antennae, Sketch.Samples);
                Vector2 point = new Vector2(tip.x, tip.z);
                Require(point.x > .80f && point.y > .95f, "keep drawing after second finger");
                if (side < 0)
                {
                    last = point;
                    yield return Tap("Undo stroke");
                    Require(!studio.Preview.HasAntennae, "undo restores the stock head");
                }
                else Require((point - last).magnitude < .03f, "equivalent left and right tips");
            }
            yield return Tap("Tails 5");
            yield return Tap("Lights 2");
            yield return Until(() => studio.JumpTick > 8, 25, "jump with all five plumes");
            yield return Take("36h-five");
            yield return Tap("Cancel sketch");
            Require(!studio.Drawing && !studio.Preview.Valid, "discard freehand without saving");
        }

        // Visual checks of the actual geometry past the former map edge.
        // Stage rivals in the opening clearing to exercise simultaneous badges.
        IEnumerator Expedition()
        {
            game.ReviewDelta = 1f / 30;
            yield return Freehand();
            game.Studio.Propose("קפיברה סגולה עם מחושים ושלושה זנבות זוהרים");
            yield return null;
            yield return TestDrawing();
            yield return Tap("Use design");
            foreach (Realm realm in Enum.GetValues(typeof(Realm)))
            {
                yield return Tap("Start");
                yield return Tap("World " + realm);
                yield return Until(() => game.ScreenPage == Page.Play, 40, "tour " + realm);
                if (realm == Realm.Forest) yield return Equipment();
                var view = game.View;
                for (int i = 1; i <= Rules.Rivals; i++)
                {
                    var c = State.players[i];
                    c.position = new Point(((i - 1) % 3 - 1) * 2.15f, i <= 3 ? -17.7f : -14.1f);
                    c.stun = 180;
                    c.slide = default;
                    c.protection = 0;
                }
                for (int i = 0; i < 9; i++) yield return null;
                Require(State.players.Select(c => c.name).Distinct().Count() == Rules.Slots &&
                    view.actors.Count(a => a.root.gameObject.activeInHierarchy) == Rules.Slots, "full cast in " + realm);
                yield return Take("43-" + realm);
                yield return Tap("Minimap");
                yield return Take("44-" + realm);
                var pins = game.Dialogs.Map.root;
                for (int i = 0; i < Rules.Rivals; i++)
                {
                    var pin = pins.Q("Rival pin " + i).worldBound;
                    if (pin.width <= 0) throw new InvalidOperationException("Missing map pin");
                    for (int j = 0; j < i; j++)
                    {
                        var other = pins.Q("Rival pin " + j).worldBound;
                        if (Vector2.Distance(pin.center, other.center) < pin.width)
                            throw new InvalidOperationException($"Map pins {i} and {j} overlap in {realm}");
                    }
                }
                Require(pins.visible, "six separate map pins in " + realm);
                var panel = Root.parent;
                panel.style.display = DisplayStyle.None;
                var floor = new Landscape(realm);
                foreach (var actor in view.actors) actor.root.gameObject.SetActive(false);
                IEnumerator See(string label, Vector3 eye, Vector3 target, bool hero = false, bool objects = false)
                {
                    view.camera.Camera.fieldOfView = 53;
                    view.camera.Pose(eye, Quaternion.LookRotation(target - eye), target);
                    if (hero)
                    {
                        var p = Surface.Project(target);
                        view.actors[0].ResetPose(p, 3, Me.outfit, Me.design);
                        view.actors[0].Show(floor.At(p), 3, 0, true, 0);
                    }
                    view.Compose(State, 7.41f, eye, hero ? target : eye + Vector3.up * 100, objects);
                    yield return null;
                    yield return Take("45-" + realm + "-" + label);
                    view.actors[0].root.gameObject.SetActive(false);
                }

                if (realm == Realm.Forest)
                {
                    // Matched side views show which joints move on take-off,
                    // at the top and on landing. Use the player's actual stroke.
                    var model = view.actors[0];
                    Vector3 baseAt = floor.At(Forest.Start);
                    Vector3 target = baseAt + Vector3.up * 2;
                    Vector3 eye = baseAt + new Vector3(0, 1.57f, -6.3f);
                    const float angle = 117;
                    view.camera.Camera.fieldOfView = 42;
                    view.camera.Pose(eye, Quaternion.LookRotation(target - eye), target);
                    model.ResetPose(Forest.Start, angle, Me.outfit, Me.design);
                    for (int t = 0; t <= Rules.JumpTicks; t++)
                    {
                        if (t == 1) model.React(Cue.Jump, Gear.Sword);
                        if (t == Rules.JumpTicks) model.React(Cue.Land, Gear.Sword);
                        model.Show(baseAt, angle, 0, true, 1f / Rules.Rate, jumpTick: t);
                        if (t % 5 != 0) continue;
                        view.Compose(State, 9 + t / (float)Rules.Rate, eye, target, false);
                        yield return null;
                        yield return Take("46-jump-" + t.ToString("00"));
                    }
                    if (Array.IndexOf(Environment.GetCommandLineArgs(), "-islandMotion") >= 0)
                    {
                        // Capture the transition into and out of the jump at
                        // 60 fps for the frame-by-frame player in the web guide.
                        model.ResetPose(Forest.Start, angle, Me.outfit, Me.design);
                        for (int frame = 0; frame < 64; frame++)
                        {
                            float tick = (frame - 8) * .5f;
                            if (frame == 9) model.React(Cue.Jump, Gear.Sword);
                            if (tick == Rules.JumpTicks) model.React(Cue.Land, Gear.Sword);
                            model.Show(baseAt, angle, 0, true, 1f / (Rules.Rate * 2),
                                jumpTick: Mathf.Clamp(tick, 0, Rules.JumpTicks));
                            view.Compose(State, 9 + tick / Rules.Rate, eye, target, false);
                            yield return null;
                            yield return Take("motion-" + frame.ToString("00"));
                        }
                    }
                    model.root.gameObject.SetActive(false);
                    yield return See("coast", new Vector3(.91f, 1.41f, 67.4f), new Vector3(-2.81f, 2.64f, 83));
                    yield return See("path", new Vector3(.16f, 1.84f, 44.1f), new Vector3(0, .83f, 48.8f), true, true);
                    yield return See("stream", new Vector3(48, 1, -9.6f), new Vector3(39, .14f, -8.75f));
                }
                if (realm == Realm.Reef)
                {
                    yield return See("grove", new Vector3(-.4f, 2.41f, 31.6f), new Vector3(.5f, 1.45f, 37.3f), true, true);
                    yield return See("gate", new Vector3(-46.5f, 1.39f, 1.53f), new Vector3(-56, 1.89f, -.49f));
                    yield return See("shelf", new Vector3(1.7f, 1.91f, 64.4f), new Vector3(0, 1.25f, 76));
                }
                if (realm == Realm.City)
                {
                    yield return See("street", new Vector3(.68f, 2.4f, -53), new Vector3(0, 1.38f, -47.3f), true, true);
                    yield return See("roofs", new Vector3(40.4f, 14.3f, 32), new Vector3(47.16f, 5.96f, 7));
                    yield return See("rim", new Vector3(1.8f, 2.12f, 63), new Vector3(-5, 1.36f, 72));
                }
                panel.style.display = DisplayStyle.Flex;
                view.scene.Find("Finds").gameObject.SetActive(true);
                game.Dialogs.Navigate(Page.Confirm);
                game.Dialogs.Navigate(Page.Home);
                yield return null;
                yield return null;
            }
        }
    }
}
#endif
