using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static UnityEngine.Mathf;

namespace Island.World
{
    static partial class ReefWater
    {
        public static void Build(Transform parent, Paint paint, List<Vector3> springs)
        {
            var rng = new Scatter(54685);
            var shafts = new Batch();
            void Rays(float x, float z, float width)
            {
                var at = new Vector3(x, 0, z);
                Beam(shafts, at, width, .72f);
                for (int i = 0; i < 3; i++)
                    Beam(shafts, at + rng.Circle(width * rng.Range(.89f, 1.51f)), width * rng.Range(.12f, .36f),
                        rng.Range(.33f, .73f));
            }
            Rays(-2.58f, -14.5f, 1.61f);
            Rays(4.1f, -10.21f, 1.48f);
            Rays(-.76f, -4.9f, 1.84f);
            Rays(4.27f, -21.07f, 1.15f);
            for (int j = 0; j < 76; j++)
            {
                var at = rng.Circle(j < 17 ? rng.Range(8, 31) : rng.Range(31, Forest.Radius));
                Rays(at.x, at.z, rng.Range(.95f, 2.59f));
            }
            shafts.Draw(paint, parent, "Filtered sunlight", paint.Material("ReefVeil"), false);

            var air = new Batch();
            foreach (var p in springs)
                for (int i = 0; i < 17; i++)
                {
                    float r = rng.Roll;
                    Mote(air, p + rng.Circle(.117f), .019f + .089f * r * r,
                        new Color(1, rng.Roll, rng.Roll, rng.Roll));
                }
            for (int i = 0; i < 11800; i++)
            {
                var p = rng.Circle((Forest.Radius + 3) * Sqrt(rng.Roll));
                p.y = ReefView.Ground(new Point(p.x, p.z));
                Mote(air, p, rng.Range(.008f, .028f), new Color(0, rng.Roll, rng.Roll, rng.Roll));
            }
            var body = air.Draw(paint, parent, "Oxygen and plankton", paint.Material("ReefAir"), false);
            body.GetComponent<MeshRenderer>().localBounds = new Bounds(new Vector3(0, 4, 0), new Vector3(152, 19, 152));
            Jellies(parent, paint);
        }

        // Nested tapered light shafts. Each has a soft edge in the shader.
        static void Beam(Batch b, Vector3 at, float radius, float brightness)
        {
            const int sides = 12;
            int start = b.Count;
            var color = new Color(1, 1, 1, brightness);
            for (int i = 0; i < sides; i++)
            {
                float a = Batch.Tau * i / sides;
                var dir = new Vector3(Cos(a), 0, Sin(a));
                var light = new Vector3(-.314f, 1, .401f);
                b.Vertex(at + dir * radius - light, dir, color);
                b.Vertex(at + light * 9 + dir * radius * .48f, dir, color);
                int first = start + i * 2, next = start + (i + 1) % sides * 2;
                b.Quad(first, first + 1, next + 1, next);
            }
        }

        // The vertex shader expands the four coincident corners towards the
        // current camera, then lifts each particle at its own velocity.
        static void Mote(Batch b, Vector3 at, float radius, Color timing)
        {
            int k = b.Vertex(at, new Vector3(-1, -1, radius), timing);
            b.Vertex(at, new Vector3(-1, 1, radius), timing);
            b.Vertex(at, new Vector3(1, 1, radius), timing);
            b.Vertex(at, new Vector3(1, -1, radius), timing);
            b.Quad(k, k + 1, k + 2, k + 3);
        }
    }
}
