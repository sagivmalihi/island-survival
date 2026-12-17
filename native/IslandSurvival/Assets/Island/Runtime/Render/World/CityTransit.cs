using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;
using Spray = Island.World.TreeMesh.Spray;

namespace Island.World
{
    public sealed partial class CityView
    {
        // From the terminus, both rails curve through the vault. They carry on
        // through the square in shorter and shorter pieces as the grass takes over.
        static Vector3 Track(float z)
        {
            float x = SmoothStep(City.Tram.x, -.61f, InverseLerp(-11.6f, -1.4f, z));
            return new Vector3(x, .016f, z);
        }

        void Transit()
        {
            var b = new Batch();
            var rng = new Scatter(2073);
            var previous = Track(-Forest.Radius + .4f);
            for (int i = 1; i < 133; i++)
            {
                var p = Track(-Forest.Radius + .4f + i * .68f);
                var tangent = (p - previous).normalized;
                var across = Cross(up, tangent);
                var turn = Turn(up, Atan2(tangent.x, tangent.z) * Rad2Deg);
                if (rng.Roll > .18f && p.z < -2)
                {
                    if (i % 7 == 4)
                    {
                        b.Box(p + across * .49f, new Vector3(.92f, .045f, .174f), Oak, turn);
                        b.Box(p - across * .49f, new Vector3(.89f, .05f, .152f), Dye(Oak, .76f), turn * Turn(up, 13));
                    }
                    else b.Box(p + up * .001f, new Vector3(1.92f, .045f, .176f), Dye(Oak, rng.Range(.66f, 1.07f)), turn);
                }
                for (int s = -1; s <= 1; s += 2)
                {
                    if (p.z > 13 && rng.Roll < .29f) continue;
                    // Follow the precise centreline at each joint, keeping the
                    // rails continuous through the transition into the square.
                    var a = previous + right * (s * .696f);
                    var d = p + right * (s * .696f);
                    float span = (d - a).magnitude + .02f;
                    b.Box((a + d) * .5f, new Vector3(.156f, .049f, span), Coal, turn);
                    b.Box((a + d) * .5f + up * .031f, new Vector3(.081f, .034f, span), C(0x948374, Metal), turn);
                    if (i % 2 == 0 && p.z < -2)
                        b.Box(d + across * (.085f * s) + up * .031f, new Vector3(.07f, .055f, .084f), Brass, turn);
                }
                previous = p;
            }

            foreach (var p in City.Lamps) StreetLight(b, At(p), rng);
            var contact = Track(-15) + up * 4.46f;
            // A long dropper holds the line at tram height while the span
            // passes cleanly above the dial in the view down the avenue.
            var north = Suspension(b, -7.19f, 5.16f, -12.97f, 7.33f, 1.99f);
            var south = Suspension(b, -6.92f, 6.92f, -23.77f, 6.12f, .27f);
            Cable(b, contact, north, .063f, .021f, Iron);
            Cable(b, contact, south, .32f, .021f, Iron);
            Cable(b, north, Track(2.62f) + up * 5.76f, .68f, .022f, Iron);

            Garland(b, new Vector3(-5.91f, 4.74f, -6.68f), new Vector3(6.82f, 5.42f, -6.31f), .86f);
            Garland(b, new Vector3(-7.1f, 5.24f, 10.4f), new Vector3(7.81f, 4.7f, 10.1f), .92f);
            Garland(b, new Vector3(-13.61f, 4.2f, 7), new Vector3(-18.1f, 5.2f, 5), .68f);
            Garland(b, new Vector3(12.92f, 4.49f, -4.8f), new Vector3(17.69f, 4.6f, -4.3f), .75f);
            Draw(b, "Street lamps and rails");
            Tram();
            Car(City.Cab, right, false);
            Car(City.Van, forward, true);
        }

