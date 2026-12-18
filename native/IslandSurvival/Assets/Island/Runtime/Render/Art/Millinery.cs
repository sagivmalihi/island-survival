using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;

namespace Island.Art
{
    // Measurements are relative to the animated head, in metres.
    internal static class Millinery
    {
        static readonly Color Gold = C(0xffbd39), Light = C(0xffef9b), Dark = C(0x352146);

        static Vector3 Around(float angle) => new Vector3(Sin(angle), 0, Cos(angle));

        static void Blossom(Batch b, Vector3 p, float r, Color color, Quaternion q)
        {
            for (int i = 0; i < 7; i++)
            {
                var turn = q * Quaternion.Euler(0, 0, i * 360f / 7);
                b.Puff(p + turn * up * (.58f * r), new Vector3(.32f, .57f, .27f) * r,
                    Color.Lerp(color, Color.white, (i % 3) * .055f), 8, 4, 0, .25f, turn);
            }
            b.Puff(p + q * forward * (.18f * r), one * (.42f * r), Gold, 9, 5);
        }

        public static void Glasses(Batch b, Eyewear style, Color accent, Outfit body)
        {
            float depth = body switch
            {
                Outfit.Cat or Outfit.Panda or Outfit.Wolf or Outfit.Fox => .44f,
                Outfit.Robot => .429f,
                Outfit.Capybara => .47f,
                Outfit.Penguin => .457f,
                _ => .416f
            };
            Color frame = style == Eyewear.Shades ? Dark : accent;
            var center = new Vector3(0, .321f, depth);
            for (int s = -1; s <= 1; s += 2)
            {
                var q = Quaternion.Euler(0, 16 * s, 0);
                var p = center + right * (s * .19f) - forward * .023f;
                b.Ring(p, q * forward, .126f, .0145f, frame, 28);
                b.Ring(p + q * forward * .006f, q * forward, .14f, .004f, Dark, 28, 5);
                b.Rod(p + q * right * (.12f * s), new Vector3(.435f * s, .31f, .025f), .015f, .013f, frame, Dark);
                if (style != Eyewear.Glasses)
                {
                    Color lens = style == Eyewear.Mask ? C(0x1893b5) : C(0x231c4a);
                    b.Puff(p, new Vector3(.126f, .126f, .019f), lens, 21, 10, turn: q);
                    var flare = p + q * new Vector3(-.045f, .038f, .02f);
                    b.Puff(flare, new Vector3(.012f, .059f, .006f), C(0x98e8f9), 8, 6,
                        turn: q * Quaternion.Euler(0, 0, -34));
                    b.Puff(flare + q * right * .038f, new Vector3(.006f, .047f, .006f), Color.white, 7, 5,
                        turn: q * Quaternion.Euler(0, 0, -34));
                }
            }
            b.Rod(center + left * .069f, center + right * .069f, .015f, .015f, frame, frame);
        }

