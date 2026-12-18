using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;

namespace Island.Art
{
    internal static class Cloaks
    {
        public static void Wing(Batch b, float side, Design d, Color color, Color accent)
        {
            // Build in the local frame of each moving wing joint. Long axes
            // sweep slightly behind the shoulder, clear of the swinging arms.
            Vector3 At(float x, float y, float z = 0) => new Vector3(side * x, y, -.31f * x + z);
            Color rim = Dye(color, .56f), pearl = Color.Lerp(Color.white, color, .37f);
            var kind = d.back;
            float width = .98f + .021f * (d.variation % 6);
            if (kind == Back.Feather)
            {
                for (int row = 0; row < 3; row++)
                    for (int i = 0; i < 7 - row; i++)
                    {
                        float t = i / (6f - row);
                        var p = At((.438f - .094f * row - .241f * t) * width,
                            .215f - .393f * t + .03f * row, -.058f * row);
                        var q = Quaternion.Euler(0, side * 16, -side * (44 + t * 94));
                        var ink = Color.Lerp(color, pearl, row * .32f + .062f * (i % 2));
                        float span = .454f - .212f * t - .083f * row;
                        b.Puff(p, new Vector3(.101f - .01f * row, span, .045f), ink, 11, 8, 0, -.36f, q);
                        var line = p - forward * .04f;
                        b.Rod(line - q * up * span * .44f, line + q * up * span * .69f, .012f, .002f, color, pearl, 5);
                    }
                b.Star(At(.17f, .075f, -.2f), .085f, accent);
                return;
            }
            if (kind == Back.Bat)
            {
                Vector3[] fingers = {
                    At(.17f,.27f), At(.51f,.547f), At(.79f,.306f), At(.745f,-.063f),
                    At(.518f,-.234f), At(.204f,-.27f), At(0,0)
                };
                var knuckle = At(.348f, .252f, -.04f);
                for (int i = 1; i < fingers.Length; i++)
                {
                    var a = fingers[i - 1];
                    var z = fingers[i];
                    b.Rod(knuckle, z, .029f, .011f, rim, accent, 8, true);
                    var last = a;
                    for (int j = 1; j <= 6; j++)
                    {
                        float t = j / 6f;
                        var p = Vector3.Lerp(Vector3.Lerp(a, z, t), knuckle, Sin(t * PI) * .21f);
                        var normal = Cross(last - knuckle, p - knuckle).normalized * side;
                        b.Tri(b.Vertex(knuckle, normal, rim), b.Vertex(last, normal, color), b.Vertex(p, normal, pearl));
                        b.Rod(last, p, .011f, .011f, rim, color, 6);
                        last = p;
                    }
                }
                b.Puff(knuckle, one * .07f, accent);
                return;
            }

            // Embossed wing scales laid out in swept lobes on either side.
            for (int i = 0; i < 2; i++)
            {
                bool upper = i == 0;
                bool fairy = kind == Back.Fairy;
                float length = (upper ? .508f : .361f) * width;
                float wide = fairy ? .129f : upper ? .225f : .222f;
                var q = Quaternion.Euler(0, side * 17, -side * (upper ? 42 : 118));
                var p = q * up * (length * .91f) - forward * (i * .021f);
                b.Puff(p, new Vector3(wide, length, .046f), rim, 24, 12, 0, .44f, q);
                for (int sign = -1; sign <= 1; sign += 2)
                {
                    var front = p + q * forward * (.017f * sign);
                    b.Puff(front, new Vector3(wide * .89f, length * .91f, .037f), color, 19, 12, 0, .46f, q);
                    for (int j = -2; j <= 2; j++)
                    {
                        var lobe = front + q * new Vector3(j * wide * .266f, .038f + Abs(j) * .042f, .034f * sign);
                        var turn = q * Quaternion.Euler(0, 0, -j * 9);
                        b.Puff(lobe, new Vector3(wide * .117f, length * (.63f - .148f * Abs(j)), .012f),
                            Color.Lerp(pearl, color, .11f * Abs(j)), 10, 7, 0, .39f, turn);
                        var dot = front + q * new Vector3(j * wide * .357f, length * (.74f - Abs(j) * .106f), .024f * sign);
                        b.Puff(dot, .026f * one, accent, 7, 4);
                    }
                    var medallion = front + q * new Vector3(0, .261f * length, .059f * sign);
                    b.Puff(medallion, new Vector3(.074f, .111f, .014f), rim, 13, 9, turn: q);
                    b.Star(medallion + forward * (.019f * sign), .071f, accent);
                }
            }
        }

