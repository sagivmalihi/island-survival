using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;
using static UnityEngine.Mathf;

namespace Island.World
{
    // Solid, two-sided geometry lets the light catch the curve of a frond and
    // keeps grass and overlapping flowers out of the transparent render queue.
    public static class Leaves
    {
        static readonly int[] Petals = { 0xfff2cb, 0xff8253, 0xff5586, 0xffb132, 0xfff7dc, 0xfa5146 };
        static readonly int[] Dry = { 0x92512c, 0xd58539, 0xf9be57, 0xb98334, 0x859535 };
        static readonly Vector3 Up = Vector3.up;

        public static void Fallen(Batch b, Scatter rng, Point p, bool pink)
        {
            float size = pink ? rng.Range(.045f, .104f) : rng.Range(.065f, .188f);
            var n = Normal(p);
            var tint = pink ? Color.Lerp(C(0xff8297), C(0xffedde), rng.Roll) : C(Dry[rng.Index(Dry.Length)]);
            var along = Quaternion.FromToRotation(Up, n) * rng.Circle(size);
            var side = Vector3.Cross(n, along).normalized;
            var wide = side * size * (pink ? rng.Range(.34f, .48f) : rng.Range(.18f, .32f));
            float curl = size * rng.Range(.036f, .19f);
            var start = At(p, .007f) - along * .5f;
            int k = b.Vertex(start + .003f * n, n, Tip(Dye(tint, .6f), 0));
            for (int j = 1; j < 4; j++)
            {
                float t = .25f * j;
                var mid = start + along * t + n * (t * t * curl);
                var width = wide * Sin(PI * t) * (pink ? .32f + 1.27f * t : 1.22f - .55f * t);
                int a = b.Vertex(mid - width, (n - side * .43f).normalized, Tip(Dye(tint, .78f), 0));
                b.Vertex(mid + .064f * size * n, n, Tip(Dye(tint, 1.1f), 0));
                b.Vertex(mid + width, (n + side * .43f).normalized, Tip(Dye(tint, .9f), 0));
                for (int i = a; i < a + 2; i++)
                    if (j == 1)
                        b.Tri(k, i, i + 1);
                    else
                        b.Quad(i - 3, i, i + 1, i - 2);
            }
            int end = b.Vertex(start + along + n * curl, n, Tip(tint, 0));
            b.Tri(end - 3, end, end - 2);
            b.Tri(end - 2, end, end - 1);
        }

        // A broad blade with two curved panels and a pale ridge. The outer
        // leaves hang low, and the younger rolled ones reach up in the middle.
        public static void Rosette(Batch b, Scatter rng, Vector3 root, float size, Color grass)
        {
            float phase = rng.Roll * Batch.Tau;
            var baseColor = Color.Lerp(C(0x197044), grass, .43f);
            for (int i = 0; i < 9; i++)
            {
                float angle = phase + 2.4f * i;
                var axis = new Vector3(Cos(angle), 0, Sin(angle));
                var across = new Vector3(axis.z, 0, -axis.x);
                float lift = i * .1f;
                float reach = rng.Range(.72f, .99f) * size;
                float width = rng.Range(.116f, .205f) * reach;
                var ray = reach * (axis * (.86f - lift * .71f) + Up * (.17f + .68f * lift));
                float rise = reach * (.29f - .19f * lift);
                float bend = size * .68f;
                var shade = Color.Lerp(baseColor, C(0xabd554), lift * .59f + rng.Roll * .17f);
                bool broad = size > .69f;
                int sections = broad ? 6 : 4;
                int stride = broad ? 5 : 3;
                var curl = across * (reach * .144f * Sin(phase + i * 4.2f));
                int k = b.Vertex(root, Up, Tip(Dye(baseColor, .36f), 0));
                for (int row = 1; row < sections; row++)
                {
                    float t = (float)row / sections;
                    var mid = root + ray * t + Up * (rise * 4 * t * (1 - t)) + curl * (t * t);
                    var normal = (Up * .4f + Vector3.Cross(ray + Up * (rise * (4 - 8 * t)), across)).normalized;
                    float spread = width * Sin(PI * t) * (.69f + .52f * t);
                    var color = Tip(Dye(shade, .59f + t * .65f), bend * t);
                    int j = b.Vertex(mid - across * spread, (normal - across * .53f).normalized, Dye(color, .82f));
                    var crest = mid + normal * (spread * .26f);
                    if (broad)
                    {
                        // A narrow, yellow-green midrib catches light on the
                        // largest leaves without painting the entire blade pale.
                        var line = across * (spread * .091f);
                        var vein = Color.Lerp(color, Tip(C(0xd2dc64), bend * t), .52f - .27f * t);
                        b.Vertex(crest - line, normal, Dye(color, .91f));
                        b.Vertex(crest + normal * (.043f * spread), normal, vein);
                        b.Vertex(crest + line, normal, Dye(color, 1.12f));
                    }
                    else
                        b.Vertex(crest, normal, Dye(color, 1.18f));
                    b.Vertex(mid + across * spread, (normal + across * .53f).normalized, color);
                    for (int a = j; a < j + stride - 1; a++)
                        if (row == 1)
                            b.Tri(k, a, a + 1);
                        else
                            b.Quad(a - stride, a, a + 1, a + 1 - stride);
                }
                int tip = b.Vertex(root + ray + curl, (Up + axis).normalized, Tip(Dye(shade, 1.13f), bend));
                for (int a = tip - stride; a < tip - 1; a++)
                    b.Tri(a, tip, a + 1);
            }
        }

