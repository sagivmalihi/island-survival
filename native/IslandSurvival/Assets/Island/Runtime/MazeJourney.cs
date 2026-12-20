#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using Island.Simulation;
using Island.UI;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
using UnityEngine.UIElements;
using TouchPhase = UnityEngine.InputSystem.TouchPhase;

namespace Island
{
    // Review only. A stand-in child plays the treasure maze through the same controls as a
    // person: the stick, the push button and the push view. The first push of every round and
    // every button on the way in and out are pressed by a finger on the touch screen. The
    // rest of the round calls the same handlers directly, to keep the run short.
    internal sealed partial class WorldPhotography
    {
        readonly Brain pilot = new Brain();
        readonly int[] reach = new int[Maze.Count];
        uint salt;
        int pushes;
        Touchscreen fingers;
        int finger = 500;

        // A whole round in each maze, with pictures of every screen on the way.
        public IEnumerator Mazes(Realm? only)
        {
            Application.logMessageReceived += Fail;
            game.ReviewDelta = 1f / 30;
            InputSystem.settings.backgroundBehavior = InputSettings.BackgroundBehavior.IgnoreFocus;
            fingers = InputSystem.AddDevice<Touchscreen>();
            yield return null;
            yield return null;
            yield return null;
            game.Home.Begin();
            yield return Frame("worlds");
            foreach (var realm in new[] { Realm.Forest, Realm.Reef, Realm.City })
                if (only == null || only == realm)
                    yield return Round(realm);
            Debug.Log("ISLAND_MAZE_PASSED");
            Application.Quit(0);
        }

        // Real time and no pictures: what a frame costs while a round is played.
        public IEnumerator MazeTimings(int seconds)
        {
            Application.logMessageReceived += Fail;
            yield return null;
            yield return null;
            foreach (var realm in new[] { Realm.Forest, Realm.Reef, Realm.City })
            {
                game.Home.Begin();
                game.Dialogs.Hunt(realm);
                yield return new WaitUntil(() => game.ScreenPage == Page.Play);
                for (int i = 0; i < 30; i++) yield return null;
                var frames = new List<float>(seconds * 130);
                var gpu = new List<double>(seconds * 65);
                var main = new List<double>(seconds * 65);
                var render = new List<double>(seconds * 65);
                var timings = new FrameTiming[1];
                bool profile = FrameTimingManager.IsFeatureEnabled();
                double start = Time.realtimeSinceStartupAsDouble, previous = start;
                int rounds = 1;
                pushes = 0;
                while (previous - start < seconds)
                {
                    if (game.ScreenPage == Page.Finish)
                    {
                        game.Dialogs.Again();
                        yield return new WaitUntil(() => game.ScreenPage == Page.Play);
                        rounds++;
                        // Building the next maze is a loading screen, not a frame of play.
                        previous = Time.realtimeSinceStartupAsDouble;
                        continue;
                    }
                    if (game.ScreenPage == Page.Play) Drive(true);
                    else if (game.ScreenPage == Page.Plan) Choose();
                    yield return null;
                    double now = Time.realtimeSinceStartupAsDouble;
                    frames.Add((float)((now - previous) * 1000));
                    previous = now;
                    if (!profile) continue;
                    FrameTimingManager.CaptureFrameTimings();
                    if (FrameTimingManager.GetLatestTimings(1, timings) == 0) continue;
                    if (timings[0].gpuFrameTime > 0) gpu.Add(timings[0].gpuFrameTime);
                    // The work of each thread, without the wait for the display.
                    main.Add(timings[0].cpuMainThreadFrameTime);
                    render.Add(timings[0].cpuRenderThreadFrameTime);
                }
                int late = 0;
                foreach (float f in frames)
                    if (f > 1000f / 30) late++;
                frames.Sort();
                gpu.Sort();
                main.Sort();
                render.Sort();
                float At(float p) => frames[(int)((frames.Count - 1) * p)];
                static double Of(List<double> list, float p) => list.Count > 0 ? list[(int)((list.Count - 1) * p)] : 0;
                double total = 0;
                foreach (float f in frames) total += f;
                Debug.Log(string.Format(CultureInfo.InvariantCulture,
                    "ISLAND_MAZE_TIMINGS {0}: {1} frames, {2:F1} fps, frame ms p50 {3:F2} p95 {4:F2} p99 {5:F2} max {6:F2}, " +
                    "{12} over 33.33 ms, GPU ms p50 {7:F2} p95 {8:F2}, main thread ms p50 {13:F2} p95 {14:F2} p99 {15:F2}, " +
                    "render thread ms p50 {16:F2} p95 {17:F2}, {9} pushes, {10} rounds, target {11}",
                    realm, frames.Count, frames.Count * 1000 / total, At(.5f), At(.95f), At(.99f), At(1),
                    Of(gpu, .5f), Of(gpu, .95f), pushes, rounds, Application.targetFrameRate, late,
                    Of(main, .5f), Of(main, .95f), Of(main, .99f), Of(render, .5f), Of(render, .95f)));
                game.Hud.Move(Vector2.zero);
                game.Hud.Pause();
                game.Dialogs.Navigate(Page.Confirm);
                game.Dialogs.Navigate(Page.Home);
                yield return new WaitUntil(() => game.ScreenPage == Page.Home);
            }
            Debug.Log("ISLAND_MAZE_TIMED");
            Application.Quit(0);
        }

