#if ISLAND_REVIEW || UNITY_EDITOR
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using Island.Simulation;
using Island.UI;
using UnityEngine;
using UnityEngine.Profiling;

namespace Island
{
    // Runs the actual render loop, camera, NPC, HUD, effects, pickups and encounters.
    // Drive ordinary game inputs and measure elapsed real time, including stalls.
    internal sealed class Soak
    {
        readonly IslandGame game;
        readonly string path;
        readonly List<float> samples = new List<float>(55000);
        readonly List<float> window = new List<float>(4100);
        readonly FrameTiming[] timings = new FrameTiming[1];
        readonly List<double> gpu = new List<double>(6000);
        readonly List<double> main = new List<double>(6000);
        readonly List<double> render = new List<double>(6000);
        readonly List<double> wait = new List<double>(6000);
        int visits;
        readonly List<Point> route = new List<Point>();

        public Soak(IslandGame game, string output)
        {
            this.game = game;
            var realm = game.State.realm;
            path = Path.Combine(output, (realm == Realm.Forest ? "" : realm + "-") + "performance.csv");
            // Same round trip through the new southern district in every
            // world before the landmark loop. Leave the starting view intact.
            route.AddRange(new[] { new Point(0, -32), new Point(0, -44), new Point(0, -56),
                new Point(0, -44), new Point(0, -32), Forest.Start });
            if (realm == Realm.Reef)
            {
                // Swim out through the first arch, cross under the west arch
                // and follow the shoals around the edge to the third one.
                route.AddRange(new[] { Forest.Rival, new Point(0, 1.4f), new Point(-5, 6), new Point(-11, 9),
                    new Point(-11, 17), new Point(-5, 22), new Point(4, 21), new Point(11, 16),
                    new Point(17, 11), new Point(22, 5), new Point(22, -5), new Point(16, -14),
                    new Point(9, -20), Forest.Start });
                return;
            }
            if (realm == Realm.City)
            {
                // Enter the station, visit the square and return via the shops.
                route.AddRange(new[] { Forest.Rival, new Point(0, 1.2f), new Point(0, 7.4f),
                    new Point(0, 12.75f), new Point(-7, 12.75f), new Point(-16, 12.75f),
                    new Point(-16, 1.8f), new Point(-16.2f, -9.55f), new Point(-11, -10.2f),
                    new Point(-5.7f, -10.6f), new Point(0, -10.6f), Forest.Start });
                return;
            }
            // From spawn, circle the grove and come back by the east shore.
            var trail = Forest.TrailPoints;
            for (int i = 2; i < trail.Count; i++)
                route.Add(trail[i]);
            foreach (var p in Forest.ShorePoints)
            {
                route.Add(p);
                if (p.x == Forest.Start.x && p.z == Forest.Start.z)
                    break;
            }
        }

        void Report(string label, List<float> frames)
        {
            frames.Sort();
            double total = 0;
            int late = 0;
            foreach (float f in frames)
            {
                total += f;
                if (f > 1000f / 30)
                    late++;
            }
            float At(float p) => frames[(int)((frames.Count - 1) * p)];
            string row = string.Format(CultureInfo.InvariantCulture,
                "{0},{1},{2:F2},{3:F2},{4:F2},{5:F2},{6:F2},{7:F2},{8},{9},{10},{11},{12},{13},{14}",
                label, frames.Count, total / 1000, frames.Count * 1000 / total, At(.5f), At(.95f), At(.99f), At(1),
                late, Application.targetFrameRate, Profiler.GetTotalAllocatedMemoryLong() / 1048576,
                GC.GetTotalMemory(false) / 1048576, game.State.tick, game.Player.knockouts, visits);
            File.AppendAllText(path, row + "\n");
            Debug.Log("ISLAND_PERFORMANCE " + row);
        }

