using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    sealed partial class ReefGarden
    {
        static readonly float[] Levels = { -.23f, .026f, .31f, .53f, .76f, .93f, 1f };
        static readonly float[] Pillar = { 1.07f, 1, .74f, .88f, .81f, .91f, .53f };
        static readonly float[] Mound = { 1, 1, .86f, .7f, .57f, .36f, .17f };

        Color Chalk() => Color.Lerp(C(0x46648a), C(0x907078), rng.Roll);

        void Outcrops(GameState state)
        {
            foreach (var arch in Reef.Arches)
                Arch(At(arch.left), At(arch.right), arch.radius);

            foreach (var item in state.obstacles)
            {
                var foot = At(item.at);
                float radius = item.radius;
                bool tall = item.kind == ObstacleKind.Pillar;
                bool low = item.kind == ObstacleKind.Stone;
                bool entrance = item.at.z < -12.5f && Abs(item.at.x) < 5;
                bool gate = false;
                if (tall)
                    foreach (var arch in Reef.Arches)
                        if ((item.at - arch.left).LengthSquared < .01f || (item.at - arch.right).LengthSquared < .01f)
                            gate = true;

                var rock = Cell(stone, foot);
                var coral = Cell(reef, foot);
                Contact(foot, radius * 2.35f, .87f);
                float height = gate ? 2.68f : tall ? rng.Range(3.32f, 6.37f) :
                    low ? radius * .69f : radius * rng.Range(.65f, .91f);
                var crown = Limestone(rock, foot, radius, height, Chalk(), tall);
                var head = Color.Lerp(C(0xe33965), C(0xff8a32), rng.Roll);
                int count = low ? 3 : tall ? 7 : 5;
                for (int j = 0; j < count; j++)
                {
                    var dir = rng.Circle(1);
                    float width = radius * rng.Range(.21f, .48f);
                    var at = Seabed(foot + dir * radius * rng.Range(.72f, 1.1f));
                    rock.Puff(at, new Vector3(width, width * .64f, width * .91f), Chalk(), 8, 5, .127f);
                    if (low)
                        continue;
                    if (j == 0)
                        Pipes(coral, at + Up * width * .38f, width * 1.87f, C(0x9860f1));
                    else if (j == 1)
                        Fan(coral, at + Up * width * .21f, rng.Circle(1), width * 1.87f, head);
                    else if ((j & 1) == 0)
                        Kelp(at, rng.Range(.55f, 1.31f));
                    else
                        Plates(coral, at + Up * width * .33f, width * 1.46f, C(0x21d4bd));
                }
                if (low)
                    continue;

                if (tall)
                {
                    var azimuth = rng.Roll * Batch.Tau;
                    for (int j = 0; j < 12; j++)
                    {
                        float angle = azimuth + j * 2.4f;
                        var dir = new Vector3(Cos(angle), 0, Sin(angle));
                        var shelf = Vector3.Lerp(foot, crown, (j + 1) / 14f) + dir * (.71f * radius);
                        float reach = rng.Range(.37f, .74f) * radius;
                        var anchor = shelf - dir * (.18f * radius) - Up * (.12f * reach);
                        rock.Puff(anchor, new Vector3(.36f, .18f, .36f) * radius, C(0x537486), 7, 4, .116f);
                        Plates(coral, shelf, reach, j % 3 == 1 ? C(0xff9c38) : head);
                        if (j % 5 == 1)
                            Fan(coral, shelf, Vector3.Cross(dir, Up), reach * 1.29f, C(0xff5683));
                    }
                }
                if (!gate)
                {
                    Fan(coral, crown - Up * .14f, entrance ? Right : rng.Circle(1), radius * (tall ? .88f : 1.21f),
                        entrance ? (foot.x < 0 ? C(0xf23270) : C(0xff6b2c)) : head);
                    Plates(coral, crown - Up * .19f, radius * .77f, C(0xffb133));
                }
                if (entrance || radius > 1.89f)
                {
                    // Two separate low ledges keep the anemone's pale
                    // tips clear of the sloping wall behind it.
                    Vector3 Ledge(float side)
                    {
                        var p = Seabed(foot + radius * (Right * side - Forward * .849f));
                        var center = p + Up * (.051f * radius);
                        rock.Puff(center, new Vector3(.411f, .298f, .427f) * radius,
                            C(0x597083), 10, 6, .132f);
                        return center + Up * (.21f * radius);
                    }
                    Pipes(coral, Ledge(-.43f), radius * .74f, C(0xad61fc));
                    Anemone(Ledge(.44f), radius * .55f);
                }
            }
        }

        // Uneven eroded ledges, with broad feet that follow the simulation's
        // collision circle. The smaller jumpable rocks taper toward the top.
        Vector3 Limestone(Batch b, Vector3 foot, float radius, float height, Color color, bool tower)
        {
            const int sides = 12;
            float phase = rng.Roll * Batch.Tau;
            var axis = rng.Circle(radius * .132f);
            var scale = tower ? Pillar : Mound;
            int rootIndex = b.Count;
            for (int j = 0; j < Levels.Length; j++)
            {
                float t = Levels[j];
                for (int i = 0; i < sides; i++)
                {
                    float angle = Batch.Tau * i / sides + phase + .084f * Sin(6 * t + phase);
                    var dir = new Vector3(Cos(angle), 0, Sin(angle));
                    float shape = 1 + .089f * Sin(angle * 4 + t) + .076f * Cos(3 * angle - phase + t * 2);
                    float h = t * height + radius * .067f * Sin(angle * 2 - phase + t * 4.2f);
                    var at = foot + axis * t + dir * (radius * shape * scale[j]) + Up * h;
                    float slope = tower ? t > .9f ? .74f : .09f : .57f + t * .64f;
                    var n = (dir + Up * slope + Right * (.13f * Cos(angle * 2))).normalized;
                    var dye = Dye(color, (.66f + .39f * Clamp01(t * 2)) * rng.Range(.86f, 1.14f));
                    b.Vertex(at, n, dye);
                    if (j > 0)
                    {
                        int row = rootIndex + (j - 1) * sides;
                        int left = row + i, right = row + (i + 1) % sides;
                        b.Quad(left, left + sides, right + sides, right);
                    }
                }
            }
            var crown = foot + axis + Up * (height + radius * .04f);
            int peak = b.Vertex(crown, Up, color);
            for (int i = 0; i < sides; i++)
                b.Tri(peak, peak - sides + (i + 1) % sides, peak - sides + i);
            return crown;
        }

        // A continuous arched rock sleeve connects the two solid bases above
        // head height. The outer lip is a nursery for small branching corals.
        void Arch(Vector3 a, Vector3 b, float radius)
        {
            const int slices = 23, sides = 12;
            var center = (a + b) * .5f;
            var rock = Cell(stone, center);
            var coral = Cell(reef, center);
            var xAxis = new Vector3(b.x - a.x, 0, b.z - a.z).normalized;
            var normal = Vector3.Cross(xAxis, Up);
            int rootIndex = rock.Count;
            for (int j = 0; j <= slices; j++)
            {
                float t = PI * j / slices;
                float horizontal = .5f - .5f * Cos(t);
                var spine = Vector3.Lerp(a, b, horizontal) + Up * (1.71f + 3.48f * Sin(t));
                var radial = -xAxis * Cos(t) + Up * Sin(t);
                float depth = radius * (.87f - .27f * Sin(t) + .071f * Cos(t * 11));
                spine += .21f * normal * Sin(t * 5);
                for (int i = 0; i < sides; i++)
                {
                    float angle = i * Batch.Tau / sides;
                    var n = (radial * Sin(angle) + normal * Cos(angle)).normalized;
                    float rough = 1 + .078f * Sin(t * 16 + angle * 4) + .06f * Cos(3 * t + 3 * angle);
                    var v = spine + (n + normal * (.26f * Cos(angle))) * (depth * rough);
                    var color = Color.Lerp(C(0x39536a), C(0x7c827d), .54f + .46f * n.y);
                    rock.Vertex(v, n, Dye(color, rng.Range(.88f, 1.11f)));
                    if (j > 0)
                    {
                        int row = rootIndex + (j - 1) * sides;
                        int left = row + i, right = row + (i + 1) % sides;
                        rock.Quad(left, left + sides, right + sides, right);
                    }
                }
                if (j == 0 || j == slices)
                    continue;
                var growth = spine + normal * (depth * (j % 3 == 0 ? .94f : -1.05f));
                Plates(coral, growth, rng.Range(.37f, .71f), j % 3 == 2 ? C(0xffab3b) : C(0xef4380));
                if (j % 3 == 1)
                    Fan(coral, spine + radial * depth * .78f, xAxis, rng.Range(.79f, 1.28f), C(0xf64960));
                if (j % 4 == 2)
                    Pipes(coral, growth, .52f, C(0x9b59e4));
            }
        }

        void Vistas()
        {
            // Blue limestone pinnacles beyond the edge give the lagoon a
            // second depth plane. Leave breaks looking out into open water.
            var far = new Batch();
            var gardens = new Batch();
            for (int i = 0; i < 108; i++)
            {
                float a = i * Batch.Tau / 108 + .016f * Sin(i * 3.18f);
                var direction = new Vector3(Cos(a), 0, Sin(a));
                var foot = direction * (Forest.Radius + rng.Range(7.4f, 12.1f)) - Up * 5.4f;
                float width = rng.Range(2.17f, 4.54f);
                float height = 7.29f + 4.65f * Sin(3 * a + 1) + rng.Range(-1.56f, 1.35f);
                var crown = Limestone(far, foot, width, height, C(0x374e7a), true);
                if (crown.y > -.75f)
                {
                    Plates(gardens, crown - Up * .54f, width, C(0x2f8e8b));
                    Fan(gardens, crown - Up * .3f, Vector3.Cross(direction, Up), 1.54f, C(0xd14b79));
                }
                if ((i & 1) == 0)
                    Limestone(far, foot + direction * 8, width * 1.8f, rng.Range(8, 14.1f), C(0x234976), true);
            }
            far.Draw(paint, root, "Outer lagoon", paint.Material("ReefStone"), false);
            gardens.Draw(paint, root, "Outer reef", paint.Material("ReefLife"), false);
        }
    }
}
