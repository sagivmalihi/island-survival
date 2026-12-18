using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    sealed partial class ReefGarden
    {
        // Elkhorn colonies grow on a plane, forking out to either side before
        // turning their bright young tips back toward the surface.
        void Fan(Batch b, Vector3 foot, Vector3 across, float size, Color color)
        {
            bool detailed = size > .71f && foot.sqrMagnitude < (Forest.Radius + 4) * (Forest.Radius + 4);
            var face = Vector3.Cross(across, Up);
            var baseColor = Color.Lerp(C(0x7a2850), color, .48f);
            var top = Color.Lerp(color, C(0xffeaab), .51f);
            b.Puff(foot, new Vector3(.26f, .166f, .236f) * size, baseColor, 7, detailed ? 4 : 3, .13f);
            for (int arm = -1; arm <= 1; arm++)
            {
                var p = foot;
                float length = size * (arm == 0 ? 1 : .81f) * rng.Range(.92f, 1.1f);
                float angle = rng.Range(-.29f, .29f);
                for (int j = 0; j < 4; j++)
                {
                    float spread = arm * (.28f - j * .062f) + rng.Range(-.06f, .06f);
                    var step = (across * spread + Up * (.19f + .034f * j) +
                        face * (.092f * Sin(j * 1.63f + angle) + angle * .35f)) * length;
                    float r = length * (.084f - j * .014f);
                    var dye = Color.Lerp(baseColor, color, j * .48f);
                    var end = j == 3 ? top : Color.Lerp(dye, color, .68f);
                    b.Rod(p - step * .14f, p + step, r, r * .71f, dye, end, 5);
                    p += step;
                    if (j == 3)
                    {
                        b.Puff(p, Vector3.one * (r * .81f), top, 5, 3);
                        continue;
                    }
                    float sign = (arm + j) % 2 == 0 ? -1 : 1;
                    var shoot = across * sign * rng.Range(.13f, .24f) + face * rng.Range(-.17f, .17f);
                    var elbow = p + (shoot + Up * .081f) * length;
                    var tip = elbow + (Up * rng.Range(.126f, .258f) + shoot * .37f) * length;
                    if (detailed)
                        Finger(b, p - step * .095f, elbow, tip, r, dye, color, top);
                    else
                    {
                        b.Rod(p - step * .095f, elbow, r * .78f, r * .66f, dye, color, 5);
                        b.Rod(elbow - .13f * (tip - elbow), tip, r * .68f, r * .45f, color, top, 5);
                        b.Puff(tip, Vector3.one * (.49f * r), top, 5, 2);
                    }
                    if (detailed && (j == 1 || (arm == 0 && j == 0)))
                    {
                        // Extra fingers split out both in front and behind
                        // the larger limbs, breaking up their silhouette.
                        var finger = elbow + length * (.12f * sign * face + .18f * Up);
                        b.Rod(elbow, finger, r * .49f, r * .34f, color, top, 5);
                        b.Puff(finger, Vector3.one * (r * .36f), top, 5, 3);
                    }
                }
            }
        }

        // Carry the cross section around a bend. This keeps even the tips
        // of the big foreground colonies continuous on the inside of a fork.
        static void Finger(Batch b, Vector3 start, Vector3 bend, Vector3 end, float radius,
            Color baseColor, Color color, Color top)
        {
            const int sides = 6;
            var incoming = (bend - start).normalized;
            var outgoing = (end - bend).normalized;
            var axis = Vector3.Cross(incoming, outgoing).normalized;
            int first = b.Count;
            for (int j = 0; j < 5; j++)
            {
                var tangent = j < 2 ? incoming : j > 2 ? outgoing : (incoming + outgoing).normalized;
                var across = Vector3.Cross(tangent, axis);
                var center = j == 0 ? start : j == 1 ? Vector3.Lerp(start, bend, .69f) :
                    j == 2 ? .826f * bend + .087f * (start + end) :
                    j == 3 ? Vector3.Lerp(bend, end, .32f) : end;
                float width = radius * (.795f - .085f * j);
                var tint = j == 0 ? baseColor : j == 4 ? top : Color.Lerp(color, top, (j - 1) * .128f);
                for (int i = 0; i < sides; i++)
                {
                    float angle = i * Batch.Tau / sides;
                    var radial = axis * Cos(angle) + across * Sin(angle);
                    var normal = (radial + tangent * (j == 4 ? .61f : .097f)).normalized;
                    b.Vertex(center + radial * width, normal, tint);
                    if (j == 0)
                        continue;
                    int left = first + (j - 1) * sides + i;
                    int right = left - i + (i + 1) % sides;
                    b.Quad(left, right, right + sides, left + sides);
                }
            }
            int peak = b.Vertex(end + .296f * radius * outgoing, outgoing, top);
            for (int i = 0; i < sides; i++)
                b.Tri(peak, peak - sides + i, peak - sides + (i + 1) % sides);
        }

        // Overlapping cups with a scalloped, pale growing edge.
        void Plates(Batch b, Vector3 at, float size, Color color)
        {
            var side = rng.Circle(1);
            bool detailed = size > .61f && at.sqrMagnitude < (Forest.Radius + 4) * (Forest.Radius + 4);
            int layers = detailed ? 3 : 2;
            for (int j = 0; j < layers; j++)
            {
                float extent = size * (1 - .22f * j);
                var center = at + size * (Up * (.161f * j + .038f) + side * (j == 1 ? -.268f : .19f));
                var rim = Color.Lerp(color, C(0xffedb0), .49f);
                var underside = Dye(color, .73f);
                int core = b.Vertex(center, Up, Dye(color, .72f));
                // Fold the back of each plate continuously into the stem.
                // There is no cone sticking through the top of the cup.
                int sides = detailed ? 19 : 10;
                int rings = detailed ? 4 : 3;
                for (int ring = 0; ring < rings; ring++)
                    for (int i = 0; i < sides; i++)
                    {
                        float a = Batch.Tau * i / sides;
                        var dir = new Vector3(Cos(a), 0, Sin(a));
                        float wave = Sin(a * 5 + j * 1.9f);
                        float curve = Sin(a * 3 - j * 1.4f);
                        float spread = (.87f + .081f * wave + .075f * curve) *
                            (ring == 0 ? .73f : ring == 1 ? 1 : .947f);
                        float lip = ring == 0 ? .093f : ring == 1 ? .179f : .097f;
                        var p = center + extent * (dir * spread + Up * (lip + wave * .042f + curve * .058f));
                        var n = ring == 0 ? (Up - dir * .31f).normalized :
                            ring == 1 ? (dir + Up * .89f).normalized : (dir - Up * 1.16f).normalized;
                        var tint = ring == 0 ? color : ring == 1 ? rim : underside;
                        if (ring == 3)
                        {
                            p = Vector3.Lerp(center, at, .26f) + extent * (.28f * dir - .103f * Up);
                            n = (dir - .58f * Up).normalized;
                            tint = Dye(underside, .77f);
                        }
                        int k = b.Vertex(p, n, Dye(tint, .94f + .074f * curve));
                        int next = k - i + (i + 1) % sides;
                        if (ring == 0)
                            b.Tri(core, next, k);
                        else
                            b.Quad(k - sides, next - sides, next, k);
                    }
                int baseIndex = b.Vertex(at - .29f * size * Up, -Up, Dye(underside, .59f));
                for (int i = 0; i < sides; i++)
                    b.Tri(baseIndex, baseIndex - sides + i, baseIndex - sides + (i + 1) % sides);
            }
        }

        void Pipes(Batch b, Vector3 foot, float scale, Color color)
        {
            int count = 4 + rng.Index(3);
            float phase = rng.Roll * Batch.Tau;
            var lip = Color.Lerp(color, C(0xffdbb0), .61f);
            b.Puff(foot - Up * (.091f * scale), new Vector3(.411f, .258f, .413f) * scale,
                Dye(color, .71f), 10, 5, .14f);
            for (int j = 0; j < count; j++)
            {
                var axis = new Vector3(Cos(j * 2.4f + phase), 0, Sin(j * 2.4f + phase));
                float height = scale * (j == 0 ? 1 : rng.Range(.46f, .92f));
                float radius = scale * rng.Range(.11f, .174f);
                var root = foot + axis * scale * (j == 0 ? 0 : .201f) - Up * scale * .147f;
                var lean = axis * (j == 0 ? .06f : .28f);
                var turn = Quaternion.FromToRotation(Up, (Up + lean).normalized);
                int start = b.Count;
                int sides = scale > .7f ? 11 : 7;
                for (int ring = 0; ring < 6; ring++)
                {
                    float reach = ring == 0 ? 0 : ring == 1 ? .68f : ring == 2 ? .94f : ring == 5 ? .68f : 1;
                    float width = ring == 0 ? .8f : ring == 1 ? .78f : ring == 2 ? 1 : ring == 3 ? .93f : ring == 4 ? .69f : .45f;
                    var dye = ring == 0 ? Dye(color, .49f) : ring == 1 ? color : ring == 2 ? Dye(color, 1.15f) :
                        ring == 3 ? lip : ring == 4 ? Dye(color, .89f) : Dye(color, .14f);
                    var center = root + (Up + lean * reach) * (height * reach);
                    for (int i = 0; i < sides; i++)
                    {
                        float a = Batch.Tau * i / sides;
                        var radial = turn * new Vector3(Cos(a), 0, Sin(a));
                        var n = ring < 3 ? radial : ring == 3 ? (.57f * radial + Up).normalized :
                            ring == 4 ? (Up - radial).normalized : -radial;
                        float flute = Sin(3 * a + j);
                        var p = center + radius * (radial * (width + .043f * flute) + Up * (.088f * flute));
                        b.Vertex(p, n, dye);
                        if (ring > 0)
                        {
                            int row = start + (ring - 1) * sides;
                            int left = row + i, right = row + (i + 1) % sides;
                            b.Quad(left, left + sides, right + sides, right);
                        }
                    }
                }
                int last = b.Count - sides;
                for (int i = 2; i < sides; i++)
                    b.Tri(last, last + i, last + i - 1);
            }
        }

        void Anemone(Vector3 root, float size)
        {
            var b = Cell(plants, root);
            var bulb = Tip(C(0xffce7c), size * .28f);
            var baseColor = Tip(C(0xa32287), 0);
            var coral = Tip(C(0xff527d), size * .28f);
            b.Puff(root, size * new Vector3(.58f, .19f, .58f), baseColor, 9, 4, .08f);
            for (int i = 0; i < 17; i++)
            {
                float u = i / 17f;
                float angle = i * 2.4f;
                var dir = new Vector3(Cos(angle), 0, Sin(angle));
                var at = root + size * u * .56f * dir;
                var end = at + size * (Up * (.88f - .41f * u + .069f * Cos(angle * 3)) +
                    dir * (.15f + .28f * u));
                var bend = Vector3.Lerp(at, end, .54f) + (.067f * size) * Vector3.Cross(dir, Up);
                var middle = Color.Lerp(baseColor, coral, .54f);
                b.Rod(at, bend, size * .105f, size * .067f, baseColor, middle, 6);
                b.Rod(Vector3.Lerp(bend, at, .089f), end, size * .071f, size * .043f, middle, coral, 6);
                b.Puff(end, new Vector3(.091f, .11f, .091f) * size, bulb, 8, 5);
            }
        }
    }
}
