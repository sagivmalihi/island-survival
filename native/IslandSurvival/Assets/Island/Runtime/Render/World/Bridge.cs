using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;

namespace Island.World
{
    public static class Bridge
    {
        const float Z = Forest.BridgeZ;
        const float Half = Forest.BridgeHalfWidth;

        public static void Build(Transform parent, Paint paint)
        {
            var wood = new Batch();
            var rope = new Batch();
            var rand = new Scatter(114);
            const int count = 22;
            const float step = 2 * Forest.BridgeHalfLength / count;
            for (int i = 0; i < count; i++)
            {
                float z = Z - Forest.BridgeHalfLength + (i + .5f) * step;
                float h = Deck(z);
                var rot = Quaternion.Euler((z - Z) * 2.36f, rand.Range(-.16f, .16f), 0);
                Color oak = Color.Lerp(C(0xb86839), C(0xf3ab59), rand.Range(.23f, .93f));
                wood.Box(new Vector3(0, h - .093f, z), new Vector3(Half * 2 + rand.Range(.1f, .26f), .18f, step - .014f), oak, rot);
                wood.Box(new Vector3(0, h - .024f, z - step * .437f), new Vector3(Half * 2 + .12f, .042f, .029f), Dye(oak, 1.15f), rot);
                for (int j = 0; j < 5; j++)
                {
                    Vector3 p = new Vector3(0, h, z) + rot * new Vector3(rand.Range(-1.64f, 1.64f), .002f, rand.Range(-.126f, .127f));
                    wood.Puff(p, new Vector3(rand.Range(.073f, .55f), .003f, rand.Range(.005f, .013f)),
                        Dye(oak, rand.Range(.75f, 1.09f)), 7, 2, .13f, 0, rot);
                }
                for (int s = -1; s <= 1; s += 2)
                {
                    var p = new Vector3(s * 1.87f, h, z);
                    wood.Rod(p - Vector3.up * .015f, p + Vector3.up * .009f, .04f, .038f, C(0x773e29), C(0x915539), 8, true);
                }
            }

            var honey = C(0xffcb71);
            var bark = C(0x914428);
            var knots = C(0xe79946);
            for (int side = -1; side <= 1; side += 2)
            {
                float x = side * Half;
                wood.Box(new Vector3(x * .84f, -.12f, Z), new Vector3(.34f, .38f, 8.2f), bark);
                Vector3 last = default;
                for (int i = 0; i <= 4; i++)
                {
                    float z = Z + (i - 2) * 1.82f;
                    var p = new Vector3(x, Deck(z) + 1.08f, z);
                    var baseAt = new Vector3(x, -.71f, z);
                    wood.Rod(baseAt, p, .177f, .137f, C(0x512e29), C(0xbb6330), 12, true, .037f);
                    wood.Rod(p, p + Vector3.up * .052f, .145f, .129f, knots, C(0xffcb7e), 12, true);
                    wood.Ring(p + Vector3.up * .052f, Vector3.up, .078f, .007f, C(0xbc6f34), 12, 4);
                    for (int k = 0; k < 4; k++)
                        rope.Ring(p - Vector3.up * (.132f + k * .052f), Vector3.up, .146f, .032f,
                            k % 2 == 0 ? honey : knots, 12, 6);
                    if (i != 0)
                    {
                        Vector3 a = last - Vector3.up * .2f;
                        for (int j = 1; j <= 12; j++)
                        {
                            float t = j / 12f;
                            Vector3 b = Vector3.Lerp(last, p, t) - Vector3.up * (.2f + t * (1 - t) * .73f);
                            Color flax = j % 2 == 1 ? C(0xe8af5e) : C(0xf4bb6b);
                            rope.Rod(a, b, .054f, .054f, flax, flax, 8);
                            rope.Ring((a + b) * .5f, b - a, .052f, .009f, honey, 8, 4);
                            a = b;
                        }
                    }
                    last = p;
                }
            }

            wood.Draw(paint, parent, "Cedar boards", paint.wood);
            rope.Draw(paint, parent, "Hemp ropes", paint.wood);
        }
    }
}
