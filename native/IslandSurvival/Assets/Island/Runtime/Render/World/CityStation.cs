using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;

namespace Island.World
{
    public sealed partial class CityView
    {
        void Station()
        {
            var b = new Batch();
            var ivy = new TreeMesh();
            var rng = new Scatter(825);
            var p = Flat(City.Station);
            const float pier = City.Pier;
            const float radius = pier - .91f, spring = 2.25f, outside = radius + .51f;
            const float crown = 6.36f;
            var near = new Front(b, p - forward * 1.62f, back);
            Arch(near, 0, spring, .073f, 3.386f, radius, .51f, Limestone, 23, 17);

            // A central vaulted carriage way. One corner tower has fallen away
            // to reveal the bones of the roof and an empty bell frame.
            for (int s = -1; s <= 1; s += 2)
            {
                var post = p + right * (s * pier);
                b.Box(post + up * 3.15f, new Vector3(1.82f, 6.3f, 3.24f), C(0xe1b06f, Plaster));
                b.Box(post + up * .29f, new Vector3(2.13f, .62f, 3.56f), Slate);
                b.Box(post + up * .69f, new Vector3(2.07f, .19f, 3.45f), Limestone);
                b.Box(post + up * 2.18f, new Vector3(2.08f, .26f, 3.52f), Chalk);
                b.Box(post + up * 5.97f, new Vector3(2.21f, .21f, 3.64f), Teal);
                b.Box(post + up * 6.22f, new Vector3(2.42f, .28f, 3.75f), Limestone);
                for (int d = -1; d <= 1; d += 2)
                {
                    var capital = post + forward * (d * 1.62f);
                    var face = new Front(b, capital, forward * d);
                    face.Pane(0, 4.03f, .016f, 1.19f, 3.14f, C(0x215856, Metal));
                    face.Box(0, 3.87f, .062f, .58f, 1.78f, .087f, Copper);
                    face.Disk(0, 4.77f, .16f, .31f, Brass);
                    face.Disk(0, 4.77f, .181f, .21f, s < 0 ? Honey : DarkGlass);
                    face.Box(0, 3.52f, .141f, .062f, 1.75f, .032f, Gold);
                    for (int j = -1; j <= 1; j += 2)
                    {
                        float x = j * .733f;
                        face.Box(x, 3.06f, .051f, .21f, 5.61f, .19f, Limestone);
                        face.Box(x * 1.04f, 4.09f, .166f, .054f, 3.37f, .048f, Brass);
                        face.Box(x * .61f, 3.19f, .092f, .064f, 1.29f, .094f, Gold);
                    }
                    if (s > 0 || d < 0)
                        Drape(face, ivy, rng, .44f * s, 6.39f, .36f, rng.Range(2.1f, 4.47f), s < 0);
                    Drape(face, ivy, rng, -.71f * s, 5.84f, .32f, rng.Range(.84f, 2.08f), false);
                    if (s > 0)
                    {
                        Drape(face, ivy, rng, -.1f, 6.49f, .36f, 4.38f, false);
                        Spill(face, -.15f, rng);
                    }
                }
                StationTower(b, post + up * crown, s > 0, rng);
            }

            b.Box(p + up * crown, new Vector3(10.73f, .25f, 3.4f), Limestone);
            b.Box(p + up * (crown + .177f), new Vector3(10.7f, .107f, 3.42f), Copper);
            b.Box(p + up * 7.39f, new Vector3(2.66f, 2.16f, 3.32f), Teal);
            for (int s = -1; s <= 1; s += 2)
            {
                var f = new Front(b, p + forward * (1.62f * s), s * forward);
                int breach = s < 0 ? 17 : 4;
                for (int i = 0; i < 23; i++)
                {
                    if (i == breach || i == breach + 1) continue;
                    float a = i * PI / 23, d = (i + 1) * PI / 23;
                    var from = f.P(outside * Cos(a), spring + outside * Sin(a));
                    var to = f.P(outside * Cos(d), spring + outside * Sin(d));
                    f.b.Face(from, f.P(outside * Cos(a), crown), f.P(outside * Cos(d), crown), to, C(0x407d77, Metal));
                }
                Arch(f, 0, spring, .127f, .091f, radius + .081f, .072f, Gold, 23, breach);
                Arch(f, 0, spring, .136f, .101f, radius + .33f, .107f, Chalk, 23, breach);
                // Broken voussoirs expose two rusty ribs and a torn web of ivy.
                float gap = 3.08f * s;
                var p1 = f.P(3.48f * s, 4.15f, -.17f);
                var p2 = f.P(2.52f * s, 5.11f, -.18f);
                Bar(b, p1, p2, .056f, Rust);
                Bar(b, p1 - up * .18f, p1 - up * .79f - f.x * s * .31f, .037f, Iron, 5);
                f.Box(gap, 5.96f, -.13f, .91f, .54f, .34f, Teal, -19 * s);
                f.Box(gap, 5.62f, -.11f, .17f, 1.24f, .33f, Rust, 27 * s);
                Drape(f, ivy, rng, gap, 6.48f, .24f, 1.74f, false);
                f.Box(0, 6.07f, .19f, .47f, .72f, .31f, Chalk);
                f.Disk(0, 6.14f, .384f, .176f, Gold, 8);
                for (int k = -1; k <= 1; k += 2)
                {
                    float x = 2.7f * k;
                    f.Disk(x, 5.71f, .081f, .279f, Teal);
                    f.b.Ring(f.P(x, 5.71f, .11f), f.n, .278f, .045f, Brass, 16, 4);
                    f.Disk(x, 5.71f, .136f, .111f, Gold, 8);
                    bool broken = k == s;
                    for (int j = 0; j < (broken ? 3 : 5); j++)
                        f.Box((1.62f + .39f * j) * k, 6.86f - (broken ? .091f * j : 0), .044f, .112f,
                            .77f - (broken ? .14f * j : 0), .139f, Copper, broken ? j * 7 * k : 0);
                    f.Box(2.4f * k, broken ? 6.84f : 7.22f, .044f, 1.78f, .11f, .15f,
                        broken ? Brass : Gold, broken ? -27 * k : 0);
                    Drape(f, ivy, rng, x + .15f, 6.59f, .23f, rng.Range(1.09f, 2.26f), k > 0);
                }
                Dial(f, 7.59f);
            }

            // A folded copper roof, a finial and the great dial catch the sun.
            var peak = p + up * 9.53f;
            for (int i = 0; i < 4; i++)
            {
                var a = p + up * 8.64f + Radial((i + .5f) * PI * .5f) * 2.37f;
                var d = p + up * 8.64f + Radial((i + 1.5f) * PI * .5f) * 2.37f;
                if (i != 3)
                    b.Face(a, Lerp(a, peak, .94f), Lerp(d, peak, .94f), d, Copper);
                else
                {
                    var buckle = (a + d) * .5f + down * .29f;
                    var high = Lerp(a, peak, .91f);
                    var low = Lerp(d, peak, .41f) - up * .52f;
                    b.Face(a, high, low, buckle, Teal);
                    b.Face(buckle, low, Lerp(d, peak, .64f), d, Copper);
                    Bar(b, low, peak, .053f, Rust);
                }
                Bar(b, a, peak, .061f, Gold);
            }
            var finial = up + left * .39f;
            Bar(b, peak - finial * .17f, peak + finial * .69f, .065f, Brass);
            b.Puff(peak + finial * .48f, one * .18f, Gold);

            var hand = new Batch();
            hand.Box(up * .354f, new Vector3(.027f, 1.31f, .027f), C(0xb24824, Metal));
            hand.Puff(up * .906f, one * .058f, Brass, 8, 4);
            clock = hand.Draw(paint, root, "The last ticking hand", architecture, false);
            clock.localPosition = near.P(0, 7.59f, .425f);
            Draw(b, "Sunrise station", ivy);
        }

