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
        static readonly int[] Facades = { 0xdfac78, 0xe4b77e, 0xbe7553, 0x9ab6a3, 0xe1bf94, 0xc98568,
            0xd0a76f, 0x80a99f, 0x9ca99e, 0xc9936a, 0xe4c095, 0xce835e };
        static readonly int[] Shutters = { 0x275c60, 0x4c8783, 0x9d523c, 0x346979, 0x748252 };

        // Radial courses of stone. The inner and outer curves have separate
        // faces so a true vaulted opening also reads well from below.
        static void Arch(Front f, float u, float y, float front, float thickness,
            float radius, float width, Color tint, int count, int breach = -3)
        {
            float rear = front - thickness;
            for (int i = 0; i < count; i++)
            {
                if (i == breach || i == breach + 1) continue;
                float a = PI * i / count, b = PI * (i + 1) / count;
                float r = radius + width;
                var p = f.P(u + radius * Cos(a), y + radius * Sin(a), front);
                var q = f.P(u + radius * Cos(b), y + radius * Sin(b), front);
                var s = f.P(u + r * Cos(a), y + r * Sin(a), front);
                var t = f.P(u + r * Cos(b), y + r * Sin(b), front);
                var d = f.n * (rear - front);
                var color = Dye(tint, 1 - .048f * (i * 7 % 4));
                f.b.Face(p, s, t, q, color);
                f.b.Face(p, q, q + d, p + d, Dye(color, .78f));
                f.b.Face(s, s + d, t + d, t, color);
                f.b.Face(p + d, q + d, t + d, s + d, color);
                if (i == breach - 1) f.b.Face(q, t, t + d, q + d, Dye(color, .67f));
                if (i == breach + 2) f.b.Face(p, p + d, s + d, s, Dye(color, .74f));
            }
        }

        void Buildings()
        {
            int index = 0;
            foreach (var lot in City.Blocks)
            {
                int i = index++;
                var rng = new Scatter(749 + 23 * i);
                var b = new Batch();
                var vines = new TreeMesh();
                float h = lot.half;
                var at = Flat(lot.at);
                int floors = i < 2 ? 2 : i == 2 || i == 5 ? 3 : 2 + rng.Index(3);
                bool ruin = i == 1 || i == 2 || i == 5 || i == 10 || i == 14 || i % 3 == 0;
                int intact = ruin ? floors - 1 : floors;
                const float rise = 2.72f;
                float top = rise * intact;
                var wash = C(Facades[i % Facades.Length], Plaster);
                var frame = C(Shutters[i % Shutters.Length], Timber);
                b.Box(at + up * (top * .5f), new Vector3(h * 2, top, h * 2), wash);
                for (int j = 0; j <= intact; j++)
                {
                    float e = h * 2 + (j == intact ? .42f : .24f);
                    b.Box(at + up * (j == 0 ? .23f : rise * j - .09f),
                        new Vector3(e, j == 0 ? .31f : .18f, e), j == 0 ? Slate : Limestone);
                }
                for (int side = 0; side < 4; side++)
                {
                    var n = side switch { 0 => back, 1 => right, 2 => forward, _ => left };
                    var f = new Front(b, at + n * h, n);
                    Kerb(b, f, h, rng);
                    var columns = h < 2.8f ? 2 : 3;
                    float spacing = (2 * h - .46f) / columns;
                    bool awning = (i + side) % 3 == 0 || i == 1 && side == 3;
                    for (int bay = 0; bay < columns; bay++)
                    {
                        float u = spacing * (bay - .5f * (columns - 1));
                        bool door = bay == (i + side) % columns;
                        ArcadeBay(f, u, spacing, frame, door, rng);
                        for (int floor = 1; floor < intact; floor++)
                        {
                            float level = rise * floor;
                            bool balcony = bay == 1 && floor == 1 && !awning && rng.Roll < .72f;
                            Window(f, u, level, frame, rng, balcony);
                        }
                        if (ruin) BrokenBay(f, u, top, spacing, wash, frame, rng);
                        if (rng.Roll < .69f)
                        {
                            float start = u + spacing * .35f;
                            float drop = rng.Range(.97f, Min(5.5f, top - .37f));
                            Drape(f, vines, rng, start, top + .08f, .24f, drop, i % 3 == 1);
                            if (ruin || rng.Roll < .4f)
                                Drape(f, vines, rng, start - .36f, top + .13f, .19f, drop * .67f, false);
                        }
                    }
                    if ((side + i) % 3 != 0) Downspout(f, -h + .29f, top, ruin);
                    if (ruin && side != i % 4) Spill(f, rng.Range(1 - h, h - 1), rng);
                    if (awning) Awning(f, h * .76f, i % 2 == 0 ? 0x277d77 : 0xc85937, rng);
                    if ((side + 2 * i) % 5 == 0) Sign(f, h - .49f, 2.71f, frame, i % 3);
                    f.Box(-h + .11f, top * .5f, .043f, .23f, top, .11f, Limestone);
                    f.Box(h - .11f, top * .5f, .043f, .23f, top, .11f, Limestone);
                    if (ruin || side == 1)
                    {
                        // Loose masonry at the base of a missing storey.
                        for (int j = 0; j < 9; j++)
                        {
                            float size = rng.Range(.072f, .31f);
                            var p = f.P(rng.Range(-h, h), .112f, rng.Range(.19f, .82f));
                            b.Box(p, new Vector3(size, size * .73f, size * .64f),
                                j % 3 == 0 ? C(0xb36348) : Slate, Turn(up, rng.Range(-60, 60)) * Turn(right, 13));
                        }
                    }
                }
                if (!ruin) Roof(b, at + up * top, h, i, rng);
                else
                {
                    var beam = at + up * (top + 1.36f);
                    b.Box(beam, new Vector3(.16f, .29f, 2 * h + .73f), Iron, Turn(up, -16) * Turn(right, 19));
                    Bar(b, beam - right * h, beam + right * h + up * 1.11f, .068f, Iron);
                }
                Building(b, vines, "Old town " + i, lot.at, h + .1f, h + .1f);
            }
        }

        static void ArcadeBay(Front f, float u, float width, Color frame, bool door, Scatter rng)
        {
            float r = Min(width * .35f, .76f);
            float baseY = door ? .12f : .48f;
            const float spring = 1.8f;
            var inner = door ? Dye(frame, .49f) : DarkGlass;
            f.Pane(u, (baseY + spring) * .5f, .021f, 2 * r, spring - baseY, inner);
            var hub = f.P(u, spring, .032f);
            for (int k = 0; k < 9; k++)
            {
                float a = k * PI / 9, d = (k + 1) * PI / 9;
                f.Triangle(hub, hub + r * (Cos(a) * f.x + Sin(a) * up),
                    hub + r * (Cos(d) * f.x + Sin(d) * up), DarkGlass);
            }
            Arch(f, u, spring, .158f, .17f, r, .124f, Limestone, 9);
            for (int j = -1; j <= 1; j += 2)
            {
                f.Box(u + j * (r + .066f), (spring + baseY) * .5f, .073f, .13f, spring - baseY, .17f, Limestone);
                f.Box(u + j * (r + .066f), spring, .088f, .23f, .107f, .22f, Chalk);
                var end = f.P(u + j * r * .718f, spring + r * .703f, .069f);
                Bar(f.b, f.P(u, spring, .069f), end, .024f, Brass, 4);
            }
            f.Box(u, spring, .069f, r * 2, .083f, .072f, frame);
            f.Box(u, 1.29f, .068f, .066f, 1.79f, .055f, frame);
            if (door)
            {
                f.Box(u, .57f, .072f, r * 1.89f, .84f, .087f, frame);
                f.Box(u, .126f, .152f, r * 2.32f, .125f, .36f, Slate);
                f.Disk(u + .116f, 1, .149f, .05f, Brass, 8);
            }
            else
            {
                f.Box(u, .456f, .107f, 2 * r + .25f, .14f, .23f, Chalk);
                if (rng.Roll < .75f)
                    Shards(f, u + rng.Range(-.18f, .18f), 1.16f, .027f, r * .75f, .57f, rng.Index(500) + 1);
                if (rng.Roll < .48f)
                {
                    int count = 2 + rng.Index(2);
                    for (int j = 0; j < count; j++)
                        Board(f, u, .83f + .41f * j, .16f + .076f * j, 2 * r + .28f, rng.Range(-24, 24),
                            Dye(Oak, rng.Range(.81f, 1.42f)));
                }
            }
        }

        static void Window(Front f, float u, float level, Color shade, Scatter rng, bool balcony)
        {
            float y = level + 1.33f;
            f.Pane(u, y, .025f, 1.04f, 1.6f, DarkGlass);
            if (rng.Roll < .55f)
                Shards(f, u + rng.Range(-.1f, .1f), y - .11f, .031f, .402f, .596f, rng.Index(500) + 1);
            f.Box(u, y, .07f, .067f, 1.63f, .081f, Iron);
            f.Box(u, y + .24f, .07f, 1.04f, .066f, .082f, Iron);
            f.Box(u, y + .84f, .087f, 1.31f, .152f, .178f, Limestone);
            f.Box(u, y - .84f, .105f, 1.28f, .128f, .21f, Chalk);
            for (int side = -1; side <= 1; side += 2)
            {
                f.Box(u + side * .547f, y, .055f, .097f, 1.59f, .131f, Limestone);
                if (rng.Roll < .27f) continue;
                float offset = u + side * .735f;
                float angle = rng.Roll < .39f ? rng.Range(-38f, 38f) : 0;
                f.Box(offset, y, .135f, .299f, 1.51f, .089f, shade, angle);
                if (angle == 0)
                    for (int k = -1; k <= 1; k++)
                        f.Pane(offset, y + .49f * k, .184f, .295f, .051f, Dye(shade, .6f));
            }
            if (!balcony) return;
            f.Box(u, level + .18f, .29f, 1.92f, .196f, .68f, Chalk);
            f.Box(u, level + 1, .61f, 1.87f, .07f, .079f, Iron);
            for (int k = -4; k <= 4; k++)
                Bar(f.b, f.P(u + .217f * k, level + .24f, .61f), f.P(u + .217f * k, level + 1, .61f), .027f, Iron, 4);
        }


        static void Roof(Batch b, Vector3 p, float h, int index, Scatter rng)
        {
            float rise = h * .42f;
            var tile = index % 3 == 2 ? Copper : C(0x995c48);
            for (int i = 0; i < 4; i++)
            {
                float a = PI * .5f * i;
                var n = Radial(a);
                var x = Cross(up, n);
                var basePoint = p + n * (h + .15f);
                var crown = p + n * (.56f * h) + up * rise;
                b.Face(basePoint - x * (h + .16f), basePoint + x * (h + .16f), crown + x * (.56f * h), crown - x * (.56f * h), tile);
                for (int j = -3; j <= 3; j++)
                    Bar(b, basePoint + x * (j * h * .33f), crown + x * (j * h * .18f), .032f, Dye(tile, .74f), 4);
            }
            b.Box(p + up * rise, new Vector3(1.14f * h, .166f, 1.14f * h), Slate);
            var chimney = p + up * (rise + .19f) + right * (h * .49f);
            b.Box(chimney, new Vector3(.54f, 1.71f, .65f), C(0xa26448, Plaster));
            b.Box(chimney + up * .86f, new Vector3(.71f, .2f, .82f), Limestone);
            if (rng.Roll < .65f)
            {
                var mast = p - right * (h * .36f);
                Bar(b, mast, mast + up * 3.76f, .049f, Iron);
                for (int j = 0; j < 3; j++)
                    Bar(b, mast + up * (3.7f - j * .37f) - right * .63f, mast + up * (3.53f - j * .37f) + right * .63f, .03f, Iron, 4);
            }
        }

        static void Awning(Front f, float half, int dye, Scatter rng)
        {
            int count = CeilToInt(half * 6.7f);
            float step = 2 * half / count;
            float sag = rng.Range(.067f, .26f);
            int tear = rng.Index(count + 4);
            for (int j = 0; j < count; j++)
            {
                float u = -half + j * step;
                var tint = C(j % 2 == 0 ? dye : 0xf6dfa9, Cloth);
                float drop = rng.Roll < .17f ? .022f : rng.Range(.12f, .27f);
                var p = f.P(u, 3, .03f);
                var q = f.P(u, 2.55f - sag * Sin(PI * j / count), 1.18f);
                var end = f.P(u + step, 2.55f - sag * Sin(PI * (j + 1) / count), 1.18f);
                var dx = f.x * step;
                if (j == tear)
                {
                    var corner = p + dx * .25f + f.n * .92f - up * .86f;
                    f.Triangle(corner, p + dx, p, tint);
                    f.Triangle(p, p + dx, corner, Dye(tint, .74f));
                    continue;
                }
                f.b.Face(q, end, p + dx, p, tint);
                f.b.Face(p, p + dx, end, q, Dye(tint, .83f));
                f.b.Face(q - up * drop, end - up * drop * (j == tear + 1 ? 1.96f : .84f), end, q, Dye(tint, .93f));
            }
            for (int i = -1; i <= 1; i += 2)
                Bar(f.b, f.P(half * i, 2.16f), f.P(half * i, 2.55f, 1.18f), .038f, Iron);
        }

        static void Sign(Front f, float u, float y, Color frame, int motif)
        {
            var end = f.P(u, y + .41f, .96f);
            Bar(f.b, f.P(u, y + .41f), end, .05f, Iron);
            Bar(f.b, f.P(u, y + .76f), end, .034f, Iron);
            Bar(f.b, f.P(u, y + .31f, .71f), f.P(u, y + .42f, .71f), .037f, Brass);
            var disk = f.P(u, y, .71f);
            f.b.Rod(disk - f.x * .074f, disk + f.x * .074f, .37f, .37f, frame, frame, 16, true);
            // Worn enamel signs for the café, florist and clockmaker.
            var enamel = C(0xffe7b7, Cloth);
            for (int i = -1; i <= 1; i += 2)
            {
                var center = disk + i * f.x * .085f;
                var face = new Front(f.b, center, i * f.x);
                f.b.Ring(center, face.n, .346f, .024f, Gold, 18, 4);
                if (motif == 0)
                {
                    f.b.Ring(face.P(-.146f, -.013f), face.n, .062f, .018f, enamel, 10, 4);
                    f.b.Face(face.P(-.099f, -.109f, .011f), face.P(.099f, -.109f, .011f),
                        face.P(.159f, .056f, .011f), face.P(-.159f, .056f, .011f), enamel);
                    face.Pane(0, -.15f, 0, .297f, .026f, Gold);
                    for (int j = -1; j <= 1; j += 2)
                    {
                        var mid = face.P(.068f * j - .019f, .157f);
                        Bar(f.b, face.P(.068f * j, .102f), mid, .012f, enamel, 4);
                        Bar(f.b, mid, face.P(.068f * j + .014f, .207f), .012f, enamel, 4);
                    }
                }
                else if (motif == 1)
                {
                    var last = face.P(.23f, 0);
                    for (int k = 1; k <= 48; k++)
                    {
                        float angle = k * Batch.Tau / 48;
                        float r = .176f + .054f * Cos(6 * angle);
                        var next = face.P(r * Cos(angle), r * Sin(angle));
                        face.Triangle(center, last, next, enamel);
                        last = next;
                    }
                    face.Disk(0, 0, .014f, .088f, Brass, 12);
                }
                else
                {
                    f.b.Ring(center, face.n, .214f, .017f, enamel, 16, 4);
                    Bar(f.b, center, face.P(.093f, .082f), .019f, enamel, 4);
                    Bar(f.b, center, face.P(-.13f, .086f), .016f, enamel, 4);
                    face.Disk(0, 0, .027f, .043f, Gold, 8);
                }
            }
        }
    }
}