        IEnumerator Round(Realm realm)
        {
            string tag = "maze-" + realm.ToString().ToLowerInvariant() + "-";
            if (game.ScreenPage != Page.Worlds) game.Home.Begin();
            yield return null;
            yield return null;
            yield return Finger("Maze " + realm);
            yield return Frame(tag + "00-loading");
            yield return Until(() => game.ScreenPage == Page.Play, "The maze card did not start a round");
            if (!game.View.Maze || game.State.mode != Mode.Maze || game.State.players.Length != Maze.Hunters)
                throw new InvalidOperationException("Expected a maze round");
            for (int i = 0; i < 20; i++) yield return null;
            yield return Frame(tag + "01-start");

            // Walk first, so the first pictures show the maze as it was dealt.
            for (int i = 0; i < 150 && game.ScreenPage == Page.Play; i++)
            {
                Drive(false);
                yield return null;
            }
            yield return Frame(tag + "02-walk");
            yield return Stills(tag + "03-");

            // The first push, by finger, one picture at each step.
            game.Hud.Move(Vector2.zero);
            yield return null;
            if (realm == Realm.Forest)
            {
                // Open the push view and leave by the red button. The push is still there.
                yield return Finger("Push");
                yield return Until(() => game.ScreenPage == Page.Plan, "The push button did not open the push view");
                yield return Finger("Close");
                yield return Until(() => game.ScreenPage == Page.Play, "The red button did not close the push view");
                if (game.State.maze.meter[0] < Maze.MeterFull)
                    throw new InvalidOperationException("Backing out spent the push");
            }
            yield return Finger("Push");
            yield return Until(() => game.ScreenPage == Page.Plan, "The push button did not open the push view");
            if (game.State.maze.phase != Phase.Planning)
                throw new InvalidOperationException("The push view opened without freezing the maze");
            int frozen = game.State.tick;
            var before = game.Player.position;
            yield return Frame(tag + "04-plan");
            if (realm == Realm.Forest)
                // The light on the paths only shows as light when it moves: a few frames in a row.
                for (int i = 0; i < 6; i++)
                {
                    for (int wait = 0; wait < 5; wait++) yield return null;
                    yield return Frame(tag + "04-flow-" + i);
                }
            var push = Maze.Advise(game.State, 0, salt++);
            // A finger resting on an arrow starts its line off. Sliding away from the arrow lets it go back.
            yield return Rest("Arrow " + push.side + " " + push.line, tag + "05-nudge");
            if (realm == Realm.Forest)
            {
                // A line dragged less than half way springs back and nothing is pushed.
                yield return Swipe(push, .35f, null);
                for (int i = 0; i < 30; i++) yield return null;
            }
            if (game.State.maze.phase != Phase.Planning || game.ScreenPage != Page.Plan)
                throw new InvalidOperationException("A finger that let go early pushed the maze");
            // The spare turns under a tap on the tile itself, and under the button beside it.
            for (int turns = (push.turn - game.State.maze.spare.turn) & 3, i = 0; i < turns; i++)
                yield return Finger(i == 0 ? "Spare tile" : "Turn");
            // Let the spare finish turning before the picture.
            for (int i = 0; i < 24; i++) yield return null;
            if ((game.Player.position - before).LengthSquared > 0)
                throw new InvalidOperationException("A hunter moved while the maze was frozen");
            // Drag a tile on the line most of the way. The map already shows the paths after the push.
            yield return Swipe(push, .8f, tag + "06-drag");
            yield return Until(() => game.State.maze.phase == Phase.Sliding, "Letting go of a dragged line did not push it");
            var pushed = game.State.maze;
            if (pushed.side != push.side || pushed.line != push.line ||
                (pushed.tiles[Maze.Entry(push)].turn & 3) != (push.turn & 3))
                throw new InvalidOperationException("The fingers made another push than the one they chose");
            for (int i = 0; i < 12; i++) yield return null;
            yield return Frame(tag + "07-slide");
            // Near the end the tile that fell off is on its way to the spare's card.
            yield return Until(() => game.State.maze.slideTicks <= 5, "The slide did not end");
            yield return Frame(tag + "07-slide-end");
            yield return Until(() => game.ScreenPage == Page.Play, "The slide did not end");
            if (game.View.MazeWaiting != 0)
                throw new InvalidOperationException("The land was not rebuilt by the end of the slide");
            for (int i = 0; i < 3; i++) yield return null;
            yield return Frame(tag + "08-after");
            // Look along the line that just moved: the land must be whole there.
            bool column = push.side == Maze.North || push.side == Maze.South;
            float line = column ? Maze.Centre(Maze.Index(push.line, 0)).x : Maze.Centre(Maze.Index(0, push.line)).z;
            var back = column ? new Vector3(line + 4, 13, -34) : new Vector3(-34, 13, line + 4);
            var ahead = column ? new Vector3(line, 0, 4) : new Vector3(4, 0, line);
            yield return Pause(() => Still(tag + "09-moved-line", back, ahead, 52));

            // Then the rest of the round.
            int shots = 0, limit = game.State.tick + Rules.Rate * 60 * 14;
            pushes = 1;
            while (game.ScreenPage != Page.Finish)
            {
                if (game.State.tick > limit)
                    throw new InvalidOperationException("The round did not end. Treasures left: " + game.State.maze.left);
                if (game.ScreenPage == Page.Play)
                {
                    Drive(true);
                    if (shots < 3 && game.State.tick > frozen + (shots + 1) * Rules.Rate * 25)
                        yield return Frame(tag + "10-play-" + ++shots);
                }
                else if (game.ScreenPage == Page.Plan) Choose();
                yield return null;
            }
            var board = game.State.maze;
            int found = 0;
            foreach (int score in board.score) found += score;
            if (board.left != 0 || found != Maze.Treasures)
                throw new InvalidOperationException("The scores do not add up");
            yield return Frame(tag + "11-finish");
            Debug.Log($"ISLAND_MAZE_ROUND {realm}: {game.State.tick / (float)Rules.Rate:F0} s, {pushes} pushes, " +
                $"scores {board.score[0]} {board.score[1]} {board.score[2]} {board.score[3]}");

            if (realm == Realm.Forest)
            {
                // Play again, then leave in the middle of a round.
                yield return Finger("Again");
                yield return Until(() => game.ScreenPage == Page.Play, "The play again button did not start a round");
                if (game.State.maze.left != Maze.Treasures)
                    throw new InvalidOperationException("A new round did not start");
                for (int i = 0; i < 20; i++) yield return null;
                yield return Frame(tag + "12-again");
                // Push a treasure off the board. The play screen says where it went.
                for (int i = 0; i < 260 && game.ScreenPage == Page.Play; i++)
                {
                    Drive(false);
                    yield return null;
                }
                game.Hud.Move(Vector2.zero);
                yield return null;
                var drop = Dropping();
                yield return Finger("Push");
                yield return Until(() => game.ScreenPage == Page.Plan, "The push button did not open the push view");
                // A tap on an arrow pushes its line at once.
                yield return Finger("Arrow " + drop.side + " " + drop.line);
                yield return Until(() => game.State.maze.phase == Phase.Sliding, "A tap on an arrow did not push its line");
                yield return Until(() => game.ScreenPage == Page.Play, "The slide did not end");
                if (game.State.maze.spare.loot == Loot.None)
                    throw new InvalidOperationException("The treasure did not ride off with its tile");
                for (int i = 0; i < 6; i++) yield return null;
                yield return Frame(tag + "13-fallen");
                yield return Finger("Pause");
                yield return Until(() => game.ScreenPage == Page.Pause, "The pause button did not pause");
                yield return Frame(tag + "14-pause");
                yield return Finger("Leave");
                yield return Until(() => game.ScreenPage == Page.Confirm, "The home button did not ask first");
                yield return Frame(tag + "15-confirm");
            }
            // The result screen and the question before leaving both call their way out Home.
            yield return Finger("Home");
            yield return Until(() => game.ScreenPage == Page.Home, "The home button did not leave the maze");
            if (game.View.Maze || game.State.mode != Mode.Survival)
                throw new InvalidOperationException("The island did not come back");
            for (int i = 0; i < 5; i++) yield return null;
            yield return Frame(tag + "16-home");
        }