        static void Dial(Front f, float y)
        {
            Vector3 Mark(int i, float radius, float depth)
            {
                float a = Batch.Tau * i / 60;
                return f.P(radius * Sin(a), y + radius * Cos(a), depth);
            }
            float Chip(int i) => i switch
            {
                37 => 1.13f,
                38 => .819f,
                39 => .91f,
                40 => .73f,
                41 => .88f,
                42 => 1.07f,
                _ => 1.29f
            };
            var enamel = C(0xffe4a7, Timber);
            f.b.Ring(f.P(0, y, .286f), f.n, .91f, .016f, Brass, 36, 4);
            for (int i = 0; i < 60; i++)
            {
                bool damaged = i >= 36 && i <= 42;
                float ra = Chip(i), rb = Chip(i + 1);
                f.Triangle(f.P(0, y, .198f), Mark(i + 1, rb + .23f, .198f), Mark(i, ra + .23f, .198f), damaged ? Rust : Teal);
                f.Triangle(f.P(0, y, .274f), Mark(i + 1, rb, .274f), Mark(i, ra, .274f), enamel);
                if (damaged) continue;
                Bar(f.b, Mark(i, 1.42f, .25f), Mark(i + 1, 1.42f, .25f), .094f, Brass, 7);
                Bar(f.b, Mark(i, 1.246f, .302f), Mark(i + 1, 1.246f, .302f), .036f, Iron, 5);
                float a = Batch.Tau * i / 60;
                bool hour = i % 5 == 0;
                float r = hour ? 1.072f : 1.163f;
                f.Box(r * Sin(a), y + r * Cos(a), .319f, hour ? .085f : .028f,
                    hour ? .259f : .074f, .027f, Iron, -6 * i);
            }
            var shard = Mark(40, .73f, .304f);
            var center = f.P(-.41f, y - .17f, .309f);
            Bar(f.b, shard, center, .021f, Cavity, 4);
            Bar(f.b, center, f.P(-.51f, y + .17f, .31f), .016f, Cavity, 4);
            Bar(f.b, center, f.P(-.24f, y - .31f, .31f), .013f, Cavity, 4);
            Bar(f.b, Mark(43, 1.42f, .25f), f.P(-1.54f, y - .87f, .37f), .078f, Brass);
            f.Box(.287f, y + .158f, .354f, .126f, .874f, .041f, Iron, -61);
            f.Box(-.361f, y + .257f, .361f, .086f, 1.154f, .037f, Iron, 54);
            f.Disk(0, y, .401f, .129f, Iron, 12);
            f.Disk(0, y, .427f, .073f, Gold, 12);
        }