        // Two independently scalloped hems and a gathered waistband. All
        // vertices are relative to the chest so the cloth follows the torso.
        public static void Skirt(Batch b, Design d, Color accent)
        {
            var color = C(d.garmentColor != 0 ? d.garmentColor : d.coat != 0 ? d.coat : 0xe94b9c);
            bool tutu = d.garment == Garment.Tutu;
            float depth = tutu ? .163f : d.garment == Garment.Skirt ? .246f : .31f;
            int folds = 11 + d.variation % 4;
            int n = 6 * folds;
            var lace = Color.Lerp(color, Color.white, .7f);
            for (int layer = 0; layer < 2; layer++)
            {
                Vector3 At(float angle, float t)
                {
                    float flutes = Sin(angle * folds);
                    float width = .286f + (.136f + layer * .046f + .029f * flutes + (tutu ? .061f : 0)) * t;
                    float bottom = depth * (1 - .292f * layer) + .015f * flutes;
                    return new Vector3(width * Sin(angle), .042f - bottom * t, width * .889f * Cos(angle));
                }
                for (int i = 0; i < n; i++)
                {
                    float a = 2 * PI * i / n, h = 2 * PI * (i + 1) / n;
                    var fabric = Dye(layer == 0 ? Color.Lerp(color, lace, .42f) : color, .92f + .08f * Cos(a * folds));
                    b.Face(At(a, 0), At(a, .91f), At(h, .91f), At(h, 0), fabric);
                    b.Face(At(a, .91f), At(a, 1), At(h, 1), At(h, .91f), layer == 0 ? lace : accent);
                    if (i % 6 == 0)
                        b.Puff(At(a, .96f), one * .014f, lace, 7, 4);
                }
            }
            b.Rod(down * .006f, up * .057f, .297f, .293f, accent, accent, 40);
            for (int s = -1; s <= 1; s += 2)
                b.Puff(new Vector3(s * .059f, .034f, .304f), new Vector3(.073f, .054f, .027f),
                    lace, 12, 6, turn: Quaternion.Euler(0, s * 14, s * 13));
            b.Puff(new Vector3(0, .03f, .337f), .035f * one, accent, 12, 6);
        }

        public static void Pack(Batch b, Back kind, Color color, Color accent, int variation)
        {
            Color rim = Dye(color, .62f), pale = Color.Lerp(Color.white, color, .31f);
            if (kind == Back.Cape)
            {
                Vector3 Hem(float u, float v) => new Vector3(u * (.237f + .195f * v),
                    -.611f * v + .056f * u * u + .026f * Sin(9 * u) * v,
                    .076f * u * u - .337f * v - .084f * Sin(PI * v) + .034f * Cos(11 * u));
                for (int i = 0; i < 24; i++)
                    for (int j = 0; j < 9; j++)
                    {
                        float x = i / 12f - 1, y = j / 9f;
                        var a = Hem(x, y);
                        var c = Hem(x + 1f / 12, y);
                        b.Face(a, c, Hem(x + 1f / 12, y + 1f / 9), Hem(x, y + 1f / 9),
                            j == 8 || i == 0 || i == 23 ? accent : Dye(color, .9f + .1f * Cos(11 * x)));
                    }
                // The embroidered star shares the waves of the cloth. Sample
                // each spoke in bands so the points hug the folds as well.
                Vector3 Stitch(int tip, float t)
                {
                    float angle = tip * PI / 5;
                    float span = (tip % 2 == 0 ? 1 : .45f) * t;
                    return Hem(.435f * Sin(angle) * span, .46f - .239f * Cos(angle) * span)
                        - forward * .009f;
                }
                for (int i = 0; i < 10; i++)
                    for (int j = 0; j < 7; j++)
                    {
                        float a = j / 7f, z = (j + 1) / 7f;
                        var p = Stitch(i, a);
                        var q = Stitch(i, z);
                        var s = Stitch(i + 1, z);
                        var n = Cross(q - p, s - p).normalized;
                        b.Tri(b.Vertex(p, n, accent), b.Vertex(q, n, accent), b.Vertex(s, n, accent));
                        if (j > 0) b.Tri(b.Vertex(p, n, accent), b.Vertex(s, n, accent),
                            b.Vertex(Stitch(i + 1, a), n, accent));
                    }
                return;
            }
            if (kind == Back.Fin)
            {
                for (int i = 0; i < 7; i++)
                {
                    var at = new Vector3(0, .025f - .109f * i, -.104f);
                    var q = Quaternion.Euler(-55 - i * 8, 0, 0);
                    b.Puff(at, new Vector3(.051f, .28f - i * .026f, .134f),
                        Color.Lerp(pale, color, i / 7f), 10, 7, 0, -.43f, q);
                }
                return;
            }
            if (kind == Back.Shell)
            {
                var p = new Vector3(0, -.197f, -.02f);
                b.Puff(p, new Vector3(.403f, .405f, .194f), rim, 22, 14);
                b.Ring(p, forward, .38f, .037f, accent);
                for (int j = 0; j < 7; j++)
                {
                    float a = j * Batch.Tau / 7;
                    var center = p + new Vector3(.241f * Cos(a), .241f * Sin(a), -.137f);
                    b.Puff(center, new Vector3(.112f, .12f, .065f), color, 7, 5);
                }
                b.Puff(p - forward * .174f, new Vector3(.15f, .158f, .067f), pale, 7, 5);
                return;
            }
            var centerPack = new Vector3(0, -.171f, -.036f);
            b.Puff(centerPack, new Vector3(.263f, .267f, .154f), color, 19, 11);
            b.Puff(centerPack - forward * .115f, new Vector3(.211f, .17f, .116f), rim, 14, 9);
            b.Star(centerPack - forward * .238f, .119f, accent, 5 + variation % 3);
            for (int s = -1; s <= 1; s += 2)
            {
                var p = centerPack + new Vector3(.241f * s, .026f, -.042f);
                float r = kind == Back.Jetpack ? .122f : .078f;
                b.Rod(p - up * .184f, p + up * .172f, r, r, rim, color, 15, true);
                b.Puff(p + up * .17f, one * r, pale, 12, 7);
                b.Ring(p + up * .075f, up, r, .014f, accent, 15);
                b.Ring(p - up * .119f, up, r, .014f, accent, 15);
                if (kind != Back.Jetpack) continue;
                b.Rod(p - .17f * up, p - .248f * up, r * .71f, r, C(0x302263), C(0x566481), 15, true);
                b.Puff(p - up * .317f, new Vector3(.078f, .175f, .078f), C(0x2bbef7), 10, 8, 0, .33f);
            }
        }

