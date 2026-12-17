using System;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using Object = UnityEngine.Object;

namespace Island.Art
{
    // Sweep a ring along each moving spine. The topology, materials and arrays
    // stay fixed, including while editing an existing line on the drawing pad.
    sealed class Anatomy : IDisposable
    {
        const int Sides = 12, Curve = Sketch.Samples * 2, Steps = Curve + 8;
        const int Stride = (Steps + 1) * Sides;
        readonly Vector3[] spine = new Vector3[Steps + 1];
        readonly float[] radius = new float[Steps + 1];
        readonly Color[] gradient = new Color[Steps + 1];
        readonly Point[] line = new Point[Curve + 1];
        readonly Vector2[] circle = new Vector2[Sides];
        readonly Vector3[] vertices, normals, glints, rays;
        readonly Color32[] colors;
        readonly Transform node, sparks;
        readonly Mesh mesh, glow;
        readonly int count;
        readonly bool crown;
        readonly TailLight light;
        readonly Color coat, accent;
        readonly float top, width, forward, offset;
        public float Height { get; private set; }

        public Anatomy(Paint paint, Transform joint, Design design, bool antennae, float crownY = 0)
        {
            crown = antennae;
            count = crown ? 2 : design.tailCount;
            light = design.tailLight;
            coat = C(design.coat != 0 ? design.coat : 0x9c54d9);
            accent = C(design.belly != 0 ? design.belly : design.trim != 0 ? design.trim : 0xffad35);
            // The same line comes out through the front of a hat, between long
            // rabbit ears, or just behind the hairline on a bare head.
            top = crownY - .097f;
            bool hat = design.hat != Hat.None;
            width = design.body == Outfit.Bunny ? .092f : hat ? .207f : .142f;
            forward = hat ? .179f : .052f;
            offset = design.variation * .14f;
            for (int j = 0; j < Sides; j++)
            {
                float a = Batch.Tau * j / Sides;
                circle[j] = new Vector2(Cos(a), Sin(a));
            }
            int n = Stride * count;
            vertices = new Vector3[n];
            normals = new Vector3[n];
            colors = new Color32[n];
            glints = new Vector3[count * 4];
            rays = new Vector3[count * 4];
            var faces = new int[Steps * Sides * 6 * count];
            var quads = new int[count * 6];
            for (int k = 0, index = 0; k < count; k++)
            {
                for (int i = 0; i < Steps; i++)
                    for (int j = 0; j < Sides; j++)
                    {
                        int u = Stride * k + i * Sides;
                        int a = u + j, b = u + (j + 1) % Sides;
                        faces[index++] = a;
                        faces[index++] = b;
                        faces[index++] = a + Sides;
                        faces[index++] = b;
                        faces[index++] = b + Sides;
                        faces[index++] = a + Sides;
                    }
                int q = k * 4;
                int m = k * 6;
                quads[m] = q; quads[m + 1] = q + 1; quads[m + 2] = q + 2;
                quads[m + 3] = q; quads[m + 4] = q + 2; quads[m + 5] = q + 3;
            }

            string label = crown ? "Drawn antennae" : "Plume tails";
            mesh = new Mesh { name = label };
            mesh.MarkDynamic();
            mesh.vertices = vertices;
            mesh.triangles = faces;
            mesh.bounds = new Bounds(Vector3.zero, Vector3.one * 4);
            glow = new Mesh { name = "Jump lights" };
            glow.MarkDynamic();
            glow.vertices = glints;
            glow.triangles = quads;
            glow.bounds = mesh.bounds;
            node = Paint.Place(joint, label, mesh, paint.silk);
            sparks = Paint.Place(joint, "Jump lights", glow, paint.firefly, false);
            if (crown) Trace(design.antennae);
            Pose(0, 0, 0, 0, 0);
        }

        public void Trace(string stroke)
        {
            Height = 0;
            // Corner cutting rounds off the joints of the sampled polyline
            // without throwing away the last turn of a spiral.
            for (int i = 1; i <= Sketch.Samples; i++)
            {
                var a = Sketch.Read(stroke, i - 1);
                var b = Sketch.Read(stroke, i);
                line[2 * i - 1] = a * .75f + b * .25f;
                line[2 * i] = i == Sketch.Samples ? b : a * .25f + b * .75f;
                Height = Max(Height, .798f + top + .267f + .612f * b.z);
            }
        }

        public void Pose(float clock, float stride, float air, float pitch, float land)
        {
            bool shine = false;
            for (int k = 0; k < count; k++)
            {
                float energy = crown || Sketch.Lights(light, count, k) ? air : 0;
                if (crown) Feelers(k, clock, stride, air, pitch, land);
                else Plumes(k, clock, stride, air, pitch, land, energy);
                Sweep(k);
                float size = crown ? .108f + .134f * energy :
                    .319f * SmoothStep(0, 1, energy);
                int first = k * 4;
                for (int j = 0; j < 4; j++)
                {
                    glints[first + j] = spine[crown ? Steps - 4 : Steps - 7];
                    rays[first + j] = new Vector3(j == 0 || j == 3 ? -1 : 1, j < 2 ? -1 : 1, size);
                }
                shine |= size > .001f;
            }
            mesh.vertices = vertices;
            mesh.normals = normals;
            mesh.colors32 = colors;
            if (sparks.gameObject.activeSelf != shine) sparks.gameObject.SetActive(shine);
            if (shine)
            {
                glow.vertices = glints;
                glow.normals = rays;
            }
        }