        static void StationTower(Batch b, Vector3 basePoint, bool broken, Scatter rng)
        {
            float height = broken ? 1.74f : 2.29f;
            for (int i = -1; i <= 1; i += 2)
                for (int j = -1; j <= 1; j += 2)
                {
                    var foot = basePoint + right * i * .79f + forward * j * 1.09f;
                    float h = broken ? rng.Range(.37f, 2.04f) : height;
                    b.Box(foot + up * (h * .5f), new Vector3(.29f, h, .322f), Limestone);
                    b.Box(foot + up * h, new Vector3(.42f, .16f, .43f), Chalk);
                }
            if (broken)
            {
                for (int side = -1; side <= 1; side += 2)
                {
                    var court = new Front(b, basePoint + forward * side * 1.23f, forward * side);
                    FracturedWall(court, 0, .15f, 1.85f, 1.91f, .43f, C(0xd7a76c, Plaster), rng);
                    court.Box(-.38f, 1.08f, -.82f, 1.3f, .13f, 1.48f, Copper, -43);
                    Bar(b, court.P(.36f, .25f, -.16f), court.P(.54f, 1.47f, -.31f), .033f, Rust);
                }
                b.Box(basePoint + up * 1.51f, new Vector3(2.37f, .24f, .34f), Oak, Turn(forward, 17));
                b.Box(basePoint + up * 1.13f + forward * .91f, new Vector3(2.17f, .18f, .27f), Teal, Turn(forward, -29));
                Bar(b, basePoint + left * .76f, basePoint + up * 2.94f + right * .21f, .052f, Iron);
                return;
            }
            var top = basePoint + up * height;
            b.Box(top, new Vector3(2.34f, .29f, 3.1f), Limestone);
            b.Rod(top + up * .08f, top + up * .69f, 1.45f, .97f, Teal, Copper, 12, true);
            b.Rod(top + up * .69f, top + up * 1.71f, .97f, .04f, Copper, Teal, 12, true);
            b.Ring(top + up * .72f, up, .95f, .037f, Brass, 18, 4);
            b.Puff(top + up * 1.73f, one * .131f, Gold, 8, 4);
            Bar(b, top, top + up * 2.15f, .056f, Brass);
            b.Rod(top - down * .02f, top - up * .63f, .083f, .083f, Iron, Iron);
            b.Rod(top - up * .62f, top - up * 1.36f, .31f, .56f, Brass, Dye(Brass, .67f), 14, true);
            b.Ring(top - up * 1.36f, up, .57f, .079f, Gold, 14, 5);
            b.Puff(top - up * 1.51f, one * .12f, Iron);
        }
    }
}