        static Vector3 Suspension(Batch b, float west, float east, float z, float y, float drop)
        {
            var a = new Vector3(west, y, z);
            var d = new Vector3(east, y, z);
            Cable(b, a, d, .51f, .022f, Iron);
            for (int i = 0; i < 2; i++)
            {
                var end = i == 0 ? a : d;
                var brace = i == 0 ? left : right;
                var lower = new Vector3(end.x, 2.62f, z);
                Bar(b, end + up * .24f, lower, .051f, Iron);
                Bar(b, end - up * .32f, lower + brace * 1.14f, .052f, Rust);
                b.Puff(end, one * .114f, Brass, 6, 4);
            }
            float t = InverseLerp(west, east, Track(z).x);
            var splice = Lerp(a, d, t) - up * (4 * t * (1 - t) * .51f);
            var contact = splice - up * drop;
            Bar(b, splice, contact, .021f, Iron);
            b.Puff(contact, one * .074f, Copper, 6, 4);
            return contact;
        }

        static void Garland(Batch b, Vector3 a, Vector3 d, float drop)
        {
            Cable(b, a, d, drop, .019f, Iron);
            int count = FloorToInt((d - a).magnitude / .58f);
            for (int j = 1; j < count; j++)
            {
                float t = j / (float)count;
                var p = a + (d - a) * t - up * (4 * t * (1 - t) * drop);
                Bar(b, p, p - up * .13f, .024f, Iron, 4);
                if (j % 7 != 0)
                    b.Puff(p - up * .168f, new Vector3(.064f, .091f, .064f), j % 4 == 0 ? Copper : Honey, 6, 4);
            }
        }

        static void StreetLight(Batch b, Vector3 p, Scatter rng)
        {
            float h = rng.Range(2.63f, 2.93f);
            var axis = (up + rng.Circle(rng.Roll < .19f ? .159f : .013f)).normalized;
            var cap = p + axis * h;
            b.Rod(p, cap, .116f, .068f, Teal, Iron, 9);
            b.Rod(p, p + axis * .59f, .264f, .151f, Iron, Copper, 10, true);
            b.Rod(p + axis * .53f, p + axis * .63f, .186f, .16f, Brass, Brass, 10);
            b.Rod(cap - axis * .19f, cap, .094f, .229f, Iron, Brass, 8);
            var bulb = axis.y < .999f || rng.Roll < .54f ? DarkGlass : Honey;
            b.Rod(cap, cap + axis * .52f, .148f, .232f, bulb, bulb, 6, true);
            for (int k = 0; k < 6; k++)
            {
                var radial = Radial(k * Batch.Tau / 6);
                Bar(b, cap + .17f * radial, cap + axis * .52f + .253f * radial, .021f, Iron, 4);
            }
            b.Rod(cap + axis * .51f, cap + axis * .75f, .309f, .071f, Copper, Iron, 8, true);
            b.Puff(cap + axis * .78f, one * .071f, Gold, 6, 4);
        }