        public static void Fern(Batch b, Scatter rng, Vector3 root, float size, Color grass)
        {
            float phase = rng.Roll * Batch.Tau;
            var green = Color.Lerp(C(0x448631), grass, .47f);
            for (int i = 0; i < 6; i++)
            {
                float angle = phase + i * 2.4f;
                var axis = new Vector3(Cos(angle), 0, Sin(angle));
                var side = new Vector3(-axis.z, 0, axis.x);
                float length = size * rng.Range(.67f, 1.09f);
                var reach = axis * (1 - .087f * i) + Up * (.15f + .091f * i);
                var tint = Color.Lerp(green, C(0xd3d94b), rng.Range(.01f, .35f));
                int last = -1;
                for (int j = 0; j <= 8; j++)
                {
                    float t = j * .125f;
                    float arc = .39f * Sin(PI * t);
                    var stem = root + length * (t * reach + Up * arc);
                    var tangent = (reach + Up * (1.22f * Cos(PI * t))).normalized;
                    var normal = (Vector3.Cross(side, tangent) + Up * .34f).normalized;
                    var width = side * (length * (.009f - .006f * t));
                    var color = Tip(Dye(tint, .60f + .64f * t), length * t);
                    int k = b.Vertex(stem - width, normal, color);
                    b.Vertex(stem + width, normal, color);
                    if (last >= 0)
                        b.Quad(last, last + 1, k + 1, k);
                    last = k;
                    if (j == 0)
                        continue;
                    for (int s = -1; s <= 1; s += 2)
                    {
                        float span = length * (.23f - .205f * t * t);
                        var shoot = (side * s + tangent * (.39f + t * t)) * span;
                        var center = stem + shoot * .43f + Up * (.19f * span);
                        var rim = tangent * (.28f * span);
                        int a = b.Vertex(stem, normal, color);
                        b.Vertex(center - rim, normal, Dye(color, .81f));
                        b.Vertex(center + rim, normal, Dye(color, 1.08f));
                        b.Vertex(stem + shoot, (normal + side * (.49f * s)).normalized, Dye(color, 1.23f));
                        if (s == 1)
                            b.Quad(a, a + 1, a + 3, a + 2);
                        else
                            b.Quad(a, a + 2, a + 3, a + 1);
                    }
                }
            }
        }

        public static void Flowers(Batch b, Scatter rng, Vector3 root, float size, Color grass)
        {
            Rosette(b, rng, root, .64f * size, grass);
            var petals = C(Petals[rng.Index(Petals.Length)]);
            for (int i = 0; i < 3; i++)
            {
                float a = i * 2.0944f + rng.Range(-.48f, .48f);
                var dir = new Vector3(Cos(a), 0, Sin(a));
                var head = root + size * (Up * rng.Range(.4f, .68f) + dir * .235f);
                var normal = (dir * .61f + Up * .71f - Vector3.forward * .49f).normalized;
                float bend = size * .56f;
                b.Rod(root, head, size * .016f, size * .009f, Tip(C(0x295730), 0), Tip(C(0x89b338), bend), 4);
                Blossom(b, head, normal, size * rng.Range(.145f, .234f), i == 2 ? C(0xffefd7) : petals, bend);
            }
        }

