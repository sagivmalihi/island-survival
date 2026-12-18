using System.Collections;
using System.Linq;
using Island.Simulation;
using Island.UI;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

namespace Island.Tests
{
    public class MazeChecks
    {
        IslandGame game;

        [UnitySetUp]
        public IEnumerator Home()
        {
            yield return SceneManager.LoadSceneAsync("Forest");
            yield return null;
            game = Object.FindAnyObjectByType<IslandGame>();
            Assert.That(game.ScreenPage, Is.EqualTo(Page.Home));
        }

        IEnumerator Enter(Realm realm)
        {
            game.Home.Begin();
            game.Dialogs.Hunt(realm);
            yield return new WaitUntil(() => game.ScreenPage == Page.Play);
            Assert.That(game.View.Maze, Is.True);
            Assert.That(game.State.mode, Is.EqualTo(Mode.Maze));
            Assert.That(game.View.actors.Length, Is.EqualTo(Maze.Hunters));
        }

        // Every wall you see stands where the rules stop you, and nowhere else.
        void TheLandMatchesTheBoard()
        {
            var board = game.State.maze;
            var walls = game.View.scene.GetComponentsInChildren<MeshFilter>(true)
                .Where(f => f.sharedMesh && f.sharedMesh.name == "Maze wall").ToArray();
            Assert.That(walls.Length, Is.EqualTo(Maze.Count));
            const int bands = Maze.Side * 3;
            // The height of the walls over the middle of every band, from the triangles themselves.
            var top = new float[bands * bands];
            float Middle(int band) => (Maze.Low(band) + Maze.High(band)) * .5f;
            int Clamped(float at) => Maze.Band(Mathf.Clamp(at, -Maze.Half + .01f, Maze.Half - .01f));
            foreach (var filter in walls)
            {
                var points = filter.sharedMesh.vertices;
                var corners = filter.sharedMesh.triangles;
                for (int t = 0; t < corners.Length; t += 3)
                {
                    Vector3 a = points[corners[t]], b = points[corners[t + 1]], c = points[corners[t + 2]];
                    float area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
                    if (Mathf.Abs(area) < 1e-6f) continue;
                    for (int bz = Clamped(Mathf.Min(a.z, b.z, c.z)); bz <= Clamped(Mathf.Max(a.z, b.z, c.z)); bz++)
                        for (int bx = Clamped(Mathf.Min(a.x, b.x, c.x)); bx <= Clamped(Mathf.Max(a.x, b.x, c.x)); bx++)
                        {
                            float x = Middle(bx), z = Middle(bz);
                            float u = ((b.x - x) * (c.z - z) - (c.x - x) * (b.z - z)) / area;
                            float v = ((c.x - x) * (a.z - z) - (a.x - x) * (c.z - z)) / area;
                            if (u < 0 || v < 0 || u + v > 1) continue;
                            float y = u * a.y + v * b.y + (1 - u - v) * c.y;
                            top[bx + bz * bands] = Mathf.Max(top[bx + bz * bands], y);
                        }
                }
            }
            for (int bz = 0; bz < bands; bz++)
                for (int bx = 0; bx < bands; bx++)
                {
                    bool solid = Maze.Solid(board, bx, bz);
                    float y = top[bx + bz * bands];
                    if (solid) Assert.That(y, Is.GreaterThan(1.4f), $"a wall is missing at band {bx}, {bz}");
                    else Assert.That(y, Is.LessThan(.5f), $"a wall blocks the open band {bx}, {bz}");
                }
        }

