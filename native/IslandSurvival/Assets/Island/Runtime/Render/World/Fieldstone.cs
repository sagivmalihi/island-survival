using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.World.Surface;
using static UnityEngine.Mathf;

namespace Island.World
{
    // The playable obstruction is the middle rock. Fragments around its skirt
    // are small enough to step over. All rings taper inside the jump envelope.
    static class Fieldstone
    {
        static readonly float[] Rise = { -.43f, .02f, .31f, .60f, .78f };
        static readonly float[] Width = { 1f, 1f, .72f, .39f, .17f };

        public static void Outcrop(Batch mesh, Scatter rng, Point center, float radius)
        {
            var at = At(center);
            float angle = rng.Roll * Batch.Tau;
            var axis = new Vector3(Cos(angle), 0, Sin(angle));
            var side = new Vector3(-axis.z, 0, axis.x);
            float stretch = rng.Range(.82f, 1);
            float tilt = rng.Range(-.09f, .09f);
            float height = rng.Range(.75f, 1);
            float moss = rng.Range(.07f, .86f);
            float warmth = rng.Roll;
            int sides = 9 + rng.Index(4);
            int top = Rise.Length - 1;
            var face = new Vector3[Rise.Length, sides];

            for (int i = 0; i < sides; i++)
            {
                float turn = Batch.Tau * (i + rng.Range(-.25f, .25f)) / sides;
                var dir = axis * Cos(turn) + side * (stretch * Sin(turn));
                float width = rng.Range(.84f, 1.06f);
                float lean = rng.Range(-.09f, .09f);
                for (int j = 0; j <= top; j++)
                {
                    float f = (float)j / top;
                    float grade = Rise[j] * height + tilt * Cos(turn) * Width[j];
                    var point = dir * (width * Width[j] * rng.Range(.93f, 1.04f));
                    point += side * (lean * f * Width[j]) + axis * (.13f * f);
                    point.y = grade + rng.Range(-.048f, .048f);
                    face[j, i] = at + point * radius;
                }
            }

            int start = mesh.Count;
            for (int j = 0; j <= top; j++)
                for (int i = 0; i < sides; i++)
                {
                    int next = (i + 1) % sides;
                    var across = face[j, next] - face[j, (i + sides - 1) % sides];
                    var up = face[Min(j + 1, top), i] - face[Max(j - 1, 0), i];
                    var n = Vector3.Cross(up, across).normalized;
                    var tint = new Color(warmth, moss, rng.Range(.5f, 1), Max(0, j - 1) / (float)(top - 1));
                    mesh.Vertex(face[j, i], n, tint);
                    if (j > 0)
                    {
                        int k = start + (j - 1) * sides;
                        mesh.Quad(k + i, k + i + sides, k + sides + next, k + next);
                    }
                }
            // Give the crown its own high point. A fan from the edge can
            // fold over itself when adjacent angular faces lean inward.
            int crown = mesh.Vertex(at + radius * (axis * .13f + Vector3.up * (.81f * height)),
                Vector3.up, new Color(warmth, moss, .94f, 1));
            for (int i = 0; i < sides; i++)
                mesh.Tri(crown, start + top * sides + (i + 1) % sides, start + top * sides + i);

            for (int i = 0; i < 10; i++)
            {
                float size = rng.Range(.055f, .21f);
                var p = center + Project(rng.Circle(radius * rng.Range(.77f, 1.41f)));
                var spin = Quaternion.FromToRotation(Vector3.up, Normal(p)) * Quaternion.Euler(0, angle * Rad2Deg, 0);
                mesh.Puff(At(p, -.013f), new Vector3(size, .53f * size, .78f * size),
                    new Color(warmth, moss * .38f, rng.Range(.23f, .89f), .36f), 6, 3, .19f, -.12f, spin);
            }
        }
    }
}
