using Island.Art;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;

namespace Island.World
{
    public sealed partial class CityView
    {
        // Shards bounded by the recessed pane. Light only catches a few edges.
        static void Shards(Front f, float u, float y, float depth, float width, float height, int seed)
        {
            var rng = new Scatter(seed);
            float w = width * rng.Range(.57f, 1);
            float h = height * rng.Range(.54f, 1);
            var shift = f.x * (width - w) * rng.Range(-1, 1) + up * (height - h) * rng.Range(-1, 1);
            var center = f.P(u, y, depth);
            var hole = center + shift;
            var start = hole + f.x * w;
            var last = start;
            var glint = C(0xc4ded2, Metal);
            var shade = C(0x2c343a, .54f);
            var recess = C(0x4f4946, .54f);
            int count = 13 + rng.Index(8);
            int hub = f.b.Vertex(hole, f.n, Cavity);
            int previous = f.b.Vertex(start, f.n, shade);
            for (int i = 1; i <= count; i++)
            {
                float a = i * Batch.Tau / count;
                float r = rng.Range(i % 2 == 0 ? .37f : .72f, 1);
                var next = i == count ? start
                    : hole + r * (f.x * Cos(a) * w + up * Sin(a) * h);
                int index = f.b.Vertex(next, f.n, Sin(a) < -.14f ? recess : shade);
                f.b.Tri(hub, previous, index);
                previous = index;
                if (i % 3 != 0)
                    f.Triangle(last, hole + (last - hole) * 1.078f + f.n * .002f, next, i % 2 == 0 ? glint : Iron);
                if (i % 4 == 0)
                {
                    var tip = center + f.x * (width * Cos(a)) + up * (height * Sin(a));
                    var joint = (tip + next) * .5f + f.x * rng.Range(-.06f, .07f);
                    Bar(f.b, next, joint, .008f, Cavity, 3);
                    Bar(f.b, joint, tip, .005f, glint, 3);
                }
                last = next;
            }
        }

        static void Board(Front f, float u, float y, float depth, float width, float tilt, Color dye)
        {
            f.Box(u, y, depth, width, .16f, .068f, dye, tilt);
            float a = tilt * Deg2Rad;
            for (int side = -1; side <= 1; side += 2)
            {
                float d = side * (width * .5f - .098f);
                f.Disk(u + d * Cos(a), y + d * Sin(a), depth + .047f, .027f, Coal, 5);
            }
        }

        static void Downspout(Front f, float u, float top, bool broken)
        {
            var bottom = f.P(u, broken ? .74f : .21f, .231f);
            var highest = f.P(u, top + .14f, .231f);
            Bar(f.b, bottom, highest, .079f, Copper, 8);
            Bar(f.b, highest, highest - f.n * .36f, .093f, Iron, 8);
            var elbow = bottom + f.n * .21f - up * .117f;
            Bar(f.b, bottom, elbow, .092f, Copper, 8);
            f.b.Rod(elbow, elbow + f.n * .036f, .079f, .08f, Iron, Coal, 8, true);
            for (float y = 1; y < top; y += 1.32f)
                f.b.Rod(f.P(u, y, .231f), f.P(u, y + .105f, .231f), .108f, .11f, Rust, Iron, 8, true);
        }

        // Missing spandrels and bare lintels leave real openings in the upper
        // floor. The fragment below uses one jagged outline for both faces and
        // the exposed thickness of the masonry.
        static void FracturedWall(Front f, float u, float y, float width, float leftHeight,
            float rightHeight, Color tint, Scatter rng)
        {
            float baseY = y - .093f;
            var depth = f.n * .36f;
            var foot = f.P(u - width * .5f, baseY, .008f);
            var top = foot + up * leftHeight;
            f.b.Face(foot, top, top - depth, foot - depth, Dye(tint, .78f));
            const int pieces = 7;
            for (int i = 1; i <= pieces; i++)
            {
                float t = i / (float)pieces;
                float h = i == pieces ? rightHeight : Max(.13f, Lerp(leftHeight, rightHeight, t) + rng.Range(-.37f, .25f));
                var next = f.P(u + width * (t - .5f), baseY, .008f);
                var crest = next + up * h;
                f.b.Face(foot, next, crest, top, tint);
                f.b.Face(next - depth, foot - depth, top - depth, crest - depth, Dye(tint, .64f));
                f.b.Face(top, crest, crest - depth, top - depth, Dye(C(0xab6545), rng.Range(.64f, 1.03f)));
                if (i % 2 != 0)
                {
                    var chip = (crest + top - depth) * .5f;
                    f.b.Box(chip, new Vector3(.18f, .091f, .29f), Dye(Slate, rng.Range(.84f, 1.47f)),
                        Turn(up, rng.Range(0, 180)) * Turn(right, rng.Range(-24, 24)));
                }
                foot = next;
                top = crest;
            }
            f.b.Face(foot, foot - depth, top - depth, top, Dye(tint, .7f));
        }

        static void BrokenBay(Front f, float u, float level, float spacing, Color wash, Color frame, Scatter rng)
        {
            if (rng.Roll < .36f)
            {
                // A hollow window. Some muntins dangle from the lintel.
                float jamb = spacing * .21f;
                for (int j = -1; j <= 1; j += 2)
                {
                    float x = u + j * (spacing - jamb) * .5f;
                    f.Box(x, level + 1.26f, -.176f, jamb, 2.52f, .36f, wash);
                    f.Box(x, level + 2.55f, -.157f, jamb + .05f, .13f, .41f, C(0x975243));
                }
                f.Box(u, level + .231f, -.17f, spacing * .6f, .45f, .35f, wash);
                f.Box(u, level + .49f, -.105f, spacing * .69f, .131f, .59f, Limestone);
                f.Box(u, level + 2.38f, -.155f, spacing, .25f, .42f, Limestone, rng.Range(-4.5f, 4));
                f.Box(u + .19f, level + 2.05f, -.17f, .086f, .73f, .071f, frame, rng.Range(-38, 24));
                if (rng.Roll < .68f)
                    f.Box(u - .44f, level + 1.33f, .11f, .381f, 1.66f, .114f, frame, rng.Range(-14, 32));
            }
            else
            {
                float a = rng.Range(.36f, 2.48f);
                float d = rng.Range(.12f, 1.17f);
                if (rng.Roll < .5f) (a, d) = (d, a);
                FracturedWall(f, u, level, spacing, a, d, wash, rng);
                var from = f.P(u - .42f * spacing, level + a - .31f, -.14f);
                var to = f.P(u - .21f * spacing, level + a + .48f, -.27f);
                Bar(f.b, from, to, .028f, Iron, 5);
                Bar(f.b, to, to + f.x * .265f, .028f, Iron, 5);
            }
        }

        static void Spill(Front f, float u, Scatter rng)
        {
            // The rubble stops below ankle level outside the solid wall.
            for (int k = 0; k < 25; k++)
            {
                float depth = rng.Range(.075f, 1.15f);
                float r = rng.Range(.076f, .287f) * (1.16f - .55f * depth);
                float y = .104f + (.15f + Clamp01(.47f - depth)) * r;
                var p = f.P(u + rng.Range(-1.16f, 1.16f), y, depth);
                var color = k % 2 == 0 ? C(0xb76442) : Dye(Limestone, rng.Range(.49f, .86f));
                f.b.Box(p, new Vector3(r * 1.4f, r * .8f, r), color, Turn(up, rng.Range(0, 180)) * Turn(right, rng.Range(-38, 42)));
            }
        }
    }
}