        [UnityTest]
        public IEnumerator TheLandFollowsEveryPushInAllThreeMazes()
        {
            foreach (var realm in new[] { Realm.Forest, Realm.Reef, Realm.City })
            {
                yield return Enter(realm);
                Assert.That(game.View.scene.GetComponentsInChildren<MeshFilter>(true)
                    .Count(f => f.sharedMesh && f.sharedMesh.name == "Maze ground"), Is.EqualTo(Maze.Count));
                TheLandMatchesTheBoard();
                for (int round = 0; round < 3; round++)
                {
                    game.State.maze.meter[0] = Maze.MeterFull;
                    game.Hud.Push();
                    yield return new WaitUntil(() => game.ScreenPage == Page.Plan);
                    Assert.That(game.State.maze.phase, Is.EqualTo(Phase.Planning));
                    var hunters = game.State.players.Select(p => p.position).ToArray();
                    for (int i = 0; i < 20; i++) yield return null;
                    for (int i = 0; i < hunters.Length; i++)
                        Assert.That(game.State.players[i].position, Is.EqualTo(hunters[i]), "frozen while the push view is open");
                    game.Dialogs.Shove(Maze.Advise(game.State, 0, (uint)round));
                    yield return new WaitUntil(() => game.ScreenPage == Page.Play);
                    Assert.That(game.State.maze.meter[0], Is.LessThan(Maze.MeterFull));
                    Assert.That(game.View.MazeWaiting, Is.Zero);
                    TheLandMatchesTheBoard();
                }
                game.Hud.Pause();
                game.Dialogs.Navigate(Page.Confirm);
                game.Dialogs.Navigate(Page.Home);
                yield return new WaitUntil(() => game.ScreenPage == Page.Home);
                Assert.That(game.View.Maze, Is.False);
                Assert.That(game.State.mode, Is.EqualTo(Mode.Survival));
                Assert.That(game.View.actors.Length, Is.EqualTo(Rules.Slots));
            }
        }

        [UnityTest]
        public IEnumerator BackingOutOfThePushViewKeepsThePush()
        {
            yield return Enter(Realm.Forest);
            game.Hud.Push();
            yield return new WaitUntil(() => game.ScreenPage == Page.Plan);
            var before = JsonUtility.ToJson(game.State.maze.tiles[17]);
            game.Dialogs.Back();
            yield return new WaitUntil(() => game.ScreenPage == Page.Play);
            Assert.That(game.State.maze.phase, Is.EqualTo(Phase.Running));
            Assert.That(game.State.maze.meter[0], Is.EqualTo(Maze.MeterFull));
            Assert.That(JsonUtility.ToJson(game.State.maze.tiles[17]), Is.EqualTo(before));
        }

        [UnityTest]
        public IEnumerator TheRoundEndsWithTheScoresAndCanStartAgain()
        {
            yield return Enter(Realm.City);
            // Leave one treasure, under the player's feet.
            var board = game.State.maze;
            int here = Maze.Cell(game.Player.position);
            for (int i = 0; i < Maze.Count; i++)
            {
                if (board.tiles[i].loot == Loot.None) continue;
                board.tiles[i].loot = Loot.None;
                board.score[1]++;
            }
            board.score[1]--;
            board.tiles[here].loot = Loot.Crown;
            board.left = 1;
            var centre = Maze.Centre(here);
            float time = 0;
            while (game.ScreenPage != Page.Finish && time < 20)
            {
                var want = centre - game.Player.position;
                var forward = World.Surface.Direction(game.View.camera.Yaw);
                game.Hud.Move(want.LengthSquared > .01f
                    ? new Vector2(forward.Right.Dot(want.Unit), forward.Dot(want.Unit)) : Vector2.zero);
                time += Time.unscaledDeltaTime;
                yield return null;
            }
            Assert.That(game.ScreenPage, Is.EqualTo(Page.Finish));
            Assert.That(board.left, Is.Zero);
            Assert.That(board.score.Sum(), Is.EqualTo(Maze.Treasures));
            Assert.That(board.score[0], Is.EqualTo(1));
            game.Dialogs.Again();
            yield return new WaitUntil(() => game.ScreenPage == Page.Play);
            Assert.That(game.State.maze.left, Is.EqualTo(Maze.Treasures));
            Assert.That(game.State.maze.score.Sum(), Is.Zero);
        }
    }
}
