using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.Art
{
    // A small mesh builder. Colours are sRGB, alpha is the per-vertex breeze weight.
    public sealed class Batch
    {
        public const float Tau = Mathf.PI * 2;
        readonly List<Vector3> vertices = new List<Vector3>();
        readonly List<Vector3> normals = new List<Vector3>();
        readonly List<Color32> colors = new List<Color32>();
        readonly List<int> indices = new List<int>();
        public int Count => vertices.Count;
        public bool HasFaces => indices.Count != 0;

        public int Vertex(Vector3 v, Vector3 n, Color color)
        {
            int i = Count;
            vertices.Add(v);
            normals.Add(n);
            colors.Add(color);
            return i;
        }

        public void Tri(int a, int b, int c) { indices.Add(a); indices.Add(b); indices.Add(c); }
        public void Quad(int a, int b, int c, int d) { Tri(a, b, c); Tri(a, c, d); }

        public void Face(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color color)
        {
            var n = Vector3.Cross(b - a, c - a).normalized;
            Quad(Vertex(a, n, color), Vertex(b, n, color), Vertex(c, n, color), Vertex(d, n, color));
        }

        public void Box(Vector3 at, Vector3 size, Color color, Quaternion turn = default)
        {
            if (turn == default)
                turn = Quaternion.identity;
            var x = turn * Vector3.right * (size.x / 2);
            var y = turn * Vector3.up * (size.y / 2);
            var z = turn * Vector3.forward * (size.z / 2);
            Face(at - y - x - z, at - y - x + z, at - y + x + z, at - y + x - z, Dye(color, 0.85f));
            Face(at + y - x - z, at + y - x + z, at + y + x + z, at + y + x - z, color);
            Face(at - y + x - z, at + y + x - z, at + y + x + z, at - y + x + z, color);
            Face(at - y - x + z, at + y - x + z, at + y - x - z, at - y - x - z, color);
            Face(at - y - x - z, at + y - x - z, at + y + x - z, at - y + x - z, color);
            Face(at - y + x + z, at + y + x + z, at + y - x + z, at - y - x + z, color);
        }

        // Ellipsoids with a soft colour gradient, optional taper and irregularity for organic shapes.
        public void Puff(Vector3 center, Vector3 radius, Color tint, int sides = 10, int rings = 6,
            float rough = 0, float taper = 0, Quaternion turn = default)
        {
            if (turn == default)
                turn = Quaternion.identity;
            int start = Count;
            for (int j = 0; j <= rings; j++)
            {
                float a = Mathf.PI * (j / (float)rings - 0.5f);
                float h = Mathf.Sin(a), r = Mathf.Cos(a);
                Color col = Dye(tint, 0.93f + 0.12f * h);
                for (int i = 0; i < sides; i++)
                {
                    float angle = (i + (j & 1) * 0.42f) * Tau / sides;
                    Vector3 n = new Vector3(Mathf.Cos(angle) * r, h, Mathf.Sin(angle) * r);
                    float lobe = 1 + rough * Mathf.Sin(angle * 3 + j * 1.8f) * r;
                    Vector3 scale = new Vector3(1 + taper * h, 1, 1 + taper * h);
                    var p = Vector3.Scale(Vector3.Scale(n, scale), radius) * lobe;
                    var normal = new Vector3(n.x / radius.x, n.y / radius.y, n.z / radius.z).normalized;
                    Vertex(center + turn * p, turn * normal, col);
                    if (j == 0)
                        continue;
                    int a0 = start + (j - 1) * sides + i;
                    int b0 = start + (j - 1) * sides + (i + 1) % sides;
                    if (j > 1)
                        Tri(a0, a0 + sides, b0);
                    if (j < rings)
                        Tri(b0, a0 + sides, b0 + sides);
                }
            }
        }

        public void Rod(Vector3 a, Vector3 b, float ra, float rb, Color ca, Color cb,
            int sides = 8, bool cap = false, float flute = 0)
        {
            var v = b - a;
            if (v.sqrMagnitude < 1e-8f)
                return;
            Vector3 axis = v.normalized;
            var u = Vector3.Cross(axis, Mathf.Abs(axis.y) > 0.94f ? Vector3.forward : Vector3.up).normalized;
            var w = Vector3.Cross(axis, u);
            float taper = (ra - rb) / v.magnitude;
            int start = Count;
            for (int i = 0; i < sides; i++)
            {
                float t = Tau * i / sides;
                Vector3 outwards = Mathf.Cos(t) * u + Mathf.Sin(t) * w;
                Vector3 n = (outwards + taper * axis).normalized;
                float scale = 1 + flute * Mathf.Cos(t * 5);
                Vertex(a + ra * scale * outwards, n, Dye(ca, scale));
                Vertex(b + rb * scale * outwards, n, Dye(cb, scale));
                int j = start + i * 2, k = start + ((i + 1) % sides) * 2;
                Quad(j, k, k + 1, j + 1);
            }
            if (!cap)
                return;
            int bottom = Count;
            for (int i = 0; i < sides; i++)
            {
                Vertex(vertices[start + i * 2], -axis, ca);
                Vertex(vertices[start + i * 2 + 1], axis, cb);
                if (i < 2)
                    continue;
                Tri(bottom, bottom + i * 2, bottom + i * 2 - 2);
                Tri(bottom + 1, bottom + i * 2 - 1, bottom + i * 2 + 1);
            }
        }

        public void Ring(Vector3 center, Vector3 axis, float radius, float thick, Color color,
            int segments = 24, int sides = 6)
        {
            axis.Normalize();
            var x = Vector3.Cross(axis, Mathf.Abs(axis.y) > 0.9f ? Vector3.forward : Vector3.up).normalized;
            var y = Vector3.Cross(axis, x);
            int start = Count;
            for (int i = 0; i < segments; i++)
            {
                float a = i * Tau / segments;
                var outwards = x * Mathf.Cos(a) + y * Mathf.Sin(a);
                for (int j = 0; j < sides; j++)
                {
                    float b = j * Tau / sides;
                    Vector3 n = outwards * Mathf.Cos(b) + axis * Mathf.Sin(b);
                    Vertex(center + radius * outwards + n * thick, n, color);
                    int p = start + i * sides, q = start + (i + 1) % segments * sides;
                    int next = (j + 1) % sides;
                    Quad(p + j, q + j, q + next, p + next);
                }
            }
        }

        public void Star(Vector3 center, float radius, Color tint, int tips = 4, float inner = 0.43f)
        {
            for (int i = 0; i < 2 * tips; i++)
            {
                Vector3 TipAt(int n) => new Vector3(Mathf.Sin(n * Mathf.PI / tips), Mathf.Cos(n * Mathf.PI / tips), 0)
                    * radius * (n % 2 == 0 ? 1 : inner) + center;
                var a = TipAt(i);
                var b = TipAt(i + 1);
                for (int sign = -1; sign <= 1; sign += 2)
                {
                    var peak = center + sign * radius * 0.31f * Vector3.forward;
                    var n = Vector3.Cross(b - peak, a - peak).normalized * sign;
                    Tri(Vertex(peak, n, tint), Vertex(a, n, tint), Vertex(b, n, tint));
                }
            }
        }

        // Several small builders can share one draw.
        public void Add(Batch other)
        {
            int start = Count;
            vertices.AddRange(other.vertices);
            normals.AddRange(other.normals);
            colors.AddRange(other.colors);
            foreach (int index in other.indices) indices.Add(start + index);
        }

        public Mesh Bake(Paint palette, string name) => palette.Track(Bake(name));

        // Short-lived preview meshes have a different owner from the landscape.
        // `keep` leaves a copy in memory so a test can read the mesh back.
        internal Mesh Bake(string name, bool keep = false)
        {
            var mesh = new Mesh { name = name };
            if (Count > 65534)
                mesh.indexFormat = IndexFormat.UInt32;
            mesh.SetVertices(vertices);
            mesh.SetNormals(normals);
            mesh.SetColors(colors);
            mesh.SetTriangles(indices, 0);
            mesh.RecalculateBounds();
            mesh.UploadMeshData(!keep);
            return mesh;
        }

        public Transform Draw(Paint palette, Transform parent, string name, Material material, bool cast = true)
            => Place(parent, name, Bake(palette, name), material, cast);
    }
}