        // Steer the way a careful child would: to the nearest treasure in reach, and
        // a push when there is none.
        void Drive(bool push)
        {
            var state = game.State;
            var want = pilot.Decide(state, 0).move;
            var forward = World.Surface.Direction(game.View.camera.Yaw);
            game.Hud.Move(want.LengthSquared > 0
                ? new Vector2(forward.Right.Dot(want.Unit), forward.Dot(want.Unit)) : Vector2.zero);
            if (!push || state.maze.phase != Phase.Running || state.maze.meter[0] < Maze.MeterFull) return;
            Maze.Flood(state.maze, Maze.Cell(state.players[0].position), reach);
            for (int i = 0; i < Maze.Count; i++)
                if (reach[i] >= 0 && state.maze.tiles[i].loot != Loot.None) return;
            game.Hud.Move(Vector2.zero);
            game.Hud.Push();
        }

        // A push that drops a treasure off the far end of its line.
        Push Dropping()
        {
            var board = game.State.maze;
            for (int side = 0; side < 4; side++)
                for (int line = 0; line < Maze.Side; line++)
                {
                    var push = new Push(side, line, board.spare.turn);
                    if (!Maze.Allowed(board, push)) continue;
                    var after = Maze.Copy(board);
                    Maze.Shift(after, push);
                    if (after.spare.loot != Loot.None) return push;
                }
            throw new InvalidOperationException("No push drops a treasure off this board");
        }