        void Tram()
        {
            var b = new Batch();
            var ivy = new TreeMesh();
            var rng = new Scatter(511);
            var p = Flat(City.Tram);
            var red = C(0xc23826, Metal);
            var wine = C(0x711f1e, Metal);
            var cream = C(0xffdd95, Metal);
            b.Box(p + up * .513f, new Vector3(1.85f, .37f, 6.13f), Coal);
            b.Box(p + up * .96f, new Vector3(2.03f, .89f, 6.18f), red);
            b.Box(p + up * 1.89f, new Vector3(1.94f, 1.22f, 6.07f), cream);
            b.Box(p + up * 2.58f, new Vector3(2.19f, .23f, 6.38f), wine);
            b.Box(p + up * 2.763f, new Vector3(2.02f, .174f, 6.26f), Copper);
            b.Box(p + up * 2.89f, new Vector3(1.59f, .166f, 5.58f), Teal);
            for (int i = -1; i <= 1; i += 2)
            {
                var f = new Front(b, p + forward * (i * 3.09f), forward * i);
                f.Box(0, .46f, .051f, 2.19f, .151f, .221f, Iron);
                f.Box(0, .297f, .123f, 1.79f, .111f, .151f, Coal);
                f.Box(0, 1.371f, .037f, 2.137f, .084f, .107f, Brass);
                f.Box(0, .693f, .035f, 2.086f, .047f, .079f, Brass);
                f.Pane(0, 1.93f, .019f, 1.82f, 1.01f, DarkGlass);
                Shards(f, -.66f, 2.02f, .024f, .206f, .358f, 982 + i);
                Shards(f, .124f, 1.98f, .024f, .27f, .392f, 346 + i);
                // An unhooked wiper and the opening of the old traction vents.
                Bar(b, f.P(.212f, 1.48f, .067f), f.P(-.216f, 1.693f, .071f), .017f, Iron, 5);
                Bar(b, f.P(-.34f, 1.597f, .071f), f.P(-.007f, 1.82f, .073f), .026f, Coal, 5);
                f.Disk(.212f, 1.48f, .084f, .048f, Rust, 8);
                for (int j = -1; j <= 1; j += 2)
                {
                    f.Box(.431f * j, 1.92f, .052f, .077f, 1.086f, .091f, cream);
                    f.Box(.951f * j, 1.92f, .035f, .11f, 1.11f, .088f, red);
                    for (int k = 0; k < 3; k++)
                    {
                        f.Pane(.611f * j, 1.04f + k * .079f, .021f, .467f, .052f, Cavity);
                        f.Box(.613f * j, 1.064f + k * .079f, .044f, .472f, .024f, .047f, k == 1 ? Rust : wine);
                    }
                    f.Disk(.801f * j, .849f, .083f, .093f, Brass, 12);
                    f.Disk(.801f * j, .849f, .103f, .057f, j == 1 ? C(0xbe5732, Glass) : Cavity, 10);
                }
                f.Disk(0, 1.036f, .087f, .244f, Iron);
                f.Disk(0, 1.036f, .165f, .21f, Gold);
                f.Disk(0, 1.036f, .202f, .15f, C(0xbdb799, Glass));
                f.b.Ring(f.P(0, 1.036f, .204f), f.n, .166f, .022f, Copper, 18, 5);
                f.Disk(.01f, 1.048f, .219f, .053f, Chalk, 8);
                Bar(b, f.P(-.14f, 1, .224f), f.P(-.037f, 1.075f, .225f), .01f, Coal, 4);
                Bar(b, f.P(-.037f, 1.075f, .225f), f.P(.11f, .918f, .226f), .01f, Coal, 4);
                f.Box(0, 2.685f, .121f, 1.034f, .465f, .146f, Brass, -9);
                f.Box(0, 2.685f, .207f, .957f, .392f, .038f, Teal, -9);
                // An enamel number seven survives on both destination boards.
                f.Box(.019f, 2.8f, .235f, .196f, .041f, .027f, Chalk, -9);
                f.Box(-.016f, 2.67f, .236f, .041f, .272f, .027f, Chalk, 17);
                f.Disk(-.384f, 2.75f, .238f, .034f, Brass, 8);
                f.Disk(.384f, 2.62f, .238f, .034f, Rust, 8);
                for (int k = -2; k <= 2; k++)
                    f.Box(k * .26f, .396f, .156f, .042f, .211f, .053f, Iron);
                RoofVine(f, ivy, rng, .82f, 2.81f, .206f, i < 0 ? 1.61f : 2.18f, false);
                RoofVine(f, ivy, rng, -.94f, 2.79f, .129f, .73f, true);
                Drape(f, ivy, rng, .93f, 1.38f, .093f, .76f, false);
                IvyBed(f, ivy, rng, .67f, 2.86f, -.43f, .46f);
                IvyBed(f, ivy, rng, -.76f, 2.87f, -.24f, .31f);
                IvyBed(f, ivy, rng, -.77f, .54f, .109f, .198f);

                var wall = new Front(b, p + right * i * 1.016f, right * i);
                wall.Box(0, .636f, .04f, 6.21f, .066f, .075f, Brass);
                wall.Box(0, 1.36f, .04f, 6.21f, .087f, .082f, Brass);
                for (int j = -3; j <= 3; j++)
                {
                    float u = j * .859f;
                    if (Abs(j) < 3)
                    {
                        wall.Pane(u, 1.949f, .021f, .761f, .945f, j == -1 ? Cavity : DarkGlass);
                        if (j == 2 || j == 0 && i < 0)
                            Shards(wall, u + .05f, 1.92f, .026f, .282f, .378f, 73 + i + 4 * j);
                        if (j == -2)
                            Shards(wall, u - .114f, 1.798f, .026f, .173f, .256f, 88 + i);
                        if (j == -1)
                        {
                            Board(wall, u, 1.84f, .072f, .97f, 24, Dye(Oak, 1.23f));
                            Board(wall, u, 2.08f, .141f, .96f, -16, Oak);
                        }
                        wall.Pane(u, 2.188f, .036f, .762f, .041f, Brass);
                        wall.Pane(u, 1.02f, .027f, .701f, .342f, wine);
                        wall.Pane(u, 1.02f, .033f, .649f, .298f, red);
                    }
                    else
                    {
                        wall.Box(u, 1.46f, .034f, .82f, 1.93f, .085f, wine);
                        for (int s = -1; s <= 1; s += 2)
                        {
                            wall.Pane(u + s * .192f, 1.854f, .081f, .283f, 1.015f, DarkGlass);
                            wall.Box(u + s * .31f, 1.187f, .134f, .037f, .91f, .044f, Gold);
                        }
                        wall.Box(u, .398f, .147f, .957f, .073f, .292f, Iron);
                    }
                    if (j % 2 == 0)
                        RoofVine(wall, ivy, rng, u + .21f, 2.856f, .121f, rng.Range(.79f, 2.11f), j == 2);
                    else IvyBed(wall, ivy, rng, u, 2.86f, -.23f, j == -3 ? .441f : .319f);
                }
                for (int j = -1; j <= 1; j += 2)
                {
                    float hub = 1.84f * j;
                    b.Rod(wall.P(hub, .383f, -.37f), wall.P(hub, .383f, -.094f),
                        .355f, .355f, Iron, Coal, 18, true);
                    b.Ring(wall.P(hub, .383f, -.073f), wall.n, .287f, .032f, Slate, 16, 4);
                    wall.Disk(hub, .383f, -.043f, .173f, Iron, 14);
                    wall.Disk(hub, .383f, -.019f, .093f, Brass, 8);
                    for (int k = -1; k <= 1; k += 2)
                        wall.Disk(hub + k * .13f, .383f, -.019f, .027f, Brass, 6);
                }
                wall.Box(0, .372f, -.054f, 3.7f, .071f, .051f, Rust, -1.62f);
                var bottom = p + up * 2.95f + right * i * .37f;
                var top = p + up * 4.46f + right * i * .37f;
                for (int j = -1; j <= 1; j += 2)
                {
                    var elbow = bottom + up * .741f + forward * j * .91f;
                    Bar(b, bottom, elbow, .044f, Iron);
                    Bar(b, elbow, top, .04f, Iron);
                }
            }
            Bar(b, p + up * 4.46f - left * .56f, p + up * 4.46f + left * .56f, .048f, Brass);
            Building(b, ivy, "Last tram", City.Tram, 1.09f, 3.26f);
        }