        public static float HatMesh(Batch b, Design d, Color accent, float height, Outfit body)
        {
            var hat = d.hat;
            int defaultColor = hat switch
            {
                Hat.Crown or Hat.Halo or Hat.Horn => 0xffbf2d,
                Hat.Tangerine => 0xff951a,
                Hat.Wizard => 0x5944bf,
                Hat.Knight or Hat.Space => 0x9ed5ea,
                Hat.Pirate or Hat.Top => 0x303356,
                Hat.Antlers => 0xac572e,
                Hat.Headphones => 0x42426e,
                Hat.Sprout => 0x61c641,
                _ => 0xf8497b
            };
            var color = C(d.hatColor != 0 ? d.hatColor : defaultColor);
            var pale = Color.Lerp(color, Color.white, .42f);
            var shadow = Dye(color, .51f);
            var jewel = d.trim != 0 ? accent : C(0x10dddc);
            float offset = body switch
            {
                Outfit.Unicorn => -.105f,
                Outfit.Wolf => -.035f,
                Outfit.Explorer => -.064f,
                Outfit.Axolotl => .015f,
                _ => 0
            };
            var top = up * height + forward * offset;
            int n = 5 + d.variation % 3;
            void Band(Vector3 origin, float r, float tall)
            {
                b.Rod(origin, origin + up * tall, r, r * 1.05f, shadow, color, 32, true);
                b.Ring(origin, up, r, .014f, color, 32);
                b.Ring(origin + up * tall, up, r * 1.055f, .009f, pale, 32);
            }

            switch (hat)
            {
                case Hat.Tangerine:
                {
                    var fruit = top + new Vector3(.026f, .091f, .058f);
                    b.Puff(fruit, new Vector3(.134f, .116f, .134f), color, 24, 17);
                    b.Ring(fruit + up * .109f, up, .029f, .009f, C(0x5f882b), 12);
                    b.Rod(fruit + up * .104f, fruit + new Vector3(-.012f, .165f, 0),
                        .014f, .01f, C(0x674023), C(0x975b29));
                    b.Puff(fruit + new Vector3(.071f, .149f, .009f), new Vector3(.094f, .019f, .046f),
                        C(0x69b73e), 16, 7, turn: Quaternion.Euler(35, 4, 18));
                    b.Puff(fruit + new Vector3(-.05f, .07f, .09f), new Vector3(.026f, .011f, .011f),
                        pale, 10, 5, turn: Quaternion.Euler(-32, -15, 31));
                    return .281f;
                }
                case Hat.Crown:
                {
                    float r = body == Outfit.Dragon ? .172f : .207f;
                    var p = top + forward * .055f;
                    Band(p - up * .033f, r, .097f);
                    for (int i = 0; i < n; i++)
                    {
                        var peak = p + Around(Batch.Tau * i / n) * (r * 1.23f) +
                            up * (.169f + (i == 0 ? .035f : 0));
                        b.Puff(peak, one * .024f, Light, 10, 6);
                        var mid = p + Around(Batch.Tau * i / n) * (r * 1.03f) + up * .029f;
                        b.Puff(mid, one * (i == 0 ? .041f : .025f), jewel, 7, 4);
                        for (int j = -2; j < 2; j++)
                        {
                            Vector3 Base(float step) => p + .055f * up +
                                1.05f * r * Around((i + step * .25f) * Batch.Tau / n);
                            var a = Base(j);
                            var c = Base(j + 1);
                            var normal = Cross(c - a, peak - a).normalized;
                            b.Tri(b.Vertex(a, normal, color), b.Vertex(c, normal, color), b.Vertex(peak, normal, pale));
                        }
                    }
                    return .25f;
                }
                case Hat.Wizard:
                {
                    // A folded velvet cone with a little brass bell on its tip.
                    top += forward * .02f;
                    b.Puff(top, new Vector3(.425f, .042f, .356f), color, 36, 7, .045f);
                    var p = top;
                    float last = .263f;
                    for (int i = 1; i <= 9; i++)
                    {
                        float t = i / 9f;
                        var q = top + new Vector3(-.176f * t * t, .406f * Sin(1.87f * t), -.11f * t);
                        float r = .25f * Pow(1 - t, 1.31f) + .013f;
                        b.Rod(p, q, last, r, Dye(color, .77f + .2f * t), color, 24, true);
                        last = r;
                        p = q;
                    }
                    b.Puff(p, one * .053f, Gold, 12, 7);
                    b.Ring(top + up * .056f, up, .243f, .028f, accent, 32);
                    b.Star(top + forward * .211f + up * .139f, .092f, Light, 5);
                    b.Star(top + new Vector3(-.075f, .245f, .119f), .038f, Gold);
                    return .46f;
                }
                case Hat.Flowers:
                {
                    var baseRing = top - up * .087f;
                    b.Ring(baseRing, up, .329f, .024f, C(0x458247), 28);
                    for (int i = 0; i < 14; i++)
                    {
                        float a = Batch.Tau * i / 14;
                        var q = Quaternion.Euler(-29, a * Rad2Deg, 0);
                        var p = baseRing + Around(a) * .32f;
                        var bud = i % 3 == 0 ? color : i % 3 == 1 ? pale : Color.white;
                        Blossom(b, p, i == 0 ? .092f : .074f, bud, q);
                        b.Puff(p + q * new Vector3(.055f, .042f, 0), new Vector3(.033f, .08f, .014f),
                            C(0x82c537), 7, 5, turn: q * Quaternion.Euler(0, 0, -36));
                    }
                    return .069f;
                }
                case Hat.Bow:
                {
                    var p = top + new Vector3(-.162f, -.02f, .206f);
                    for (int s = -1; s <= 1; s += 2)
                    {
                        var q = Quaternion.Euler(0, -21, 16 + 80 * s);
                        var knot = p + q * up * .095f;
                        b.Puff(knot, new Vector3(.111f, .109f, .052f), color, 15, 9, 0, .44f, q);
                        b.Puff(knot + forward * .045f, new Vector3(.068f, .012f, .018f), pale, 9, 6, turn: q);
                    }
                    b.Puff(p, new Vector3(.066f, .074f, .066f), shadow);
                    b.Puff(p + forward * .016f, one * .063f, color);
                    return .184f;
                }
                case Hat.Horn:
                {
                    var axis = new Vector3(0, .84f, .54f);
                    var p = top - up * .04f + forward * .22f;
                    b.Rod(p, p + axis * .417f, .086f, .001f, color, pale, 16, true);
                    for (int i = 0; i < 7; i++)
                        b.Ring(p + axis * (i * .051f), new Vector3(.23f, .86f, .55f),
                            .081f - i * .01f, .012f - i * .0011f, i % 2 == 0 ? Gold : pale, 17);
                    return .338f;
                }
                case Hat.Halo:
                {
                    var p = top + up * (body == Outfit.Unicorn ? .379f : .26f);
                    b.Ring(p, up, .293f, .024f, color, 38);
                    b.Ring(p, up, .253f, .006f, Light, 36);
                    for (int i = 0; i < 8; i++)
                        b.Star(p + Around(i * PI / 4) * .3f, i == 0 ? .081f : .043f, Light);
                    return p.y - height + .075f;
                }
                case Hat.Antlers:
                    for (int s = -1; s <= 1; s += 2)
                    {
                        Vector3 At(float x, float y) => top + new Vector3(x * s, y, .02f - .25f * y);
                        var start = At(.214f, -.05f);
                        var fork = At(.28f, .146f);
                        var end = At(.398f, .325f);
                        b.Rod(start, fork, .052f, .036f, shadow, color);
                        b.Rod(fork, end, .036f, .024f, color, pale);
                        b.Puff(end, one * .024f, pale);
                        for (int i = 0; i < 3; i++)
                        {
                            var from = Lerp(start, end, .25f + i * .24f);
                            var to = from + new Vector3((i % 2 == 1 ? .157f : -.052f) * s, .117f, .04f);
                            b.Rod(from, to, .033f, .014f, color, pale);
                            b.Puff(to, one * .014f, pale);
                        }
                    }
                    return .39f;
                case Hat.Pirate:
                    b.Puff(top, new Vector3(.36f, .157f, .313f), color, 28, 10, 0, -.23f);
                    Band(top - up * .032f, .319f, .043f);
                    for (int i = 0; i < 24; i++)
                    {
                        Vector3 Edge(float a) => top + Around(a) * .374f + up * (.092f + .084f * Cos(a * 3));
                        float x = i * PI / 12;
                        var a = Edge(x);
                        var z = Edge(x + PI / 12);
                        b.Face(top + Around(x) * .298f - up * .031f,
                            top + Around(x + PI / 12) * .298f - up * .031f, z, a, color);
                        b.Rod(a, z, .013f, .013f, Gold, Light, 7);
                    }
                    b.Star(top + forward * .38f + up * .086f, .087f, Light, 5);
                    return .209f;
                case Hat.Headphones:
                    for (int i = 0; i < 18; i++)
                    {
                        Vector3 Arc(float a) => new Vector3(.464f * Cos(a), .294f + .373f * Sin(a), -.025f);
                        b.Rod(Arc(i * PI / 18), Arc((i + 1) * PI / 18), .033f, .033f, color, color, 8);
                    }
                    for (int s = -1; s <= 1; s += 2)
                    {
                        var p = new Vector3(.44f * s, .251f, .001f);
                        b.Puff(p, new Vector3(.088f, .148f, .14f), color, 17, 9);
                        b.Ring(p + right * (.055f * s), right, .102f, .018f, accent, 22);
                        b.Puff(p + right * (.083f * s), new Vector3(.016f, .069f, .067f), jewel);
                    }
                    return .15f;
                case Hat.Space:
                case Hat.Knight:
                {
                    var p = up * .285f;
                    for (int s = -1; s <= 1; s += 2)
                    {
                        var disk = p + right * (s * .425f);
                        b.Puff(disk, new Vector3(.081f, .164f, .16f), color, 15, 8);
                        b.Ring(disk + right * (s * .058f), right, .091f, .021f, shadow);
                        b.Puff(disk + right * (s * .081f), new Vector3(.016f, .062f, .062f), accent);
                    }
                    b.Puff(top - up * .027f - forward * .027f, new Vector3(.455f, .169f, .394f), color, 35, 12, 0, .07f);
                    b.Ring(top - up * .045f, up, .412f, .026f, shadow, 36);
                    if (hat == Hat.Space)
                    {
                        b.Ring(p + forward * .178f, forward, .426f, .024f, color, 40);
                        var antenna = top + new Vector3(-.256f, .301f, -.09f);
                        b.Rod(top + new Vector3(-.273f, 0, 0), antenna, .014f, .018f, shadow, pale);
                        b.Puff(antenna, .06f * one, jewel);
                    }
                    else
                    {
                        for (int j = 0; j < 8; j++)
                            b.Puff(top + new Vector3(0, .196f, .115f - j * .053f), new Vector3(.038f, .116f, .061f),
                                j % 2 == 0 ? C(0xff3443) : C(0xe72354), 8, 5, turn: Quaternion.Euler(-23, 0, 0));
                        b.Star(top + forward * .407f, .076f, Light, 5);
                    }
                    return .361f;
                }
                case Hat.Top:
                    b.Puff(top, new Vector3(.363f, .035f, .307f), shadow, 32, 8);
                    Band(top, .213f, .295f);
                    b.Rod(top + up * .034f, top + up * .101f, .219f, .221f, accent, accent, 32);
                    b.Star(top + up * .07f + forward * .238f, .06f, Gold);
                    return .319f;
                case Hat.Cap:
                    b.Puff(top - up * .058f, new Vector3(.375f, .198f, .327f), color, 26, 12);
                    b.Puff(top - up * .06f + forward * .299f, new Vector3(.313f, .028f, .178f), color, 26, 7);
                    b.Puff(top + up * .137f, .027f * one, pale);
                    b.Star(top + up * .019f + forward * .31f, .078f, accent, 5);
                    return .177f;
                case Hat.Sprout:
                    b.Rod(top - up * .036f, top + up * .216f, .021f, .01f, C(0x34733b), color);
                    for (int s = -1; s <= 1; s += 2)
                        b.Puff(top + new Vector3(.118f * s, .197f + s * .038f, 0), new Vector3(.081f, .169f, .046f),
                            color, 12, 7, 0, -.3f, Quaternion.Euler(0, 0, -58 * s));
                    return .344f;
                default:
                    return 0;
            }
        }
    }
}