        // One finger down and up on the middle of a control that is on screen.
        IEnumerator Finger(string name)
        {
            // A screen that has just changed is laid out late in the frame, after this code
            // runs. Two frames on, what is found here is what is really on screen.
            yield return null;
            yield return null;
            VisualElement target = null;
            for (int wait = 0; wait < 40 && target == null; wait++)
            {
                foreach (var e in game.Kit.safe.Query<VisualElement>(name).ToList())
                    if (e is not Stamp && e.worldBound.width > 0 && e.worldBound.height > 0 && Seen(e))
                    {
                        target = e;
                        break;
                    }
                if (target == null) yield return null;
            }
            if (target == null)
                throw new InvalidOperationException("Nothing on screen to tap called " + name);
            Vector2 size = game.Kit.safe.panel.visualTree.layout.size, middle = target.worldBound.center;
            var at = new Vector2(Screen.width * middle.x / size.x, Screen.height * (1 - middle.y / size.y));
            int id = ++finger;
            Contact(id, at, TouchPhase.Began);
            yield return null;
            yield return null;
            Contact(id, at, TouchPhase.Ended);
            yield return null;
            yield return null;
            yield return null;
        }

        // A place on the panel, as the place on the screen a finger would touch.
        Vector2 Glass(Vector2 at)
        {
            Vector2 size = game.Kit.safe.panel.visualTree.layout.size;
            return new Vector2(Screen.width * at.x / size.x, Screen.height * (1 - at.y / size.y));
        }

        // The way tiles move on the panel, where y runs down, when the spare comes in from this side.
        static Vector2 Inward(int side) => side == Maze.North ? Vector2.up : side == Maze.South ? Vector2.down :
            side == Maze.East ? Vector2.left : Vector2.right;

        // One finger down on a control and held there for a picture, then slid off it and lifted.
        IEnumerator Rest(string name, string picture)
        {
            yield return null;
            yield return null;
            var target = game.Kit.safe.Q<VisualElement>(name);
            if (target == null || !Seen(target))
                throw new InvalidOperationException("Nothing on screen to rest a finger on called " + name);
            Vector2 middle = target.worldBound.center, away = middle - 90 * Inward(int.Parse(name.Split(' ')[1]));
            int id = ++finger;
            Contact(id, Glass(middle), TouchPhase.Began);
            yield return Until(() => game.Dialogs.Slid > .3f, "A finger resting on an arrow did not start its line off");
            yield return Frame(picture);
            Contact(id, Glass(away), TouchPhase.Moved);
            yield return null;
            yield return null;
            Contact(id, Glass(away), TouchPhase.Ended);
            for (int i = 0; i < 20; i++) yield return null;
        }

