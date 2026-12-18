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
        readonly Transform[] swifts = new Transform[4], wings = new Transform[8];

        void Skyline()
        {
            // A broken promenade marks the playable edge. Three rings of roofs
            // continue below it, into the warm haze around the hills.
            var rng = new Scatter(423);
            for (int quarter = 0; quarter < 4; quarter++)
            {
                var b = new Batch();
                var ivy = new TreeMesh();
                const int segments = 192;
                for (int i = 0; i < segments / 4; i++)
                {
                    int k = i + quarter * segments / 4;
                    var a = Radial(k * Batch.Tau / segments) * (Forest.Radius + .19f);
                    var d = Radial((k + 1) * Batch.Tau / segments) * (Forest.Radius + .19f);
                    var inward = -(a + d).normalized;
                    var face = new Front(b, (a + d) * .5f, inward);
                    var width = (a - d).magnitude;
                    face.Box(0, -.55f, 0, width + .03f, 1.83f, .47f, Slate);
                    face.Box(0, .39f, 0, width + .049f, .124f, .54f, Limestone);
                    if (k % 2 == 0)
                    {
                        b.Box(a + up * .66f, new Vector3(.58f, 1.38f, .58f), Limestone);
                        b.Box(a + up * 1.357f, new Vector3(.686f, .152f, .686f), Chalk);
                        b.Puff(a + up * 1.54f, one * .182f, Copper, 8, 4);
                    }
                    if (rng.Roll > .14f)
                    {
                        Bar(b, a + up * 1.21f, d + up * 1.21f, .051f, Iron);
                        for (int j = -2; j <= 2; j++)
                            face.Box(j * .433f, .847f, 0, .049f, .779f, .046f, Teal, rng.Range(-6, 6));
                    }
                    if (rng.Roll < .61f) Drape(face, ivy, rng, .41f, 1.18f, .19f, .86f, k % 3 == 0);
                }
                var towers = new Batch();
                var detail = new Scatter(7243 + quarter);
                for (int ring = 0; ring < 3; ring++)
                {
                    int count = 14 + ring * 3;
                    for (int i = 0; i < count; i++)
                    {
                        float angle = (quarter + (i + rng.Range(.16f, .88f)) / count) * PI * .5f;
                        var outward = Radial(angle);
                        float distance = Forest.Radius + 11 + ring * 16 + rng.Range(-3, 4);
                        float width = rng.Range(5.5f, 9.1f);
                        float height = ring == 0 ? rng.Range(5.6f, 15) : rng.Range(11, 21 + ring * 8);
                        if (outward.z > .85f) height *= .71f;
                        var tint = Color.Lerp(C(Facades[rng.Index(Facades.Length)]),
                            C(0x687792), .17f + ring * .29f);
                        var at = outward * distance;
                        var face = new Front(towers, at, -outward);
                        face.Box(0, (height - 12) * .5f, -3.4f, width, height + 12, 6.8f, tint);
                        face.Box(0, height, -3.4f, width + .43f, .34f, 7.12f, Limestone);
                        int bays = Max(2, FloorToInt(width / 1.68f));
                        int pattern = (i + quarter * 3 + ring * 2) % 6;
                        if (ring == 0)
                        {
                            face.Box(0, height - .37f, .07f, width + .072f, .114f, .16f, Copper);
                            face.Box(0, height - 2.74f, -3.4f, width + .23f, .14f, 7, Limestone);
                            if (pattern % 2 == 0)
                            {
                                FracturedWall(face, 0, height + .172f, width, detail.Range(.87f, 2.87f), .34f,
                                    tint, detail);
                                Bar(towers, face.P(-width * .44f, height, -.17f),
                                    face.P(-width * .32f, height + 3.17f, -.74f), .081f, Iron, 5);
                            }
                            else if (pattern == 1)
                            {
                                for (int j = 0; j < bays; j++)
                                    BrokenBay(face, ((j + .5f) / bays - .5f) * width, height + .127f, width / bays,
                                        tint, Teal, detail);
                            }
                            float u = detail.Range(-.36f, .36f) * width;
                            Drape(face, ivy, detail, u, height + .21f, .23f, detail.Range(1.73f, 4.37f), false);
                            Drape(face, ivy, detail, u + .73f, height + .17f, .22f, detail.Range(2.1f, 3.92f), pattern == 2);
                        }
                        for (int j = 0; j < bays; j++)
                        {
                            float u = ((j + .5f) / bays - .5f) * width;
                            for (float y = height - 1.59f; y > -3; y -= 2.71f)
                            {
                                if (rng.Roll < .19f) continue;
                                var pane = rng.Roll < .084f ? C(0xbc9268) : Dye(DarkGlass, rng.Range(.58f, 1.13f));
                                float heightOfGlass = pattern == 2 ? 2.07f : 1.59f;
                                face.Pane(u, y, .04f, .95f, heightOfGlass, detail.Roll < .31f ? Cavity : pane);
                                if (ring == 0 && y > 0)
                                {
                                    face.Pane(u, y - heightOfGlass * .5f, .063f, 1.17f, .115f, Limestone);
                                    if (detail.Roll < .67f)
                                        face.Pane(u, y + .29f, .083f, .98f, .092f, Copper);
                                    else
                                        face.Box(u, y, .083f, 1.37f, .202f, .066f, Oak, detail.Range(-29, 24));
                                }
                            }
                        }

                        float roof = height;
                        if (ring > 0)
                        {
                            int steps = 1 + rng.Index(3);
                            for (int j = 0; j < steps; j++)
                            {
                                float h = rng.Range(1.22f, 4.23f);
                                face.Box(0, roof + h * .5f, -3.4f, width * (.74f - j * .157f), h, 5 - j, tint);
                                roof += h;
                            }
                        }
                        var top = at + up * roof + outward * 3.4f;
                        if (pattern == 4 || pattern == 5 && ring > 0)
                        {
                            towers.Rod(top, top + up * rng.Range(3, 9), .44f, .044f, Teal, Iron, 6);
                        }
                        else if (pattern == 3 && ring < 2)
                        {
                            for (int k = 0; k < 4; k++)
                            {
                                var leg = Radial(k * PI * .5f) * 1.33f;
                                Bar(towers, top + leg, top + leg * .71f + up * 2.51f, .115f, Iron);
                            }
                            towers.Rod(top + up * 2.31f, top + up * 4.69f, 1.43f, 1.43f, Oak, Oak, 12);
                            towers.Ring(top + up * 2.49f, up, 1.44f, .091f, Iron, 12, 4);
                            towers.Ring(top + up * 4.24f, up, 1.44f, .091f, Iron, 12, 4);
                            towers.Rod(top + up * 4.69f, top + up * 5.46f, 1.62f, .13f, Teal, Copper, 12);
                        }
                        else if (pattern == 0 && ring > 0)
                        {
                            for (int column = -1; column <= 1; column++)
                            {
                                var foot = top + face.x * column * 1.46f;
                                var end = foot + up * (2.81f + column * .61f);
                                Bar(towers, foot, end, .21f, Iron, 4);
                            }
                            Bar(towers, top + up * 2.72f, top + up * 3.64f + face.x * 1.93f, .19f, Rust, 4);
                        }
                        else if (pattern == 1 && ring > 0)
                        {
                            towers.Rod(top, top + up * .83f, 1.76f, 1.76f, Limestone, tint, 12);
                            towers.Rod(top + up * .82f, top + up * 2.43f, 1.86f, .81f, Teal, Copper, 12);
                            towers.Rod(top + up * 2.42f, top + up * 2.77f, .81f, .11f, Copper, Brass, 12);
                        }
                    }
                }
                Draw(b, "The old promenade", ivy);
                Draw(towers, "Terraced skyline", cast: false);
            }
            Birds();
        }

        void Birds()
        {
            var breast = new Batch();
            breast.Puff(zero, new Vector3(.073f, .076f, .197f), C(0x3a3841), 9, 5);
            breast.Puff(down * .034f + forward * .063f, new Vector3(.068f, .056f, .129f), Chalk, 8, 4);
            breast.Puff(forward * .151f, one * .075f, C(0x353445), 8, 4);
            breast.Rod(forward * .17f, forward * .261f, .037f, .006f, Brass, Brass, 5);
            for (int j = -1; j <= 1; j += 2)
                breast.Puff(back * .237f + right * (j * .042f), new Vector3(.039f, .017f, .127f), Coal,
                    7, 3, 0, 0, Turn(up, -j * 17));
            var wing = new Batch();
            wing.Puff(right * .146f + up * .024f, new Vector3(.183f, .023f, .099f), C(0x626176), 7, 3);
            wing.Puff(right * .335f + back * .052f, new Vector3(.151f, .017f, .061f), C(0x383448), 7, 3,
                0, 0, Turn(up, 24));
            var body = breast.Bake(paint, "Swallow");
            var feather = wing.Bake(paint, "Pinion");
            for (int i = 0; i < swifts.Length; i++)
            {
                swifts[i] = Paint.Place(root, "Swallow", body, paint.cloud, false);
                wings[2 * i] = Paint.Place(swifts[i], "Pinion", feather, paint.cloud, false);
                wings[2 * i + 1] = Paint.Place(swifts[i], "Pinion", feather, paint.cloud, false);
            }
        }

        void Fly(float time)
        {
            for (int i = 0; i < swifts.Length; i++)
            {
                float a = time * .67f - .347f * i;
                float h = 5.48f + .46f * i + 1.07f * Sin(a * 2);
                swifts[i].localPosition = new Vector3((3.7f + i * .28f) * Cos(a), h, -6.48f + 4.91f * Sin(a));
                swifts[i].localRotation = Turn(up, -a * Rad2Deg) * Turn(forward, -17);
                float beat = 6 + 41 * Sin(time * 16 - i * 1.88f) * Clamp01(.54f + Sin(a * 1.41f));
                wings[2 * i].localRotation = Turn(forward, beat);
                wings[2 * i + 1].localRotation = Turn(forward, -beat) * Turn(up, 180);
            }
        }
    }
}
