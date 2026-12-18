using Island.Art;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    static partial class ReefWater
    {
        static void Jellies(Transform parent, Paint paint)
        {
            var bloom = new Batch();
            var rng = new Scatter(9751);
            void Drift(Vector3 center, float radius, Color hue)
            {
                for (int i = 0; i < 4; i++)
                {
                    var shift = rng.Circle(i * .71f);
                    shift.y = i == 0 ? 0 : rng.Range(-.65f, 1.21f);
                    Jelly(bloom, center + shift, radius * (1 - .18f * i), Tip(hue, rng.Roll));
                }
            }

            Drift(new Vector3(-3.06f, 2.77f, -6.03f), .68f, C(0xff83bf));
            Drift(new Vector3(-13.3f, 3.46f, 13.2f), .91f, C(0xb389ff));
            Drift(new Vector3(-20.94f, 3.03f, -6.9f), .81f, C(0x76f5fd));
            Drift(new Vector3(6.14f, 3.39f, 12.1f), .73f, C(0xff91c8));
            Drift(new Vector3(19.95f, 2.94f, -6), .94f, C(0xa78bff));
            Drift(new Vector3(-8.1f, 2.91f, -22.3f), .66f, C(0x83f7ec));
            for (int i = 0; i < 16; i++)
            {
                float a = (.13f + i) * Batch.Tau / 16;
                var center = new Vector3(Cos(a), 0, Sin(a)) * (i % 2 == 0 ? 41.8f : 54.8f);
                Drift(center + Vector3.up * rng.Range(2.68f, 4.28f), rng.Range(.64f, 1.01f),
                    C(i % 3 == 0 ? 0x70ffe9 : i % 3 == 1 ? 0xff89cf : 0xb39cff));
            }
            bloom.Draw(paint, parent, "Moon jelly drift", paint.Material("ReefJelly"), false);
        }

        // All the jellies share one mesh. The shape channel carries the
        // direction of contraction, with negative height for trailing arms.
        static void Jelly(Batch b, Vector3 center, float size, Color tint)
        {
            const int sides = 24, rows = 6;
            var up = Vector3.up;
            var pearl = Color.Lerp(tint, Tip(C(0xfffaff), tint.a), .68f);
            int crown = b.Vertex(center + .69f * size * up, up, pearl);
            for (int row = 1; row <= rows; row++)
            {
                float theta = row / (float)rows * 1.89f;
                for (int i = 0; i < sides; i++)
                {
                    float angle = i * Batch.Tau / sides;
                    float flute = Cos(angle * 8);
                    var radial = new Vector3(Cos(angle), 0, Sin(angle));
                    float width = Sin(theta) * (.789f + .024f * flute);
                    float y = .12f + .57f * Cos(theta) + .049f * flute * Pow(width, 3);
                    var dye = row == rows ? pearl : Dye(tint, .98f + .138f * flute);
                    b.Vertex(center + size * (width * radial + up * y), radial * width + up * (y + .17f), dye);
                    int first = crown + 1 + (row - 1) * sides;
                    int left = first + i, right = first + (i + 1) % sides;
                    if (row == 1)
                        b.Tri(crown, right, left);
                    else
                        b.Quad(left - sides, right - sides, right, left);
                }
            }

            for (int arm = 0; arm < 12; arm++)
            {
                float angle = arm * Batch.Tau / 12;
                var radial = new Vector3(Cos(angle), 0, Sin(angle));
                var across = Vector3.Cross(up, radial);
                bool central = arm % 3 == 1;
                float length = central ? 1.33f : 2.19f + .63f * Sin(angle * 3);
                int first = b.Count;
                for (int j = 0; j <= 8; j++)
                {
                    float t = j / 8f;
                    float curl = Sin(angle + t * 6.42f);
                    var stem = radial * (central ? .26f : .61f) - up * (length * t - .103f);
                    stem += across * (.171f * t * curl) + radial * (.12f * t);
                    var shape = radial * .55f - up * (.01f + t * length);
                    float width = (central ? .112f + .043f * curl : .021f) * (1 - .8f * t);
                    var dye = central ? pearl : tint;
                    b.Vertex(center + (stem - width * across) * size, shape, dye);
                    b.Vertex(center + (stem + width * across) * size, shape, dye);
                    if (j == 0)
                        continue;
                    int k = first + 2 * j;
                    b.Quad(k - 2, k, k + 1, k - 1);
                }
            }
        }
    }
}