        // Small clumps of five-petal flowers tucked among the blades. The
        // whole clump shares a colour and fades away with the surrounding grass.
        public static void Wildflowers(Batch b, Scatter rng, Point p, float height)
        {
            float hue = rng.Roll;
            var petal = C(hue < .25f ? 0xada1ff : hue < .6f ? 0xffbe30 : 0xfff5d8);
            float phase = rng.Roll * Batch.Tau;
            for (int i = 0; i < 4; i++)
            {
                var foot = p + Project(rng.Circle(.11f * i));
                if (Forest.OnBridge(foot) || Ground(foot) < SeaLevel + .17f)
                    continue;
                var root = At(foot, -.014f);
                var tilt = rng.Circle(.18f + rng.Roll * .46f);
                var axis = (Up + tilt).normalized;
                var turn = Quaternion.FromToRotation(Up, axis);
                float size = rng.Range(.036f, .067f);
                float h = height * rng.Range(.57f, .91f) + .102f;
                float bend = h * 1.9f;
                var center = root + h * (Up + tilt * .49f);
                b.Rod(root, center, .009f, .004f, Tip(C(0x447333), 0), Tip(C(0xb1c847), bend), 3);
                int heart = b.Vertex(center, axis, Tip(C(0xff8523), bend));
                for (int j = 0; j < 5; j++)
                {
                    float angle = phase + j * Batch.Tau * .2f;
                    var dir = turn * new Vector3(Cos(angle), 0, Sin(angle));
                    var side = Vector3.Cross(dir, axis);
                    var rim = center + size * (.74f * dir + .26f * axis);
                    int k = b.Vertex(rim - size * .32f * side, axis, Tip(petal, bend));
                    b.Vertex(rim + size * .38f * side, axis, Tip(petal, bend));
                    b.Vertex(center + (dir + axis * .19f + side * .13f) * size, (axis + .49f * dir).normalized,
                        Tip(Dye(petal, 1.17f), bend));
                    b.Tri(heart, k + 1, k);
                    b.Tri(k, k + 1, k + 2);
                }
            }
        }

        // Five overlapping, spoon-shaped plumeria petals twist away from a
        // golden throat. Each head tilts separately, keeping the bed legible.
        static void Blossom(Batch b, Vector3 at, Vector3 n, float size, Color tint, float bend)
        {
            var spin = Quaternion.FromToRotation(Up, n);
            var center = Tip(C(0xff8b1c), bend);
            var petal = Tip(tint, bend);
            for (int j = 0; j < 5; j++)
            {
                var dir = spin * (Quaternion.Euler(0, j * 72, 0) * Vector3.right);
                var cross = Vector3.Cross(n, dir);
                Vector3 At(float x, float z, float curl) => at + size * (dir * x + cross * z + n * curl);
                int a = b.Vertex(at, n, center);
                b.Vertex(At(.32f, -.22f, .163f), (n + cross * .27f).normalized, Color.Lerp(center, petal, .52f));
                b.Vertex(At(.36f, .19f, .11f), n, Color.Lerp(center, petal, .72f));
                b.Vertex(At(.71f, -.31f, .27f), (n + cross * .31f).normalized, Dye(petal, .91f));
                b.Vertex(At(.65f, .44f, .22f), n, petal);
                b.Vertex(At(.94f, -.13f, .21f), (n + dir * .31f).normalized, petal);
                b.Vertex(At(.9f, .37f, .157f), (n + dir * .37f).normalized, Dye(petal, 1.11f));
                b.Vertex(At(1, .138f, .13f), (n + dir * .58f).normalized, petal);
                b.Tri(a, a + 1, a + 2);
                b.Quad(a + 1, a + 3, a + 4, a + 2);
                b.Quad(a + 3, a + 5, a + 6, a + 4);
                b.Tri(a + 5, a + 7, a + 6);
            }
            b.Puff(at + n * size * .069f, new Vector3(.208f, .166f, .208f) * size, Tip(C(0xffc329), bend), 7, 3, 0, 0, spin);
        }

        public static void Heliconia(Batch b, Scatter rng, Vector3 root, float size, Color grass)
        {
            Rosette(b, rng, root, size, Color.Lerp(grass, C(0x247551), .65f));
            var d = rng.Circle(1);
            var twist = Vector3.Cross(Up, d);
            var stalk = root + size * (Up * .44f + d * .067f);
            float wind = .36f * size;
            b.Rod(root, stalk, size * .019f, size * .015f, Tip(C(0x326233), 0), Tip(C(0xc88426), wind), 5);
            var red = Tip(C(0xe83a14), wind);
            for (int i = 0; i < 5; i++)
            {
                var dir = (d * (i % 2 == 0 ? 1 : -1) + twist * (.44f - .17f * i)).normalized;
                var end = stalk + size * (Up * .092f + dir * .013f + twist * (.022f - i * .006f));
                b.Rod(stalk, end, size * .017f, size * .014f, red, red, 5);
                Bract(b, stalk, dir, size * (.321f - i * .034f), .48f + i * .17f, wind);
                stalk = end;
            }
        }

