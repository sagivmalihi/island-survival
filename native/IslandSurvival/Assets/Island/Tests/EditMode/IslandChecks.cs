using Island.Input;
using Island.Simulation;
using Island.UI;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.UIElements;

namespace Island.Tests
{
    public class IslandChecks
    {
        [Test]
        public void AJsonRoundTripInUnityPreservesTheNextMinute()
        {
            GameState state = Rules.Start("אלה 72!", 72, true, Outfit.Fox);
            var runner = new Runner();
            var commands = new Intent?[] { new Intent { move = new Point(0, 1), attack = true }, null };
            for (int i = 0; i < 155; i++)
                runner.Step(state, commands);
            string data = JsonUtility.ToJson(state);
            StringAssert.DoesNotContain("Photo", data);
            var copy = JsonUtility.FromJson<GameState>(data);
            Assert.That(JsonUtility.ToJson(copy), Is.EqualTo(data));
            var restored = new Runner();
            for (int i = 0; i < 1800; i++)
            {
                runner.Step(state, commands);
                restored.Step(copy, commands);
            }
            Assert.That(JsonUtility.ToJson(copy), Is.EqualTo(JsonUtility.ToJson(state)));
        }

        [TestCase(0, false, "2154")]
        [TestCase(0, true, "5421")]
        [TestCase(90, false, "5241")]
        [TestCase(90, true, "2514")]
        [TestCase(180, false, "4512")]
        [TestCase(270, false, "1425")]
        public void CameraUsesOnlyTheMiddleSquareAndMirrorsThePreview(int rotation, bool flipped, string expected)
        {
            // Rows 0 1 2 9 and 0 4 5 9. The outer columns must never appear.
            var source = new Color32[8];
            int[] pixels = { 0, 1, 2, 9, 0, 4, 5, 9 };
            for (int i = 0; i < pixels.Length; i++)
                source[i].r = (byte)pixels[i];
            var output = new Color32[4];
            BadgeCamera.Crop(source, 4, 2, rotation, flipped, output, 2);
            for (int i = 0; i < output.Length; i++)
                Assert.That(output[i].r, Is.EqualTo((byte)(expected[i] - '0')));
        }

        [TestCase(182)]
        [TestCase(538)]
        public void MapProjectionIsInvertibleAtBothScales(int size)
        {
            var panel = new VisualElement();
            var map = new IslandMap(panel, null, size, size > 200);
            var state = Rules.Start("אלה", 72);
            foreach (var pickup in state.pickups)
                Assert.That((map.Unproject(map.Pixel(pickup.at)) - pickup.at).Length, Is.LessThan(.00001f));
            Assert.That(map.Pixel(new Point(0, 10)).y, Is.LessThan(map.Pixel(default).y));
        }

        [Test]
        public void TapSurvivesAFrameAndDoesNotRepeatOrLeakAcrossPause()
        {
            var c = new Controls();
            var people = Rules.Start("אלה", 72).players;
            Intent Read() => c.Take(0, people[0], people[1]);
            c.Attack(true);
            c.Attack(false);
            c.Jump(true);
            c.Jump(false);
            var tap = Read();
            Assert.That(tap.attack && tap.jump, Is.True);
            var next = Read();
            Assert.That(next.attack || next.jump, Is.False);
            c.Attack(true);
            c.Jump(true);
            c.Warp(new Point(1, 1));
            c.stickRun = true;
            c.Cancel();
            var result = Read();
            Assert.That(result.attack, Is.False);
            Assert.That(result.jump || result.run || c.stickRun, Is.False);
            Assert.That(result.teleport, Is.Null);
        }

        [Test]
        public void HoldingTheStarFacesANearbyRivalButAllowsRunningAway()
        {
            var c = new Controls();
            var people = Rules.Start("אלה", 72).players;
            people[1].position = people[0].position + new Point(-2, 0);
            c.Attack(true);
            Assert.That(c.Take(0, people[0], people[1]).move.x, Is.LessThan(0));
            c.stick = Vector2.right;
            c.Read(true, Gear.Sword, Outfit.Dragon, false);
            Assert.That(c.Take(0, people[0], people[1]).move.x, Is.EqualTo(1));
        }

        [Test]
        public void FrameLimitNeedsTwoConsecutiveSlowWindowsAndResetsOnRestart()
        {
            var rate = new FramePacing();
            void Report(int frames, int fps)
            {
                for (int i = 0; i < frames; i++)
                    rate.Observe(1f / fps);
            }
            Report(400, 60);
            Report(90, 30);
            Assert.That(rate.Target, Is.EqualTo(60));
            Report(600, 60);
            Assert.That(rate.Target, Is.EqualTo(60));
            Report(390, 30);
            Report(600, 60);
            Assert.That(rate.Target, Is.EqualTo(30));
            rate.Reset();
            Assert.That(rate.Target, Is.EqualTo(60));
        }
    }
}