        void Feelers(int k, float clock, float stride, float air, float pitch, float land)
        {
            float side = k == 0 ? -1 : 1;
            for (int i = 0; i <= Curve; i++)
            {
                float t = i / (float)Curve;
                float sway = Sin(clock * (3 + stride * 7) + k * .39f - t * 2 + offset);
                var p = line[i];
                float x = width + .655f * p.x + t * (.021f * sway + land * .063f + air * .042f);
                float y = top + .612f * p.z + t * (.163f + .018f * sway + .068f * air - .104f * land);
                float z = forward + t * (.153f * Sin(t * PI) - .137f * stride - .172f * pitch + .056f * sway);
                spine[i] = new Vector3(x * side, y, z);
                bool cuff = i == 6 || i == 7 || i >= Curve - 1;
                radius[i] = Lerp(.029f, .014f, t) + (cuff ? .008f : 0);
                var tint = Color.Lerp(C(0x482467), C(0xc243a7), t);
                gradient[i] = cuff ? C(0xffb629) : tint;
            }
            var tip = spine[Curve];
            var dir = (tip - spine[Curve - 2]).normalized;
            if (dir.sqrMagnitude < .5f) dir = Vector3.up;
            // Give the glowing teardrop its own rings so a tightly wound tip
            // still points in the final direction of the child's stroke.
            for (int i = Curve + 1; i <= Steps; i++)
            {
                float angle = (i - Curve) * PI / 8;
                float r = .061f + .012f * air;
                spine[i] = tip + dir * (1 - Cos(angle)) * (r * 1.12f);
                radius[i] = .001f + Sin(angle) * r;
                gradient[i] = Color.Lerp(C(0xff9229), C(0xfffcd8), .29f + .47f * Sin(angle) + air);
            }
        }

        void Plumes(int k, float clock, float stride, float air, float pitch, float land, float energy)
        {
            float center = k - .5f * (count - 1);
            float f = center / Max(1, .5f * (count - 1));
            float fan = .396f * center + f * (.215f + .116f * air);
            float swing = clock * (3.5f + stride * 3.4f) + offset + k * .58f;
            float curl = .72f + .08f * Cos(center * 1.6f);
            for (int i = 0; i <= Steps; i++)
            {
                float t = i / (float)Steps;
                float s = Sin(t * PI);
                float a = fan + (.194f + .11f * stride) * Sin(swing - 2.8f * t);
                float w = t * (curl + .042f * stride);
                float h = t * (.055f + .539f * t - .173f * Abs(f) + .082f * Sin(swing - t * 3.81f));
                h += t * (.246f * air - .184f * pitch - .172f * land - .12f * stride) - .146f * s;
                spine[i] = new Vector3(w * Sin(a), -.018f + h, -.173f - w * Cos(a));
                radius[i] = (.041f + .101f * Pow(Max(0, s), .76f)) * (1 - .14f * Abs(f))
                    * Min(1, (1 - t) * 6) + .001f;
                var tint = Color.Lerp(coat, accent, .116f * Cos(k * 2) + .31f * t);
                if (t > .65f) tint = Color.Lerp(tint, C(0xffecc5), InverseLerp(.65f, .86f, t));
                if (t >= .57f && t <= .614f) tint = accent;
                float lit = SmoothStep(0, 1, InverseLerp(.41f, .88f, t));
                gradient[i] = Color.Lerp(tint, i < 18 ? C(0xff9130) : C(0xfff783), energy * lit);
            }
        }

        void Sweep(int k)
        {
            var axis = crown ? Vector3.forward : Vector3.right;
            for (int i = 0; i <= Steps; i++)
            {
                var tangent = (spine[Min(i + 1, Steps)] - spine[Max(0, i - 1)]).normalized;
                if (tangent.sqrMagnitude < .5f) tangent = Vector3.up;
                // Transport the previous ring instead of flipping the normal
                // at the cusp of a hand-drawn loop.
                var y = Vector3.Cross(tangent, axis);
                if (y.sqrMagnitude < .001f) y = Vector3.Cross(tangent, Abs(tangent.y) > .8f ? Vector3.right : Vector3.up);
                y.Normalize();
                axis = Vector3.Cross(y, tangent);
                for (int j = 0; j < Sides; j++)
                {
                    var normal = axis * circle[j].x + y * circle[j].y;
                    int p = k * Stride + i * Sides + j;
                    vertices[p] = spine[i] + normal * radius[i];
                    normals[p] = normal;
                    colors[p] = gradient[i] * (j == 2 || j == 3 ? 1.08f : 1);
                }
            }
        }

        public void Dispose()
        {
            node.gameObject.SetActive(false);
            sparks.gameObject.SetActive(false);
            Object.Destroy(node.gameObject);
            Object.Destroy(sparks.gameObject);
            Object.Destroy(mesh);
            Object.Destroy(glow);
        }
    }
}
