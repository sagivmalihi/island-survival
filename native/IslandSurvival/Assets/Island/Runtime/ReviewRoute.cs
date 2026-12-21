#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.IO;
using Island.Simulation;
using Island.UI;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using UnityEngine.UIElements;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace Island
{
    // Compiled only into the dedicated test player (and into the editor for compile checks).
    // Smoke-test the real input module, HUD, animation and renderer without external drivers.
    internal sealed partial class ReviewRoute
    {
        readonly IslandGame game;
        readonly string output;
        Touchscreen screen;
        Character Me => game.Player;
        GameState State => game.State;
        VisualElement Root => game.Kit.safe;
        int id = 100;

        internal ReviewRoute(IslandGame game)
        {
            this.game = game;
            output = Path.Combine(Path.GetFullPath(Application.dataPath + "/../../../Reports"), Screen.width + "x" + Screen.height);
        }

        static void Require(bool condition, string check)
        {
            if (!condition)
                throw new InvalidOperationException(check);
            Debug.Log("PASS " + check);
        }

        internal IEnumerator Run()
        {
            Directory.CreateDirectory(output);
            string[] args = Environment.GetCommandLineArgs();
            int flag = Array.IndexOf(args, "-islandSoak");
            if (Array.IndexOf(args, "-bakedWater") >= 0)
                game.View.water.UseLive(false);
            int interval = Array.IndexOf(args, "-presentEvery");
            if (flag >= 0 && interval >= 0)
                QualitySettings.vSyncCount = int.Parse(args[interval+1]);
            if (flag < 0)
            {
                File.Delete(Path.Combine(output, "failed.txt"));
                File.Delete(Path.Combine(output, "passed.txt"));
            }
            Application.logMessageReceived += OnLog;
            Application.focusChanged += OnFocus;
            Require(Application.identifier.EndsWith(".review", StringComparison.Ordinal), "dedicated review identity");
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            screen = InputSystem.AddDevice<Touchscreen>();
            yield return null;
            yield return null;
            yield return null;
            Debug.Log("Reviewing " + Screen.width + " x " + Screen.height + " at " + output);
            if (flag >= 0)
            {
                if (flag + 1 >= args.Length || !int.TryParse(args[flag + 1], out int seconds) || seconds < 10)
                    throw new ArgumentException("Use -islandSoak followed by a duration in seconds");
                int at = Array.IndexOf(args, "-islandRealm");
                Realm realm = Realm.Forest;
                if (at >= 0 && (at + 1 >= args.Length || !Enum.TryParse(args[at + 1], true, out realm) || !Enum.IsDefined(typeof(Realm), realm)))
                    throw new ArgumentException("Specify Forest, Reef or City after -islandRealm");
                yield return Tap("Start");
                yield return Tap("World " + realm);
                yield return Until(() => game.ScreenPage == Page.Play, 30, "enter " + realm);
                yield return new Soak(game, output).Run(seconds);
                Application.focusChanged -= OnFocus;
                Application.logMessageReceived -= OnLog;
                Application.Quit(0);
                yield break;
            }
            bool expedition = Array.IndexOf(args, "-islandExpedition") >= 0;
            bool album = Array.IndexOf(args, "-islandAlbum") >= 0;
            if (album || expedition || Array.IndexOf(args, "-islandJourney") >= 0 || Array.IndexOf(args, "-islandDouble") >= 0)
            {
                if (album)
                    yield return AlbumRemoval();
                else if (expedition)
                    yield return Expedition();
                else if (Array.IndexOf(args, "-islandDouble") >= 0)
                    yield return DoubleTouch();
                else
                    yield return Journeys();
                Application.focusChanged -= OnFocus;
                Application.logMessageReceived -= OnLog;
                Debug.Log("ISLAND_JOURNEY_PASSED");
                Application.Quit(0);
                yield break;
            }
            // Keep the route reproducible through the first battle and the
            // wardrobe checks. Soak separately measures the real frame clock.
            game.ReviewDelta = 1f / Rules.Rate;
            yield return Take("01-home");
            yield return Tap("Next");
            Require(game.Home.Selected == Outfit.Fox && game.View.actors[0].Costume == Outfit.Fox, "fox preview");
            yield return Take("02-fox");
            yield return Tap("Previous");
            yield return Tap("Hebrew keyboard");
            Require(game.ScreenPage == Page.Keyboard, "Hebrew keypad opened");
            foreach (string key in new[] { "1-2", "2-7", "3-3", "space", "0-6", "0-1", "1-8" })
                yield return Tap(key == "space" ? "Space" : "Key " + key);
            Require(game.Dialogs.Draft == "אלה 72!", "Hebrew, digits and punctuation");
            yield return Take("03-keyboard");
            yield return Tap("Done");
            yield return Tap("Photo");
            yield return Take("04-fake-camera");
            yield return Tap("Shutter");
            yield return Tap("Start");
            Require(game.ScreenPage == Page.Worlds, "start opens the world picker");
            yield return Take("04b-worlds");
            yield return Tap("World Forest");
            Require(game.ScreenPage == Page.Play && Me.name == "אלה 72!" && Me.lives == 3, "start with local badge");
            yield return Take("05-spawn");

            Vector2 move = Center("Move") + new Vector2(-4, 61) * (Screen.height / Root.layout.height);
            Vector2 action = Center("Attack");
            Contact(1, move, TouchPhase.Began);
            yield return Until(() => State.tick > 38, 200, "move finger held");
            Require(Me.position.z > -18 && Me.coins > 0, "stick advanced and collected coins");
            yield return Take("06-trail");
            Contact(2, action, TouchPhase.Began);
            yield return Until(() => Me.coins >= 4, 220, "collect with two fingers");
            yield return Take("07-bridge");
            yield return Until(() => State.players[1].hp < 100, 200, "attack while moving");
            yield return Take("08-encounter");
            yield return Until(() => Me.knockouts == 1, 260, "won first encounter");
            Contact(2, action, TouchPhase.Ended);
            yield return null;
            yield return null;
            yield return Take("09-poof");
            yield return Until(() => Me.hasTeleport, 220, "stick still moves after attack release");
            Contact(1, move, TouchPhase.Ended);
            yield return null;
            yield return null;
            yield return Take("10-crystal");
            yield return Tap("Minimap");
            Require(game.ScreenPage == Page.Map, "map opened");
            yield return Take("11-map");
            yield return LandscapeInsets();
            var to = new Point(3, 9.5f);
            yield return MapTap(to);
            Require(game.ScreenPage == Page.Play, "map tap accepted");
            yield return Until(() => Me.teleportCooldown > 0, 30, "teleport consumed by simulation");
            Require((Me.position - to).Length < .25f, $"map teleport at {Me.position.x:F3},{Me.position.z:F3}");
            game.Kit.Resize(Screen.safeArea);
            yield return null;
            yield return null;
            yield return Take("12-teleport");
            yield return Tap("Minimap");
            yield return MapTap(Forest.Start);
            Require(game.ScreenPage == Page.Map && (Me.position - to).Length < .25f, "cooldown stops a second teleport");
            yield return Take("12b-cooldown");
            yield return Tap("Close");
            yield return Tap("Shop");
            Require(game.ScreenPage == Page.Shop, "shop opened");
            yield return Take("13-shop");
            int balance = Me.coins;
            yield return Tap("Buy Fox");
            Require(game.ScreenPage == Page.Shop && Me.coins == balance && !Me.hasFox, "unaffordable outfit stays locked");
            yield return Tap("Close");
            yield return Tap("Pause");
            Require(game.ScreenPage == Page.Pause, "pause opened");
            int tick = State.tick;
            yield return Take("14-pause");
            yield return null;
            Require(tick == State.tick, "pause freezes simulation");
            yield return Tap("Sound");
            var homeSpeaker = Root.Q<VisualElement>("Audio").Q<Stamp>();
            var pauseSpeaker = Root.Q<VisualElement>("Sound").Q<Stamp>();
            Require(homeSpeaker.kind == Icon.Mute && pauseSpeaker.kind == Icon.Mute, "mute reflected at home and in pause");
            yield return Tap("Sound");
            Require(homeSpeaker.kind == Icon.Speaker && pauseSpeaker.kind == Icon.Speaker, "sound restored on both screens");
            yield return Tap("Leave");
            Require(game.ScreenPage == Page.Confirm, "leaving asks before resetting");
            yield return Take("14b-confirm");
            yield return Tap("Close");
            yield return Tap("Resume");
            Require(game.ScreenPage == Page.Play, "resumed");
            yield return ContinueRoute();
            yield return Finish();
            yield return Desktop();
            yield return RefillHeart();
            yield return TouchRun();
            yield return DoubleTouch();
            yield return AlbumRemoval();
            yield return Journeys();
            yield return Equipment();
            Application.focusChanged -= OnFocus;
            Application.logMessageReceived -= OnLog;
            File.WriteAllText(Path.Combine(output, "passed.txt"), "All checks passed.\n");
            Debug.Log("ISLAND_REVIEW_PASSED");
            Application.Quit(0);
        }

        IEnumerator ContinueRoute()
        {
            // Follow the coin trail on the north bank with a virtual stick.
            var trail = Forest.TrailPoints;
            for (int i = 6; i <= 8; i++)
                yield return Walk(trail[i]);
            game.Hud.Move(Vector2.zero);
            game.Hud.Strike(false);
            Require(Me.coins >= Rules.HammerCost, "earned enough for purchase");
            yield return Tap("Shop");
            yield return Take("15-shop-ready");
            int before = Me.coins;
            yield return Tap("Buy Hammer");
            yield return Until(() => Me.hasHammer, 30, "purchase applied");
            Require(Me.gear == Gear.Hammer && Me.coins == before - Rules.HammerCost, "hammer equipped and coins debited");
            yield return Take("16-hammer");
            yield return Tap("Gear");
            Require(Me.gear == Gear.Sword, "switch to starting gear");
            yield return Tap("Gear");
            Require(Me.gear == Gear.Hammer, "switch back to purchase");

            yield return Earn(Rules.FoxCost);
            yield return Tap("Shop");
            yield return Take("17-fox-price");
            before = Me.coins;
            var actor = game.View.actors[0];
            var dragon = actor.skin.sharedMesh;
            yield return Tap("Buy Fox");
            Require(Me.coins == before - Rules.FoxCost && Me.hasFox && Me.outfit == Outfit.Fox, "outfit bought and applied");
            var fox = actor.skin.sharedMesh;
            Require(fox != dragon && actor.Costume == Outfit.Fox, "second mesh in play");
            yield return Take("18-unlocked");
            yield return Until(() => Me.teleportCooldown == 0, 255, "crystal recharged");
            yield return Tap("Minimap");
            yield return MapTap(new Point(-7, 15.5f));
            yield return Until(() => Me.teleportCooldown > 0, 8, "reach blossom tree");
            yield return Orbit();

            // Turn away from the trunk and run into the clearing. Keep this finger
            // captured while using a second one to change back and forth.
            game.Hud.Look(new Vector2(-game.View.camera.Yaw, 0));
            yield return null;
            var start = Me.position;
            var up = Center("Move") + Vector2.up * (Screen.height / Root.layout.height * 61);
            Contact(4, up, TouchPhase.Began);
            for (int i = 0; i < 13; i++)
                yield return null;
            float moved = (Me.position - start).Length;
            Require(moved > 1, $"held stick before costume change, moved {moved:F2} m from {start.x:F1},{start.z:F1} at tick {State.tick}, hp={Me.hp}, stun={Me.stun}");
            yield return Take("20-fox-running");
            // Cycle the full wardrobe from the fox back to the dragon.
            for (int i = 0; i < (int)Outfit.Custom - 1; i++)
            {
                yield return Tap("Wardrobe");
                Require(Me.outfit == (Outfit)((i + 2) % (int)Outfit.Custom), "cycle while moving " + i);
            }
            Require(Me.outfit == Outfit.Dragon, "swap to dragon while moving");
            Require(actor.skin.sharedMesh == dragon, "dragon mesh follows the swap");
            for (int i = 0; i < 10; i++)
                yield return null;
            yield return Take("21-dragon-running");
            yield return Tap("Wardrobe");
            for (int i = 0; i < 10; i++)
                yield return null;
            Require(Me.outfit == Outfit.Fox, "swap to fox while moving");
            Require(actor.skin.sharedMesh == fox, "fox mesh follows the swap");
            float travel = (Me.position - start).Length;
            Require(travel > 3, $"still moving after both taps, travelled {travel:F2} m");
            // A body on another skeleton replaces the whole model. Nothing of
            // the bodies cycled through stays behind, and the live one is whole.
            var models = actor.root.GetComponentsInChildren<SkinnedMeshRenderer>();
            Require(models.Length == 1 && models[0] == actor.skin, "one model after the cycle");
            foreach (var bone in actor.skin.bones)
                if (!bone || !bone.IsChildOf(actor.root))
                    throw new InvalidOperationException("Bone lost on swap");
            Contact(4, up, TouchPhase.Ended);
            yield return Take("22-fox-restored");
        }

        // The original route assumed no one else had taken the next coin.
        // Recheck the nearest reachable find as rivals collect or restock
        // items. Drive only the stick, star and the player's existing crystal.
        IEnumerator Earn(int cost)
        {
            game.ReviewDelta = .1f;
            int progress = State.tick, coins = Me.coins;
            for (int frame = 0; frame < 1100 && Me.coins < cost && game.ScreenPage == Page.Play; frame++)
            {
                if (!Me.Alive)
                {
                    yield return null;
                    continue;
                }
                if (Me.coins > coins)
                {
                    progress = State.tick;
                    coins = Me.coins;
                }
                bool warp = Me.hasTeleport && Me.teleportCooldown == 0 && State.tick - progress > 3 * Rules.Rate;
                Point goal = default;
                float best = float.MaxValue;
                foreach (var p in State.pickups)
                {
                    if (!p.active || p.kind != PickupKind.Coin) continue;
                    Point delta = p.at - Me.position;
                    float d = delta.LengthSquared;
                    if (d >= best || (!warp && !Forest.Clear(State.obstacles, Me.position, p.at, Rules.Body))) continue;
                    best = d;
                    goal = delta;
                }
                if (warp && best != float.MaxValue)
                {
                    game.Dialogs.Warp(Me.position + goal);
                    progress = State.tick;
                }
                bool close = Threat(State, 3.3f, out var rival);
                if (close) goal = rival;
                var forward = World.Surface.Direction(game.View.camera.Yaw);
                game.Hud.Sprint(!close && best > 4);
                game.Hud.Strike(close);
                game.Hud.Move(new Vector2(forward.Right.Dot(goal.Unit), forward.Dot(goal.Unit)));
                yield return null;
            }
            game.Hud.Move(default);
            game.Hud.Sprint(false);
            game.Hud.Strike(false);
            Require(Me.coins >= cost, $"earned {cost} on the map, balance {Me.coins}, lives {Me.lives}, tick {State.tick}");
            game.ReviewDelta = 1f / Rules.Rate;
        }

        // Both the coin route and the performance run defend themselves
        // against the nearest visible rival, regardless of the rival's slot.
        internal static bool Threat(GameState state, float range, out Point near)
        {
            var me = state.players[0];
            near = default;
            float closest = range * range;
            bool found = false;
            for (int i = 1; i < state.players.Length; i++)
            {
                var rival = state.players[i];
                Point offset = rival.position - me.position;
                if (!me.Alive || !rival.Alive || offset.LengthSquared >= closest ||
                    !Forest.Clear(state.obstacles, me.position, rival.position, 0)) continue;
                near = offset;
                closest = offset.LengthSquared;
                found = true;
            }
            return found;
        }

        IEnumerator Walk(Point destination)
        {
            for (int i = 0; i < 135; i++)
            {
                var delta = destination - Me.position;
                if (delta.Length < .41f)
                    break;
                bool close = Threat(State, 3.3f, out var rival);
                game.Hud.Strike(close);
                Point goal = close ? rival : delta;
                var forward = World.Surface.Direction(game.View.camera.Yaw);
                game.Hud.Move(new Vector2(forward.Right.Dot(goal.Unit), forward.Dot(goal.Unit)));
                yield return null;
            }
        }

        IEnumerator MapTap(Point p)
        {
            var map = game.Dialogs.Map;
            return Touch(Device(map.root.LocalToWorld(map.Pixel(p))));
        }

        IEnumerator LandscapeInsets()
        {
            // Exaggerate the margins to exercise both re-centering and scaling.
            // The next tap must still map to the intended world destination.
            float w = Screen.width, h = Screen.height;
            foreach (var x in new[] { .10f, 0f })
            {
                game.Kit.Resize(new Rect(x * w, .065f * h, .90f * w, .90f * h));
                yield return null;
                yield return null;
                var area = Root.worldBound;
                var panel = Root.panel.visualTree.layout;
                var dialog = Root.Q<VisualElement>("Dialog").worldBound;
                var curtain = Root.parent.Q<VisualElement>("Curtain").worldBound;
                Require(Mathf.Abs(curtain.width - panel.width) < 2 && Mathf.Abs(curtain.height - panel.height) < 2,
                    "backdrop covers the whole screen");
                Require(Mathf.Abs(area.x - panel.width * x) < 2 && Mathf.Abs(area.y - panel.height * .035f) < 2,
                    "landscape inset moves to " + (x > 0 ? "left" : "right"));
                Require(area.Contains(dialog.min) && area.Contains(dialog.max), "map inside landscape safe area");
                var anchor = game.Kit.BadgeAnchor(new Vector3(.5f, .5f, 8));
                Require(Mathf.Abs(area.x + area.width * anchor.x - panel.width * .5f) < 2 &&
                    Mathf.Abs(area.yMax - area.height * anchor.y - panel.height * .5f) < 2 && anchor.z == 8,
                    "badge stays above the same world point");
                yield return Take(x > 0 ? "11b-left" : "11c-right");
            }
        }

        IEnumerator Orbit()
        {
            var camera = game.View.camera;
            game.Hud.Look(new Vector2(-camera.Yaw, 0));
            for (int i = 0; i < 20; i++)
                yield return null;
            float minDepth = 100;
            for (int i = 0; i < 72; i++)
            {
                if (i == 0)
                    yield return Take("19-blossom");
                if (i == 36)
                    yield return Take("19b-orbit");
                game.Hud.Look(new Vector2(5, 0));
                yield return null;
                var at = camera.Camera.WorldToViewportPoint(game.View.actors[0].Position + Vector3.up * .8f);
                if (at.x < .2f || at.x > .8f || at.y < .18f || at.y > .82f)
                    throw new InvalidOperationException("Lost player in orbit");
                minDepth = Mathf.Min(minDepth, at.z);
            }
            Require(minDepth > 4, "player in frame at all 72 angles around blossom tree");
        }

        IEnumerator Finish()
        {
            game.ReviewDelta = .1f;
            int lost = Rules.Lives - Me.lives;
            bool rear = false;
            for (int i = 0; i < 2200 && game.ScreenPage == Page.Play; i++)
            {
                if (!rear && Me.Alive && State.players[1].Alive && (State.players[1].position - Me.position).Length < 8)
                {
                    var yaw = World.Surface.Yaw(Me.position - State.players[1].position);
                    game.Hud.Look(new Vector2(yaw - game.View.camera.Yaw, 0));
                    yield return null;
                    yield return null;
                    yield return Take("23-rival-behind");
                    rear = true;
                }
                if (lost < Rules.Lives - Me.lives)
                {
                    lost = Rules.Lives - Me.lives;
                    yield return Take("24-heart-" + lost);
                }
                yield return null;
            }
            Require(game.ScreenPage == Page.End && Me.lives == 0 && lost == 3, "last heart ends run");
            yield return Take("25-end");
            game.ReviewDelta = 1f / 30;
            yield return Tap("Again");
            Require(game.ScreenPage == Page.Play && Me.lives == 3 && Me.coins == 0 && Me.knockouts == 0 &&
                !Me.hasHammer && !Me.hasTeleport && Me.hasFox && Me.outfit == Outfit.Fox && Me.name == "אלה 72!", "clean restart, identity and outfit kept");
            yield return Take("26-restart");
            yield return Tap("Pause");
            yield return Tap("Leave");
            yield return Tap("Home");
            Require(game.ScreenPage == Page.Home && game.Home.HasFox && game.Home.Selected == Outfit.Fox, "home with earned outfit");
            yield return Tap("Photo");
            yield return Tap("Remove");
            Require(game.ScreenPage == Page.Home && Root.Q<VisualElement>("Profile photo").resolvedStyle.display == DisplayStyle.None, "delete badge");
            yield return Take("27-profile");
        }

        IEnumerator Desktop()
        {
            var keyboard = InputSystem.AddDevice<Keyboard>();
            void Keys(params Key[] keys) => InputSystem.QueueStateEvent(keyboard, new KeyboardState(keys));
            IEnumerator Press(Key key)
            {
                Keys(key);
                yield return null;
                Keys();
                yield return null;
                yield return null;
            }

            yield return Press(Key.Enter);
            Require(game.ScreenPage == Page.Worlds, "keyboard opens destination picker");
            yield return Press(Key.Enter);
            Require(game.ScreenPage == Page.Play, "keyboard starts a run");
            yield return Press(Key.M);
            Require(game.ScreenPage == Page.Map, "M opens map");
            yield return MapTap(new Point(-5, 13));
            Require(game.ScreenPage == Page.Map && Me.position.z == Forest.Start.z, "no teleport before crystal");
            yield return Take("28-map-locked");
            yield return Press(Key.M);
            yield return Press(Key.B);
            Require(game.ScreenPage == Page.Shop, "B opens shop");
            yield return Press(Key.Escape);
            Require(game.ScreenPage == Page.Play, "Escape returns from shop");
            yield return Press(Key.C);
            Require(Me.outfit == Outfit.Cat, "C advances from fox to cat");
            for (int i = 0; i < (int)Outfit.Custom - 2; i++)
                yield return Press(Key.C);
            Require(Me.outfit == Outfit.Dragon, "C changes costume");
            yield return Press(Key.Escape);
            Require(game.ScreenPage == Page.Pause && !game.Kit.TouchUsed, "keyboard control hints");
            yield return Take("28b-keyboard-controls");
            yield return Press(Key.Escape);
            Keys(Key.W, Key.LeftShift, Key.Space);
            yield return Until(() => Me.jumpTick >= Rules.JumpTicks / 2, 20, "Space jumps while sprinting");
            Require(Me.position.z > Forest.Start.z + 2.2f && Me.cooldown == 0 && game.View.actors[0].Lift > 1.2f,
                "Shift covers extra ground and the dragon lifts off the trail");
            yield return Take("28c-sprint-jump");
            Keys(Key.W, Key.Space);
            yield return Until(() => Me.jumpTick == 0, 20, "holding Space gives one jump");
            yield return Speed(Rules.Speed, "releasing Shift returns to a walk");
            Keys(Key.W, Key.F);
            yield return Until(() => Me.knockouts == 1, 310, "W and F win first encounter");
            Keys(Key.UpArrow);
            yield return Until(() => Me.hasTeleport, 110, "arrow moves after releasing F");
            Keys();
            yield return null;
            yield return null;
            yield return Take("29-keys");

            // Test an actual drag/cancel on the camera layer and an overlay opening
            // while the attack finger is still down.
            var origin = Center("Orbit");
            float previous = game.View.camera.Yaw;
            Contact(5, origin, TouchPhase.Began);
            yield return null;
            for (int i = 1; i <= 15; i++)
            {
                Contact(5, origin + Vector2.right * (Screen.width * .015f * i), TouchPhase.Moved);
                yield return null;
            }
            Contact(5, origin, TouchPhase.Canceled);
            yield return null;
            Require(Mathf.Abs(Mathf.DeltaAngle(previous, game.View.camera.Yaw)) > 36, "drag to turn camera");
            var attack = Center("Attack");
            Contact(6, attack, TouchPhase.Began);
            yield return Until(() => Me.cooldown > 0, 22, "held button active");
            yield return Press(Key.Escape);
            Require(game.ScreenPage == Page.Pause, "pause during attack");
            Contact(6, attack, TouchPhase.Ended);
            yield return null;
            yield return Tap("Resume");
            for (int i = 0; i < 22; i++)
                yield return null;
            Require(Me.cooldown == 0, "attack released across pause");
            yield return Tap("Attack");
            Require(Me.cooldown > 0, "attack works after pause");
            InputSystem.RemoveDevice(keyboard);
        }

        IEnumerator RefillHeart()
        {
            yield return Earn(Rules.LifeCost);
            game.ReviewDelta = .1f;
            yield return Until(() => Me.lives < Rules.Lives && Me.Alive, 1400, "lost a heart and respawned");
            game.ReviewDelta = 1f / 30;
            yield return Tap("Shop");
            int lives = Me.lives, balance = Me.coins;
            yield return Take("30-extra-heart");
            yield return Tap("Buy Life");
            yield return Until(() => Me.lives == lives + 1, 10, "bought back a heart");
            Require(Me.coins == balance - Rules.LifeCost, "debited once for extra heart");
            yield return Take("31-restored");
        }

        IEnumerator Speed(float expected, string label)
        {
            // Let the input event traverse UI Toolkit before measuring the stick.
            yield return null;
            yield return null;
            var start = Me.position;
            int tick = State.tick;
            for (int i = 0; i < 4; i++)
                yield return null;
            float speed = (Me.position - start).Length * Rules.Rate / (State.tick - tick);
            Require(Mathf.Abs(speed - expected) < .03f, $"{label} at {speed:F2} m/s");
        }

        IEnumerator TouchRun()
        {
            yield return Tap("Pause");
            yield return Tap("Leave");
            yield return Tap("Home");
            yield return Tap("Start");
            yield return Tap("World Forest");
            yield return Tap("Wardrobe");
            Require(Me.outfit == Outfit.Fox, "fox ready to jump");
            var center = Center("Move");
            Vector2 Up(float offset) => center + Vector2.up * (Screen.height / Root.layout.height * offset);
            var jump = Center("Jump");
            Contact(7, center, TouchPhase.Began);
            yield return null;
            Contact(7, Up(93), TouchPhase.Moved);
            yield return Speed(Rules.RunSpeed, "drag to outer ring");
            Contact(8, jump, TouchPhase.Began);
            yield return Until(() => Me.jumpTick >= Rules.JumpTicks / 2, 20, "second thumb jumps while running");
            Require(game.View.actors[0].Lift > 1.2f && Me.cooldown == 0, "fox lifts off without attacking");
            yield return Take("32-fox-jump");
            Contact(8, jump, TouchPhase.Ended);
            Contact(7, Up(75), TouchPhase.Moved);
            yield return Speed(Rules.RunSpeed, "sprint survives jump release and a small stick wobble");
            Contact(7, Up(61), TouchPhase.Moved);
            yield return Speed(Rules.Speed, "pulling the stick in ends the sprint");
            Require(Me.Elevation == 0, "land on the trail");
            Contact(7, Up(93), TouchPhase.Moved);
            yield return null;
            Contact(7, Up(93), TouchPhase.Canceled);
            yield return Speed(0, "cancel clears movement");
            yield return Tap("Jump");
            Require(Me.Elevation > 0, "next tap can jump in place");
        }

        void OnFocus(bool focused) =>
            Debug.Log($"Window focus {focused} at tick {State.tick} on {game.ScreenPage}");

        void OnLog(string message, string trace, LogType type)
        {
            if (type != LogType.Error && type != LogType.Exception && type != LogType.Assert)
                return;
            File.WriteAllText(Path.Combine(output, "failed.txt"), message + "\n" + trace);
            Application.Quit(1);
        }

        IEnumerator Until(Func<bool> condition, int limit, string label)
        {
            int frames = 0;
            while (!condition() && ++frames < limit)
            {
                if (frames % 30 == 1)
                {
                    var foe = State.players[1];
                    Debug.Log($"Tick {State.tick}: {Me.position.x:F3},{Me.position.z:F3} HP {Me.hp} cooldown {Me.cooldown} camera {game.View.camera.Yaw:F2}, rival {foe.position.x:F3},{foe.position.z:F3} HP {foe.hp}");
                }
                yield return null;
            }
            Require(condition(), label + " at tick " + State.tick);
        }

        Vector2 Device(Vector2 p)
        {
            Vector2 size = Root.panel.visualTree.layout.size;
            return new Vector2(Screen.width * p.x / size.x, Screen.height * (1 - p.y / size.y));
        }

        Vector2 Center(string name)
        {
            // A hidden screen can still own a decorative stamp named like a button.
            foreach (var target in Root.Query<VisualElement>(name).ToList())
                if (target is not Stamp && target.worldBound.width > 0 && target.worldBound.height > 0)
                    return Device(target.worldBound.center);
            throw new InvalidOperationException("Missing target " + name);
        }

        void Contact(int finger, Vector2 at, TouchPhase phase)
        {
            InputSystem.QueueStateEvent(screen, new TouchState
            {
                touchId = finger,
                phase = phase,
                position = at,
                pressure = phase == TouchPhase.Ended ? 0 : 1
            });
        }

        IEnumerator Tap(string name) => Touch(Center(name));
        IEnumerator Touch(Vector2 p)
        {
            int finger = ++id;
            Contact(finger, p, TouchPhase.Began);
            yield return null;
            yield return null;
            Contact(finger, p, TouchPhase.Ended);
            yield return null;
            yield return null;
            yield return null;
        }

        IEnumerator Take(string name)
        {
            yield return new WaitForEndOfFrame();
            var shot = ScreenCapture.CaptureScreenshotAsTexture();
            File.WriteAllBytes(Path.Combine(output, name + ".png"), shot.EncodeToPNG());
            UnityEngine.Object.Destroy(shot);
            yield return null;
        }
    }
}
#endif