        // One finger down on a tile in the middle of a line, dragged this part of a tile the way
        // the push goes, held for a picture, then lifted.
        IEnumerator Swipe(Push push, float part, string picture)
        {
            yield return null;
            yield return null;
            var map = game.Kit.safe.Q<VisualElement>("Maze board");
            if (map == null || !Seen(map))
                throw new InvalidOperationException("No map on screen to drag a line on");
            bool column = (push.side & 1) == 0;
            int at = column ? Maze.Index(push.line, 4) : Maze.Index(4, push.line);
            Rect area = map.worldBound;
            float pitch = area.width / Maze.Side;
            // Panel y runs down the screen, and row 0 is at the bottom of the map.
            var from = new Vector2(area.xMin + (at % Maze.Side + .5f) * pitch, area.yMax - (at / Maze.Side + .5f) * pitch);
            var way = Inward(push.side);
            int id = ++finger;
            Contact(id, Glass(from), TouchPhase.Began);
            yield return null;
            yield return null;
            const int moves = 10;
            for (int i = 1; i <= moves; i++)
            {
                Contact(id, Glass(from + way * (part * pitch * i / moves)), TouchPhase.Moved);
                yield return null;
            }
            for (int i = 0; i < 4; i++) yield return null;
            if (picture != null)
                yield return Frame(picture);
            Contact(id, Glass(from + way * (part * pitch)), TouchPhase.Ended);
            yield return null;
            yield return null;
            yield return null;
        }

        void Contact(int id, Vector2 at, TouchPhase phase) => InputSystem.QueueStateEvent(fingers,
            new TouchState { touchId = id, phase = phase, position = at, pressure = phase == TouchPhase.Ended ? 0 : 1 });

        static bool Seen(VisualElement e)
        {
            for (; e != null; e = e.parent)
                if (e.resolvedStyle.display == DisplayStyle.None || e.resolvedStyle.visibility == Visibility.Hidden)
                    return false;
            return true;
        }

        // A tap that does nothing must fail the run, not hang it.
        IEnumerator Until(Func<bool> done, string otherwise)
        {
            for (int i = 0; i < 1800; i++)
            {
                if (done()) yield break;
                yield return null;
            }
            throw new InvalidOperationException(otherwise);
        }

        void Choose()
        {
            if (game.State.maze.phase != Phase.Planning) return;
            var push = Maze.Advise(game.State, 0, salt++);
            if (game.Dialogs.Send(push)) pushes++;
        }

        // The game stands still while the camera leaves the hunter.
        IEnumerator Pause(Func<IEnumerator> pictures)
        {
            game.Hud.Move(Vector2.zero);
            game.Hud.Pause();
            var panel = game.Kit.safe.parent;
            panel.style.display = DisplayStyle.None;
            float lens = game.View.camera.Camera.fieldOfView;
            yield return pictures();
            game.View.camera.Camera.fieldOfView = lens;
            panel.style.display = DisplayStyle.Flex;
            game.Dialogs.Back();
        }

        IEnumerator Still(string name, Vector3 eye, Vector3 target, float fov)
        {
            var view = game.View;
            view.camera.Camera.fieldOfView = fov;
            view.camera.Pose(eye, Quaternion.LookRotation(target - eye), target);
            view.Compose(game.State, view.Time, eye, target, true);
            // No hunter is the subject here, so nothing is cut away for one.
            Shader.SetGlobalVector("_IslandEye", eye + Vector3.up * .25f);
            yield return Frame(name);
        }

        IEnumerator Stills(string tag)
        {
            var at = World.MazeLand.At(game.Player.position);
            var facing = World.Surface.Flat(game.Player.facing);
            yield return Pause(() => Set());
            IEnumerator Set()
            {
                yield return Still(tag + "above", new Vector3(0, 46, -40), new Vector3(0, 0, -4), 50);
                yield return Still(tag + "lane", at + Vector3.up * 1.5f - facing * 1.2f, at + Vector3.up * 1.2f + facing * 6, 60);
                yield return Still(tag + "over", at + Vector3.up * 9 - facing * 9, at + facing * 3, 52);
                yield return Still(tag + "north", new Vector3(1, 5, 6), new Vector3(0, 5.5f, 40), 56);
                yield return Still(tag + "east", new Vector3(6, 5, -1), new Vector3(40, 5.5f, 0), 56);
            }
        }
    }
}
#endif