        public static void Swirls(Batch b, Design d)
        {
            var random = new Scatter(d.variation + 342);
            int tint = d.aura switch
            {
                Aura.Fire => 0xff7111,
                Aura.Hearts => 0xff4284,
                Aura.Frost or Aura.Bubbles => 0x82ebff,
                Aura.Leaves => 0x85e04e,
                _ => 0xffdb4d
            };
            for (int j = 0; j < 17; j++)
            {
                float a = j * 2.4f;
                var p = random.Range(.55f, .83f) * new Vector3(Sin(a), 0, Cos(a)) + up * random.Range(.15f, 1.32f);
                float r = random.Range(.022f, .066f);
                var color = Color.Lerp(C(tint), Color.white, random.Range(0, .48f));
                switch (d.aura)
                {
                    case Aura.Hearts:
                        for (int s = -1; s <= 1; s += 2)
                            b.Puff(p + right * (.36f * s * r), new Vector3(.54f, .99f, .57f) * r, color,
                                7, 5, 0, .31f, Quaternion.Euler(0, 0, -32 * s));
                        break;
                    case Aura.Fire:
                    case Aura.Leaves:
                        b.Puff(p, new Vector3(.51f, 1.44f, .46f) * r, color, 8, 6, 0, -.4f,
                            Quaternion.Euler(0, a * Rad2Deg, d.aura == Aura.Fire ? 12 : 46));
                        break;
                    case Aura.Bubbles:
                        b.Ring(p, forward, .85f * r, .083f * r, color, 12, 4);
                        b.Puff(p + new Vector3(.35f, .41f, 0) * r, .22f * r * one, Color.white, 6, 4);
                        break;
                    case Aura.Lightning:
                        var q = p + new Vector3(.31f, .11f, 0) * r;
                        var k = p - new Vector3(.31f, .11f, 0) * r;
                        b.Rod(p + up * 1.38f * r, k, .03f * r, .25f * r, Color.white, color, 5);
                        b.Rod(k, q, .25f * r, .25f * r, color, color, 5);
                        b.Rod(q, p - up * 1.38f * r, .25f * r, .02f * r, color, Color.white, 5);
                        break;
                    default:
                        b.Star(p, r, color, d.aura == Aura.Frost ? 6 : 4, .27f);
                        break;
                }
            }
        }
    }
}
