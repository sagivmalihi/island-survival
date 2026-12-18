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
        static readonly Point[] Beds = { new Point(3, -8.85f), new Point(-6.4f, 14.8f), new Point(24.05f, 7.12f),
            new Point(-2.65f, 37.94f), new Point(-37.24f, -40.18f), new Point(34.96f, 2.32f),
            new Point(-52.64f, 1.85f), new Point(4.42f, -55.92f), new Point(42.12f, 38.74f) };

        static bool ByPearl(Point p)
        {
            foreach (var bed in Beds)
                if ((p - bed).LengthSquared < 1.76f)
                    return true;
            return false;
        }

        void Gardens()
        {
            // Keep the approach to the gate open and warm against the blue.
            Garden(new Point(-2.72f, -20.13f), .96f, 0);
            Garden(new Point(2.78f, -20.56f), 1.07f, 1);
            Garden(new Point(-2.93f, -15.33f), .78f, 2);
            Garden(new Point(2.75f, -13.6f), .77f, 0);
            Garden(new Point(-3.06f, -9.36f), .91f, 1);
            Pearl(Beds[0], .88f);
            Pearl(Beds[1], 1.27f);
            Pearl(Beds[2], .93f);
            for (int j = 3; j < Beds.Length; j++) Pearl(Beds[j], 1.18f);
            Star(At(new Point(-1.67f, -21.2f)), .306f, C(0xff5620));
            Star(At(new Point(1.57f, -19.26f)), .246f, C(0xff7138));
            Kelp(At(new Point(-3.39f, -19.81f)), 1.78f);
            Kelp(At(new Point(3.32f, -20.11f)), 1.62f);

            for (int i = 0; i < 2680; i++)
            {
                var p = new Point(rng.Range(-Forest.Radius, Forest.Radius), rng.Range(-Forest.Radius, Forest.Radius));
                if (p.Length > Forest.Radius - .3f || ByPearl(p) || (p.z < -7 && p.z > -23 && Abs(p.x) < 4.7f))
                    continue;
                float d = Reef.TrailDistance(p);
                if (d < 1.94f)
                    continue;
                var v = At(p);
                if (i % 4 == 0 && d > 2.24f)
                    Garden(p, rng.Range(.39f, .85f), rng.Index(4));
                else if (i % 3 == 0 && d > 2.56f)
                    Kelp(v, rng.Range(.72f, 1.64f));
                else if (i % 7 == 0)
                    Star(v, rng.Range(.16f, .33f), C(0xff7247));
                else
                {
                    var b = Cell(reef, v);
                    var dye = Color.Lerp(C(0xe0478c), C(0xff9249), rng.Roll);
                    Plates(b, v, rng.Range(.25f, .58f), dye);
                    Contact(v, .68f, .54f);
                }
            }

            // Tufts grow in beds. On the channel itself there are shell
            // chips and starfish, but no tall vegetation to hide the coins.
            for (int i = 0; i < 36500; i++)
            {
                var p = new Point(rng.Range(-Forest.Radius, Forest.Radius), rng.Range(-Forest.Radius, Forest.Radius));
                if (p.LengthSquared > Forest.Radius * Forest.Radius || ByPearl(p))
                    continue;
                float path = Reef.TrailDistance(p);
                var foot = At(p);
                if (path < 1.92f)
                {
                    if (path > .82f && rng.Roll < .018f)
                        Star(foot, rng.Range(.124f, .241f), rng.Roll > .5f ? C(0xff6037) : C(0xff9955));
                    else if (rng.Roll < .18f)
                    {
                        var b = Cell(reef, foot);
                        float width = rng.Range(.034f, .095f);
                        var tint = Color.Lerp(C(0xad826f), C(0xf2dec1), rng.Roll);
                        b.Puff(foot, new Vector3(width, width * .36f, width * .56f), tint, 6, 3,
                            .129f, 0, Quaternion.Euler(0, rng.Roll * 360, 0));
                    }
                    continue;
                }
                float density = PerlinNoise(91 + p.x * .34f, 31 + p.z * .31f);
                if (rng.Roll > density + .21f)
                    continue;
                float size = (.124f + .49f * density) * rng.Range(.57f, 1.23f);
                Grass(foot, size);
                Contact(foot, size + .24f, .49f);
                if (density > .64f)
                {
                    var neighbor = Seabed(foot + rng.Circle(size * .62f));
                    Grass(neighbor, size * .69f);
                    Contact(neighbor, size * .81f + .17f, .42f);
                }
            }
        }

        void Garden(Point point, float radius, int type)
        {
            var foot = At(point);
            var b = Cell(reef, foot);
            var rock = Cell(stone, foot);
            var baseColor = Chalk();
            rock.Puff(foot, radius * new Vector3(.87f, .38f, .74f), baseColor, 10, 5, .143f);
            var crown = foot + Up * (.25f * radius);
            Contact(foot, radius * 1.54f, .74f);
            var across = (Right + rng.Circle(.62f)).normalized;
            switch (type)
            {
                case 0:
                    Fan(b, crown, across, radius, C(0xff4360));
                    Plates(b, foot - Forward * (.54f * radius), radius * .63f, C(0xfda03c));
                    break;
                case 1:
                    Pipes(b, crown, radius, C(0x914bea));
                    Fan(b, crown + across * (.43f * radius), across, radius * .79f, C(0xff8161));
                    Springs.Add(crown + Up * (.92f * radius));
                    break;
                case 2:
                    Anemone(crown, radius * .86f);
                    Plates(b, crown - Forward * (.38f * radius), radius * .49f, C(0x28d7ca));
                    break;
                default:
                    Fan(b, crown, across, radius, C(0x774df0));
                    Plates(b, crown - Forward * (.24f * radius), radius * .62f, C(0xf047a1));
                    break;
            }

            for (int i = 0; i < 5; i++)
            {
                var v = Seabed(foot + rng.Circle(radius * rng.Range(.62f, .91f)));
                Grass(v, radius * rng.Range(.41f, .84f));
            }
        }

        void Grass(Vector3 foot, float size)
        {
            var b = Cell(plants, foot);
            var tint = Color.Lerp(C(0x087878), C(0x8cc546), rng.Roll);
            float phase = rng.Roll * Batch.Tau;
            for (int i = 0; i < 7; i++)
            {
                var a = phase + i * 2.4f;
                var dir = new Vector3(Cos(a), 0, Sin(a));
                var side = Vector3.Cross(dir, Up);
                var start = Seabed(foot + dir * size * .146f, -.025f);
                var end = start + size * (Up * rng.Range(.51f, 1.07f) + dir * rng.Range(.21f, .89f));
                var mid = Vector3.Lerp(start, end, .51f) + size * .081f * (Up - dir);
                var width = side * (size * rng.Range(.042f, .094f));
                var n = (Up - dir).normalized;
                var baseColor = Tip(Dye(tint, .36f), 0);
                var blade = Tip(Dye(tint, .91f + .178f * Sin(i * 2.81f)), size * .27f);
                int k = b.Vertex(start - width, n, baseColor);
                b.Vertex(start + width, n, baseColor);
                b.Vertex(mid - width * .69f, n, Dye(blade, .84f));
                b.Vertex(mid + width * .69f, n, Dye(blade, 1.18f));
                b.Vertex(end, Up, Tip(Color.Lerp(tint, C(0xb5ec72), .53f), size * .61f));
                b.Quad(k, k + 1, k + 3, k + 2);
                b.Tri(k + 2, k + 3, k + 4);
            }
        }

        void Kelp(Vector3 at, float height)
        {
            var b = Cell(plants, at);
            var tint = Color.Lerp(C(0x148f77), C(0x84bf3c), rng.Roll);
            Contact(at, .73f, .63f);
            for (int i = 0; i < 5; i++)
            {
                var dir = rng.Circle(1);
                var side = Vector3.Cross(dir, Up);
                float h = height * rng.Range(.64f, 1.09f);
                float offset = rng.Roll * Batch.Tau;
                var start = Seabed(at + dir * (h * .129f), -.057f);
                int last = -1;
                for (int j = 0; j <= 12; j++)
                {
                    float t = j / 12f;
                    float angle = t * 8.15f + offset;
                    float width = h * (.041f + .056f * Sin(t * PI)) *
                        (.84f - .24f * t + .112f * Sin(3 * angle));
                    var mid = start + h * (Up * t + dir * (.26f + .17f * Sin(angle)) * t + side * (.1f * t));
                    var across = (side + .63f * Cos(angle) * dir).normalized;
                    var n = (dir + Up * .46f - side * .63f * Cos(angle)).normalized;
                    var c = Tip(Dye(tint, .35f + .89f * t), t * .91f);
                    if (j == 12)
                    {
                        int peak = b.Vertex(mid, Up, c);
                        b.Tri(last, peak, last + 1);
                        b.Tri(last + 1, peak, last + 2);
                        continue;
                    }
                    int k = b.Vertex(mid - across * width, (n - .46f * across).normalized, c);
                    b.Vertex(mid + .28f * width * n, n, Dye(c, 1.37f));
                    b.Vertex(mid + across * width, (n + .46f * across).normalized, Dye(c, .89f));
                    if (last >= 0)
                    {
                        b.Quad(last, k, k + 1, last + 1);
                        b.Quad(last + 1, k + 1, k + 2, last + 2);
                    }
                    last = k;
                }
            }
        }

        void Star(Vector3 at, float size, Color tint)
        {
            var b = Cell(reef, at);
            var n = Normal(new Point(at.x, at.z));
            var spin = Quaternion.FromToRotation(Up, n) * Quaternion.Euler(0, rng.Roll * 360, 0);
            var center = at + n * .018f;
            Contact(at, size * 1.52f + .095f, .43f);
            int k = b.Vertex(center + n * (.243f * size), n, Dye(tint, 1.21f));
            var dots = C(0xffcd87);
            for (int arm = 0; arm < 5; arm++)
            {
                float a = Batch.Tau * arm / 5;
                var dir = spin * new Vector3(Cos(a), 0, Sin(a));
                var side = Vector3.Cross(dir,n);
                var end = center + size * dir + side * (.073f * Sin(a * 2) * size);
                var mid = center + size * (.52f * dir + n * .132f);
                var left = center + size * (.31f * dir - .225f * side);
                var right = center + size * (.31f * dir + .225f * side);
                int j = b.Vertex(left, (n - side).normalized, Dye(tint, .72f));
                b.Vertex(mid, n, tint);
                b.Vertex(right, (n + side).normalized, Dye(tint, .83f));
                b.Vertex(mid - size * (.118f * side + .113f * n), (n - side).normalized, Dye(tint, .82f));
                b.Vertex(mid + size * (.118f * side - .113f * n), (n + side).normalized, Dye(tint, .87f));
                b.Vertex(end, n, Dye(tint, .86f));
                b.Tri(k, j + 1, j);
                b.Tri(k, j + 2, j + 1);
                b.Tri(j, j + 1, j + 3);
                b.Tri(j + 1, j + 2, j + 4);
                b.Tri(j + 3, j + 1, j + 5);
                b.Tri(j + 1, j + 4, j + 5);
                if (size > .2f)
                {
                    b.Puff(mid, Vector3.one * size * .053f, dots, 5, 2);
                    b.Puff(Vector3.Lerp(mid, end, .46f), Vector3.one * size * .032f, dots, 5, 2);
                }
            }
        }

        void Pearl(Point p, float size)
        {
            var at = At(p);
            var b = Cell(reef, at);
            Contact(at, size * 1.66f, .84f);
            var pearl = at + .484f * size * Up;
            pearls.Puff(pearl, .34f * size * Vector3.one, C(0xfff3fa), 28, 18);
            var hinge = at + (.73f * Forward + .192f * Up) * size;
            b.Puff(at + Forward * (.24f * size), new Vector3(.75f, .162f, .64f) * size, C(0x78488b), 22, 8);
            b.Puff(hinge, new Vector3(.49f, .214f, .23f) * size, C(0xbc78ba), 16, 8);
            for (int shell = 0; shell < 2; shell++)
            {
                var axis = shell == 1 ? (Up - Forward * .26f).normalized : -Forward;
                var n = shell == 1 ? (-Forward - .26f * Up).normalized : Up;
                const int ribs = 64, rings = 10;
                int rows = rings + (shell == 0 ? 4 : 0);
                for (int i = 0; i <= ribs; i++)
                {
                    float angle = PI * (i / (float)ribs - .5f) * .88f;
                    var dir = Right * Sin(angle) + axis * Cos(angle);
                    var across = Right * Cos(angle) - axis * Sin(angle);
                    float ridge = Cos(i * PI / 2);
                    float span = (.89f + .61f * Cos(angle) + .033f * ridge) * size;
                    int start = b.Count;
                    for (int j = 0; j < rows; j++)
                    {
                        float t = Min(1, j / (float)(rings - 1));
                        float bowl = t * (.53f * t - .317f + .041f * ridge);
                        var v = hinge + dir * (span * (.032f + .968f * t)) + n * (size * bowl);
                        var tint = Color.Lerp(C(0x925bd6), C(0xffc9ed), t);
                        if (j == rings - 1) tint = C(0xffeadb);
                        var normal = n - dir * (.72f * t) + across * (.36f * Sin(i * PI / 2));
                        if (j >= rings)
                        {
                            // Roll the scalloped lower lip under the bowl,
                            // carrying each rib down into the sand.
                            float turn = (j - rings + 1) * .25f;
                            var outwards = v - at;
                            outwards.y = 0;
                            v = at + outwards * (1 - .54f * turn * turn) +
                                size * Up * Lerp(bowl + .192f, -.08f, turn);
                            normal = outwards.normalized - Up * (1.52f * turn);
                            tint = Color.Lerp(C(0xcf9ee2), C(0x603a87), turn);
                        }
                        b.Vertex(v, normal.normalized, Dye(tint, .94f + .074f * ridge));
                        if (i > 0 && j > 0)
                        {
                            int k = start + j;
                            if (shell == 0)
                                b.Quad(k - rows - 1, k - 1, k, k - rows);
                            else
                                b.Quad(k - rows - 1, k - rows, k, k - 1);
                        }
                    }
                }
            }
        }
    }
}