        public IEnumerator Run(int seconds)
        {
            if (game.ScreenPage != Page.Play || game.ReviewDelta != 0)
                throw new InvalidOperationException("Expected real-time play");
            File.WriteAllText(path,
                "period,frames,seconds,fps,p50ms,p95ms,p99ms,maxms,over33ms,target,allocatedMiB,managedMiB,tick,knockouts,waypoints\n");
            double hz = Screen.currentResolution.refreshRateRatio.value;
            bool profile = FrameTimingManager.IsFeatureEnabled();
            Debug.Log($"Metal review: {SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}, {seconds}s, {hz:F2} Hz, vSync {QualitySettings.vSyncCount}");
            var start = Time.realtimeSinceStartupAsDouble;
            var previous = start;
            int point = 0, minute = 1;
            int lastAdvance = 0;
            float farthest = 0;
            while (previous - start < seconds)
            {
                if (game.ScreenPage == Page.End)
                {
                    game.Dialogs.Again();
                    point = 0;
                    lastAdvance = 0;
                }
                if (game.ScreenPage != Page.Play)
                    throw new InvalidOperationException("Soak interrupted by " + game.ScreenPage);
                var me = game.Player;
                farthest = Mathf.Max(farthest, me.position.Length);
                bool approach = ReviewRoute.Threat(game.State, 4.3f, out var near);
                var delta = route[point] - me.position;
                if (delta.Length < .5f)
                {
                    visits++;
                    point = (point + 1) % route.Count;
                    lastAdvance = game.State.tick;
                    delta = route[point] - me.position;
                }
                if (game.State.tick - lastAdvance > Rules.Rate * 14)
                {
                    if (me.hasTeleport && me.teleportCooldown == 0)
                        game.Dialogs.Warp(route[point]);
                    else
                        point = (point + 1) % route.Count;
                    lastAdvance = game.State.tick;
                }
                Point direction = (approach ? near : delta).Unit;
                var forward = World.Surface.Direction(game.View.camera.Yaw);
                game.Hud.Strike(approach);
                game.Hud.Move(new Vector2(forward.Right.Dot(direction), forward.Dot(direction)));
                yield return null;
                var now = Time.realtimeSinceStartupAsDouble;
                float ms = (float)((now - previous) * 1000);
                samples.Add(ms);
                window.Add(ms);
                if (profile && samples.Count % 10 == 0)
                {
                    FrameTimingManager.CaptureFrameTimings();
                    if (FrameTimingManager.GetLatestTimings(1, timings) > 0)
                    {
                        var f = timings[0];
                        gpu.Add(f.gpuFrameTime);
                        main.Add(f.cpuMainThreadFrameTime);
                        render.Add(f.cpuRenderThreadFrameTime);
                        wait.Add(f.cpuMainThreadPresentWaitTime);
                    }
                }
                if (now - start >= minute * 60)
                {
                    Report("minute-" + minute++, window);
                    window.Clear();
                }
                previous = now;
            }
            if (window.Count > 0)
                Report("partial", window);
            Report("all", samples);
            if (gpu.Count > 0)
                Debug.Log($"ISLAND_TIMINGS {gpu.Count} samples, p50/p95 ms: GPU {Pair(gpu)}, main {Pair(main)}, render {Pair(render)}, present wait {Pair(wait)}");
            // Report all frames, including the interruption. Don't count a
            // suspended run as evidence of continuous real-time play.
            if (samples[samples.Count - 1] >= 2000)
                throw new InvalidOperationException("Rendering stopped for at least two seconds. Repeat with the game visible.");
            if (visits < seconds / 10)
                throw new InvalidOperationException("Too few waypoints reached: " + visits);
            if (seconds >= 45 && farthest < 55)
                throw new InvalidOperationException("Did not reach outer district. Distance " + farthest);
            Debug.Log($"ISLAND_SOAK_PASSED visits={visits} farthest={farthest:F1}m");
        }

        static string Pair(List<double> values)
        {
            values.Sort();
            return FormattableString.Invariant($"{values[values.Count / 2]:F2}/{values[(int)(values.Count * .95)]:F2}");
        }
    }
}
#endif