        // The scarlet cup of a lobster-claw flower curls up to hold a small
        // yellow bud. Wrap a folded cross-section around the arched spine.
        static void Bract(Batch b, Vector3 basePoint, Vector3 dir, float size, float rise, float wind)
        {
            var side = Vector3.Cross(Up, dir);
            var red = Tip(C(0xd92918), wind);
            var orange = Tip(C(0xff6a14), wind);
            var gold = Tip(C(0xffcc32), wind);
            var tip = Tip(C(0xdde344), wind);
            int root = b.Vertex(basePoint - .04f * size * dir, -dir, red);
            for (int j = 0; j < 5; j++)
            {
                float t = j * .203f;
                var center = basePoint + size * (dir * t + Up * (rise * t * t + .074f * t));
                var n = (Up - dir * (2 * rise * t + .074f)).normalized;
                float r = size * (.36f + 3.12f * t) * (1 - t);
                var width = side * (.204f * r);
                var depth = n * (.249f * r);
                var body = Color.Lerp(red, orange, t);
                var lip = Color.Lerp(orange, gold, .25f + t);
                int k = b.Vertex(center - .84f * width + .69f * depth, (n - side).normalized, lip);
                b.Vertex(center - width, -side, body);
                b.Vertex(center - .85f * depth, -n, Dye(body, .84f));
                b.Vertex(center + width, side, body);
                b.Vertex(center + .84f * width + .69f * depth, (n + side).normalized, lip);
                b.Vertex(center, n, Dye(body, .75f));
                for (int l = 0; l < 6; l++)
                {
                    int a = k + l, c = k + (l + 1) % 6;
                    if (j == 0)
                            b.Tri(root, c, a);
                    else
                            b.Quad(a - 6, c - 6, c, a);
                }
            }
            int peak = b.Vertex(basePoint + size * (dir + Up * (rise + .074f)), Up, tip);
            for (int l = 0; l < 6; l++)
                b.Tri(peak - 6 + l, peak - 6 + (l + 1) % 6, peak);

            var bud = basePoint + size * (.52f * dir + (.36f + rise * .25f) * Up);
            var stem = basePoint + size * (.35f * dir + .14f * Up);
            b.Rod(stem, bud, size * .069f, size * .027f, orange, gold, 5);
            b.Puff(bud, new Vector3(.046f, .095f, .046f) * size, tip, 5, 3, 0, -.28f,
                Quaternion.FromToRotation(Up, (bud - stem).normalized));
        }

        public static void Mushroom(Batch b, Vector3 at, float size, Color cap)
        {
            var axis = new Vector3(.18f * Sin(at.x * 8), 1, .184f * Cos(at.z * 6)).normalized;
            var rot = Quaternion.FromToRotation(Up, axis);
            var center = at + axis * (size * .584f);
            var amber = Tip(C(0xb2764b), 0);
            var ivory = Tip(C(0xffeac0), 0);
            b.Rod(at, center, size * .193f, size * .10f, ivory, amber, 8);
            b.Puff(center - .046f * size * axis, size * new Vector3(.553f, .118f, .553f), ivory, 12, 4, 0, 0, rot);

            // A flared cap with a scalloped rim and a sprinkle of cream spots.
            int root = b.Count;
            for (int row = 0; row < 4; row++)
            {
                float f = row / 4f * PI / 2;
                float radius = .527f * Cos(f);
                for (int j = 0; j < 12; j++)
                {
                    float a = Batch.Tau * j / 12;
                    var dir = rot * new Vector3(Sin(a), 0, Cos(a));
                    var n = axis * Sin(f) + dir * Cos(f);
                    float wobble = Sin(5 * a) * .024f;
                    var p = center + size * (radius * dir + axis * (.428f * Sin(f) + wobble));
                    b.Vertex(p, n, Tip(Dye(cap, .79f + .36f * Sin(f)), 0));
                    if (row == 0)
                        continue;
                    int left = root + 12 * (row - 1) + j;
                    int right = root + 12 * (row - 1) + (j + 1) % 12;
                    b.Quad(left, right, right + 12, left + 12);
                }
            }
            int peak = b.Vertex(center + size * axis * .439f, axis, Tip(cap, 0));
            for (int j = 0; j < 12; j++)
                b.Tri(peak, peak - 12 + j, peak - 12 + (j + 1) % 12);
            for (int j = 0; j < 6; j++)
            {
                float a = Batch.Tau * j / 6;
                var dir = rot * new Vector3(Sin(a), 0, Cos(a));
                float f = j % 2 == 0 ? .42f : .86f;
                var n = axis * Sin(f) + dir * Cos(f);
                var dot = center + size * (dir * (.517f * Cos(f)) + axis * (.42f * Sin(f) + .024f * Sin(5 * a)));
                b.Puff(dot, new Vector3(.076f, .033f, .076f) * size, ivory, 6, 2, 0, 0, Quaternion.FromToRotation(Up, n));
            }
        }
    }
}