        static void RoofVine(Front wall, TreeMesh ivy, Scatter rng, float u, float y, float depth,
            float length, bool bloom)
        {
            var root = wall.P(u - .18f, 2.814f, -.269f);
            var rim = wall.P(u - .077f, 2.906f, .013f);
            var stem = C(0x697035, Timber);
            Bar(wall.b, root, rim, .034f, stem, 4);
            Bar(wall.b, rim, wall.P(u, y, depth), .031f, stem, 4);
            Drape(wall, ivy, rng, u, y, depth, length, bloom);
        }

        static void IvyBed(Front f, TreeMesh ivy, Scatter rng, float u, float y, float z, float width)
        {
            var at = f.P(u, y, z);
            f.b.Puff(at - up * (.041f * width), new Vector3(width, .22f * width, width * .79f), C(0x546522, Timber), 8, 4);
            for (int i = 0; i < 10; i++)
            {
                var dir = Radial(i * 2.4f);
                var p = at + width * .46f * dir;
                ivy.Fan(i % 3 == 0 ? Spray.Fern : Spray.Laurel, p,
                    width * (dir * 1.79f + up * rng.Range(.08f, 1.23f)), Cross(up, dir) * width * 1.49f,
                    (dir + up).normalized, Leaf(rng), .094f);
            }
        }

