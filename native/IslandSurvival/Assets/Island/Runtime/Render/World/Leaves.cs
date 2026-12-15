using Island.Art;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.World
{
    public static class Leaves
    {
        // Two strips form a folded and gently curved leaf with a brighter ridge.
        public static void Blade(Batch b, Vector3 from, Vector3 length, Vector3 width, Color tint, float arc,
            float flex = 1, bool cut = false)
        {
            Vector3 middle = from + length * .46f + Vector3.up * arc;
            Vector3 normal = Vector3.Cross(length, width).normalized;
            if (normal.y < 0)
                normal = -normal;
            normal = (normal + Vector3.up * .65f).normalized;
            int a = b.Vertex(from, normal, Tip(Dye(tint, .64f), flex * .13f));
            int c = b.Vertex(middle - width, normal, Tip(Dye(tint, .86f), flex * .5f));
            int d = b.Vertex(middle + width, normal, Tip(Dye(tint, .98f), flex * .5f));
            int tip = b.Vertex(from + length, normal, Tip(Dye(tint, 1.17f), flex));
            if (cut)
            { b.Tri(a, c, tip); b.Tri(a, tip, d); return; }
            int spine = b.Vertex(middle + normal * width.magnitude * .4f, normal, Tip(Dye(tint, 1.11f), flex * .51f));
            b.Tri(a, c, spine);
            b.Tri(a, spine, d);
            b.Tri(spine, c, tip);
            b.Tri(spine, tip, d);
        }

        public static void Spray(Batch b, Scatter random, Vector3 at, float length, Color color, int count, float lift = .6f)
        {
            for (int i = 0; i < count; i++)
            {
                Vector3 dir = random.Circle(1);
                float size = length * random.Range(.6f, 1.2f);
                float up = random.Range(.1f, 1) * lift;
                Vector3 end = (dir + up * Vector3.up) * size;
                Blade(b, at, end, Vector3.Cross(dir, Vector3.up) * (size * random.Range(.14f, .265f)),
                    Dye(color, random.Range(.88f, 1.16f)), size * .22f);
            }
        }

        public static void Daisy(Batch flowers, Vector3 at, float size, Color petal, Vector3 normal)
        {
            var q = Quaternion.FromToRotation(Vector3.up, normal);
            Vector3 middle = at + q * Vector3.up * (size * 2.8f);
            flowers.Rod(at, middle, size * .073f, size * .049f, C(0x487331), C(0x86b935), 4);
            flowers.Puff(middle + normal * (.067f * size), new Vector3(.426f, .282f, .426f) * size, C(0xffae18), 8, 4, 0, 0, q);
            for (int i = 0; i < 8; i++)
            {
                var spin = q * Quaternion.Euler(0, i * 45, -11 + 6 * (i % 2));
                var axis = spin * Vector3.right;
                flowers.Puff(middle + axis * .65f * size, new Vector3(.505f, .114f, .228f) * size, petal, 6, 3, 0, 0, spin);
            }
        }

        public static void Mushroom(Batch b, Vector3 at, float size, Color cap)
        {
            b.Rod(at, at + Vector3.up * size * .75f, .17f * size, .125f * size, C(0xe2ba8d), C(0xffefd3), 7, true);
            Vector3 center = at + Vector3.up * size * .68f;
            b.Puff(center, new Vector3(.47f, .361f, .47f) * size, cap, 11, 6, .039f, -.28f);
            for (int j = 0; j < 5; j++)
            {
                var v = Quaternion.Euler(0, 72 * j, 0) * new Vector3(.273f, .281f, 0);
                b.Puff(center + v * size, Vector3.one * (size * .08f), C(0xfff5db), 6, 3);
            }
        }
    }
}
