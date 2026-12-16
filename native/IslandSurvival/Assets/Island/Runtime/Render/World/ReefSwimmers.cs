using Island.Art;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    sealed partial class ReefWildlife
    {
        static void Eye(Batch b, Vector3 center, Vector3 outward, float radius)
        {
            b.Puff(center, Vector3.one * radius, C(0x08233e, 0), 12, 8);
            b.Puff(center + radius * (.76f * outward + .48f * Up + .14f * Forward),
                Vector3.one * radius * .242f, C(0xffffff, 0), 7, 4);
        }

        static Batch Turtle()
        {
            var b = new Batch();
            var green = C(0x66ac5d, 0);
            var amber = C(0xffd874, 0);
            var shell = C(0xa8a443, 0);
            // Join the olive carapace to the cream plastron at a narrow
            // amber ridge. Both surfaces use one shared, closed silhouette.
            const int sides = 32;
            for (int j = 0; j <= 16; j++)
            {
                float angle = (j - 8) * PI / 16;
                float height = j > 8 ? .341f : .228f;
                float radius = Cos(angle);
                var plate = j > 8 ? shell : j == 8 ? amber : C(0xffedb4, 0);
                for (int i = 0; i < sides; i++)
                {
                    float phi = i * Batch.Tau / sides;
                    var v = new Vector3(Cos(phi) * radius, Sin(angle), Sin(phi) * radius);
                    var n = new Vector3(v.x / .648f, v.y / height, v.z / .836f).normalized;
                    b.Vertex(Vector3.Scale(v, new Vector3(.648f, height, .836f)), n, plate);
                    if (j == 0)
                        continue;
                    int row = (j - 1) * sides;
                    int a = row + i, next = row + (i + 1) % sides;
                    if (j > 1) b.Tri(a, a + sides, next);
                    if (j < 16) b.Tri(next, a + sides, next + sides);
                }
            }

            // Place separate raised scutes on an ellipsoid. A fine gold seam
            // between the plates picks up the moving highlights.
            int Vertex(float u, float v, float rise, Color color)
            {
                float y = Sqrt(Max(.004f, 1 - u * u - v * v));
                var n = new Vector3(u * .58f, y, v * .43f).normalized;
                var p = new Vector3(.654f * u, .349f * y, .849f * v);
                return b.Vertex(p + n * rise, n, color);
            }
            for (int col = -3; col <= 3; col++)
                for (int row = -3; row <= 3; row++)
                {
                    float u = col * .296f;
                    float v = (row + .5f * (col & 1)) * .341f;
                    if (u * u + v * v > .9f)
                        continue;
                    var tint = Color.Lerp(C(0x166547, 0), C(0x619c42, 0), .5f + .48f * Cos(row * 3.7f + col));
                    int center = Vertex(u, v, .031f, Dye(tint, 1.31f));
                    for (int j = 0; j < 6; j++)
                    {
                        float a = j * PI / 3;
                        float x = u + .182f * Cos(a), z = v + .182f * Sin(a);
                        float s = Max(1, Sqrt(x * x + z * z));
                        Vertex(x / s, z / s, .009f, tint);
                        b.Tri(center, center + (j + 1) % 6 + 1, center + j + 1);
                    }
                }

            // Rounded snout, warm lower jaw and olive freckles.
            b.Puff(Forward * .737f, new Vector3(.216f, .176f, .247f), green, 12, 6);
            var head = new Vector3(0, .103f, .93f);
            b.Puff(head, new Vector3(.315f, .262f, .356f), green, 18, 10);
            b.Puff(head + Forward * .102f - Up * .111f, new Vector3(.28f, .145f, .29f),
                C(0xfde39a, 0), 18, 8);
            var dark = C(0x206549, 0);
            for (int sign = -1; sign <= 1; sign += 2)
            {
                var side = Across * sign;
                Eye(b, head + side * .24f + Up * .063f + Forward * .183f, (side + .47f * Forward).normalized, .089f);
                b.Puff(head + side * .063f + Forward * .347f + Up * .018f,
                    Vector3.one * .016f, dark, 6, 4);
                for (int j = 0; j < 5; j++)
                {
                    float t = j * .29f;
                    float z = j % 2 == 0 ? -.38f : -.16f;
                    var n = (side * Cos(t) + Up * Sin(t) + z * Forward).normalized;
                    var spot = head + Vector3.Scale(n, new Vector3(.314f, .26f, .351f));
                    b.Puff(spot, new Vector3(.036f, .008f, .049f), C(0x4d913e, 0), 7, 4, 0, 0,
                        Quaternion.FromToRotation(Up, n));
                }
                Flipper(b, new Vector3(.48f * sign, 0, .382f), sign, .94f, green);
                Flipper(b, new Vector3(.31f * sign, -.047f, -.568f), sign, .45f, green);
            }
            b.Rod(-Forward * .706f, -Forward * 1.024f, .132f, .016f, amber, green);
            return b;
        }

        static void Flipper(Batch b, Vector3 at, int sign, float span, Color tint)
        {
            int start = b.Count;
            for (int j = 0; j <= 8; j++)
            {
                float t = j / 8f;
                var v = at + span * new Vector3(sign * t, -.083f * t - .073f * Sin(PI * t),
                    .089f * Sin(PI * t) - .43f * t * t);
                float width = (.134f + .087f * Sin(PI * t)) * (1 - .93f * t * t);
                float weight = t * span;
                var color = Tip(tint, weight);
                b.Vertex(v + Forward * width * span, (Up + Forward).normalized, Dye(color, 1.24f));
                b.Vertex(v + Up * .041f * span, Up, Dye(color, .87f));
                b.Vertex(v - Forward * width * span, (Up - Forward).normalized, color);
                b.Vertex(v - Up * .059f * span, -Up, Tip(C(0xcacc70), weight));
                if (j == 0)
                    continue;
                for (int i = 0; i < 4; i++)
                {
                    int a = start + (j - 1) * 4 + i, c = a - i + (i + 1) % 4;
                    if (sign > 0)
                        b.Quad(a, a + 4, c + 4, c);
                    else
                        b.Quad(a, c, c + 4, a + 4);
                }
            }
        }

        static Batch Ray()
        {
            var b = new Batch();
            var back = C(0x2459a2, 0);
            var edge = C(0x124372, 0);
            var belly = C(0xb8eeeb, 0);
            b.Puff(Vector3.zero, new Vector3(.51f, .18f, .9f), back, 16, 7);
            b.Puff(-Up * .066f, new Vector3(.5f, .14f, .87f), belly, 16, 7);
            for (int sign = -1; sign <= 1; sign += 2)
            {
                var side = Across * sign;
                Eye(b, side * .398f + Forward * .496f + Up * .044f, side, .064f);
                b.Rod(side * .21f + Forward * .62f, side * .28f + Forward * 1.15f,
                    .139f, .05f, back, belly, 8, true);
                const int slices = 12, sections = 10;
                int previous = -1;
                for (int row = 0; row <= slices; row++)
                {
                    float u = row / (float)slices;
                    float sweep = u * u;
                    float center = .16f * Sin(u * PI) - .55f * sweep;
                    float width = .77f * (1 - .97f * u);
                    float w = u * u;
                    // Spot meshes are interleaved with the wing sections.
                    int section = b.Count;
                    for (int j = 0; j < sections; j++)
                    {
                        float a = j * Batch.Tau / sections;
                        float y = Sin(a), z = Cos(a);
                        var v = side * (1.77f * u) + Forward * (center + z * width);
                        v.y = y * width * .186f - .15f * Sin(PI * u);
                        var n = (Up * y + .17f * Forward * z).normalized;
                        var color = y >= 0 ? Color.Lerp(back, edge, u) : belly;
                        b.Vertex(v, n, Tip(color, w));
                        if (previous < 0)
                            continue;
                        int next = (j + 1) % sections;
                        if (sign > 0)
                            b.Quad(previous + j, section + j, section + next, previous + next);
                        else
                            b.Quad(previous + j, previous + next, section + next, section + j);
                    }
                    previous = section;
                    if (row < 3 || row >= 10)
                        continue;
                    for (int j = 0; j < 2; j++)
                    {
                        float z = (j == 0 ? -.34f : .28f) + .14f * Sin(row * 2.18f);
                        var at = side * (1.77f * u) + Forward * (center + z * width);
                        at.y = .176f * width - .15f * Sin(PI * u);
                        b.Puff(at, new Vector3(.054f, .018f, .041f) * (1.28f - u),
                            Tip(C(0x50ebee), w), 6, 3);
                    }
                }
            }
            var tail = -Forward * .66f;
            for (int j = 0; j < 8; j++)
            {
                var next = tail - Forward * .158f + Across * (.034f * Sin(j)) - Up * .017f;
                b.Rod(tail, next, .072f - j * .008f, .064f - j * .008f,
                    Tip(edge, .024f * j), Tip(edge, .024f * (j + 1)), 6);
                tail = next;
            }
            return b;
        }
    }
}