        void Car(Point site, Vector3 direction, bool van)
        {
            var rng = new Scatter(van ? 1387 : 837);
            var b = new Batch();
            var ivy = new TreeMesh();
            var center = Flat(site);
            var body = new Front(b, center, direction);
            var enamel = C(van ? 0x558d82 : 0xd39a35, Metal);
            float length = van ? 4 : 3.59f;
            body.Box(0, .585f, 0, 1.72f, .621f, length, enamel);
            body.Box(0, 1.066f, -.328f, 1.61f, .59f, length * .564f, DarkGlass);
            body.Box(0, 1.39f, -.328f, 1.71f, .137f, length * .58f, van ? Limestone : enamel);
            body.Box(0, .643f, length * .5f, 1.47f, .32f, .061f, Coal);
            var rear = new Front(b, center - direction * (length * .5f), -direction);
            rear.Box(0, .414f, .048f, 1.81f, .086f, .151f, Iron);
            rear.Box(0, .762f, .029f, 1.724f, .052f, .061f, Brass);
            rear.Box(0, .577f, .042f, .414f, .16f, .051f, Teal);
            rear.Pane(0, .578f, .072f, .297f, .039f, Limestone);
            Shards(rear, .39f, 1.12f, .332f - length * .218f, .231f, .181f, 162);
            if (!van)
            {
                body.Box(0, 1.536f, -.33f, .63f, .18f, .34f, Iron);
                rear.Box(0, 1.536f, .506f - length * .5f, .48f, .119f, .028f, enamel);
                for (int j = -2; j <= 2; j++)
                    rear.Pane(j * .088f, 1.542f, .524f - length * .5f, .038f, .083f, Coal);
            }
            for (int k = -4; k <= 4; k++)
                body.Box(k * .106f, .642f, length * .5f + .039f, .036f, .304f, .028f, Brass);
            for (int i = -1; i <= 1; i += 2)
            {
                body.Disk(i * .6f, .671f, length * .5f + .091f, .141f, Chalk, 12);
                rear.Disk(i * .676f, .633f, .059f, .122f, Iron, 10);
                rear.Disk(i * .676f, .633f, .071f, .083f, i == 1 ? C(0xcd341c, Metal) : Cavity, 10);
                var side = new Front(b, center + body.x * i * .86f, body.x * i);
                side.Box(.324f * i, 1.11f, .014f, .082f, .59f, .077f, enamel);
                side.Box(0, .816f, .024f, length, .039f, .062f, Brass);
                for (int j = -1; j <= 1; j += 2)
                {
                    side.Disk(j * 1.14f, .327f, .059f, .329f, Coal, 14);
                    side.Disk(j * 1.14f, .327f, .094f, .182f, Slate, 12);
                    side.Box(i * .328f + j * length * .282f, 1.12f, .01f, .089f, .58f, .121f, enamel);
                }
                Bar(b, side.P(.53f, 1.427f, -.14f), side.P(.66f, 1.49f, .122f), .032f, C(0x63722a), 4);
                Drape(side, ivy, rng, .66f, 1.49f, .122f, 1.27f, false);
            }
            Building(b, ivy, van ? "Delivery van" : "Yellow cab", site,
                van ? .89f : length * .5f, van ? length * .5f : .89f);
        }
    }
}
