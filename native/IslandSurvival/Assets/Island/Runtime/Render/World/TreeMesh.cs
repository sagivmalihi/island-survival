using System.Collections.Generic;
using Island.Art;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    // One opaque mesh and one cutout mesh per tree. Bark UVs follow the growth of
    // the wood, so even a crooked branch needs just one albedo and one normal sample.
    sealed class TreeMesh
    {
        public enum Spray { Laurel, Fern, Blossom, Palm }
        readonly List<Vector3> points = new List<Vector3>();
        readonly List<Vector3> normals = new List<Vector3>();
        readonly List<Vector4> tangents = new List<Vector4>();
        readonly List<Color32> colors = new List<Color32>();
        readonly List<Vector3> uv = new List<Vector3>();
        readonly List<int> indices = new List<int>();
        readonly List<int> distant;

        public bool Empty => points.Count == 0;

        public TreeMesh(bool useLod = false)
        {
            if (useLod) distant = new List<int>();
        }

        // Reuse the same rings and branch tips in both silhouettes. The lower
        // detail level needs only a second range in the same index buffer.
        // Keep the first/last row and the UV seam even on uneven subdivisions.
        void Outline(int rows, int columns, int rings, int sides)
        {
            int stride = columns + 1;
            int start = points.Count - (rows + 1) * stride;
            for (int r = 0; r < rings; r++)
            {
                int lower = start + (r * rows / rings) * stride;
                int upper = start + ((r + 1) * rows / rings) * stride;
                for (int c = 0; c < sides; c++)
                {
                    int left = c * columns / sides, right = (c + 1) * columns / sides;
                    distant.Add(lower + left); distant.Add(lower + right); distant.Add(upper + left);
                    distant.Add(lower + right); distant.Add(upper + right); distant.Add(upper + left);
                }
            }
        }

        void Vertex(Vector3 at, Vector3 n, Vector3 tangent, Color color, Vector3 coordinate)
        {
            points.Add(at);
            normals.Add(n);
            tangents.Add(new Vector4(tangent.x, tangent.y, tangent.z, 1));
            colors.Add(color);
            uv.Add(coordinate);
        }

        void Join(int a, int stride)
        {
            indices.Add(a); indices.Add(a + 1); indices.Add(a + stride);
            indices.Add(a + 1); indices.Add(a + 1 + stride); indices.Add(a + stride);
        }

        // Attach climbers to the actual bark triangles, even on a leaning, fluted trunk.
        public readonly struct StemSurface
        {
            readonly TreeMesh wood;
            readonly int start, rows, sides;

            public StemSurface(TreeMesh mesh, int rings, int segments)
            {
                wood = mesh;
                start = mesh.points.Count;
                rows = rings;
                sides = segments;
            }

            public Vector3 At(float height, float turn, out Vector3 normal)
            {
                float x = Repeat(turn, 1) * sides, y = Clamp01(height) * rows;
                int column = Min(sides - 1, FloorToInt(x)), row = Min(rows - 1, FloorToInt(y));
                float u = x - column, v = y - row;
                int a = start + row * (sides + 1) + column, b = a + 1, c = a + sides + 1;
                if (u + v > 1)
                {
                    a = c + 1;
                    (b, c) = (c, b);
                    u = 1 - u;
                    v = 1 - v;
                }
                Vector3 Sample(List<Vector3> field) => field[a] * (1 - u - v) + field[b] * u + field[c] * v;
                normal = Sample(wood.normals).normalized;
                return Sample(wood.points);
            }
        }

        public static Vector3 Bezier(Vector3 a, Vector3 b, Vector3 c, Vector3 d, float t)
        {
            float u = 1 - t;
            return a * (u * u * u) + b * (3 * u * u * t) + c * (3 * u * t * t) + d * (t * t * t);
        }

        // Project the previous ring's x axis onto each new cross section. The bark
        // stays continuous at bends and the flutes can spiral up around the stem.
        public StemSurface Stem(Vector3 a, Vector3 b, Vector3 c, Vector3 d, float radius, float end,
            Color baseTint, Color topTint, int rings, int sides, float flute, bool palm = false)
        {
            var surface = new StemSurface(this, rings, sides);
            float repeats = Max(1, Round(radius * 3.07f));
            float offset = Repeat(a.z * .83f + a.x * .71f + a.y * .49f, 1);
            float phase = offset * Batch.Tau;
            float along = offset;
            Vector3 last = a, east = Vector3.zero;
            float taper = (radius - end) / Max(.01f, Vector3.Distance(a, d));
            for (int k = 0; k <= rings; k++)
            {
                float t = (float)k / rings, u = 1 - t;
                Vector3 p = Bezier(a, b, c, d, t);
                Vector3 axis = ((b - a) * (u * u) + (c - b) * (2 * u * t) + (d - c) * (t * t)).normalized;
                if (k == 0)
                    east = Abs(axis.y) > .8f ? Vector3.right : Vector3.up;
                east = (east - axis * Vector3.Dot(east, axis)).normalized;
                Vector3 north = Vector3.Cross(axis, east);
                along += Vector3.Distance(p, last) * .54f;
                last = p;
                Color dye = Color.Lerp(baseTint, topTint, Sqrt(t));
                float width = palm ? Lerp(radius, end, Sqrt(t)) * (1 - .10f * Sin(t * PI))
                    : Lerp(radius, end, .77f * t + .23f * Sqrt(t));
                for (int j = 0; j <= sides; j++)
                {
                    float fraction = (float)j / sides;
                    float angle = fraction * Batch.Tau;
                    Vector3 outwards = Cos(angle) * east + Sin(angle) * north;
                    Vector3 round = Vector3.Cross(axis, outwards);
                    float twist = 5 * angle + phase + t * 1.23f;
                    float ridges = Cos(twist) + .41f * Sin(3 * angle - t);
                    float slope = flute * (-5 * Sin(twist) + 1.23f * Cos(3 * angle - t));
                    Vector3 at = p + outwards * (width * (1 + flute * ridges));
                    var n = (outwards + axis * taper - round * slope).normalized;
                    var tangent = (round + slope * outwards).normalized;
                    Vertex(at, n, tangent, Dye(dye, 1 + ridges * flute * 1.25f),
                        new Vector3(fraction * repeats + offset, along, palm ? 1 : 0));
                    if (k > 0 && j > 0) Join(points.Count - sides - 3, sides + 1);
                }
            }
            // The finest twigs, shelf fungi and loose petals become subpixel.
            if (distant != null && radius >= .053f)
                Outline(rings, sides, (rings + 1) / 2, Min(sides, Max(4, (sides + 1) / 2)));
            return surface;
        }

        // Bracket fungi grow in overlapping fans. The last rows fold back under
        // the rim to expose a pale underside when seen from the follow camera.
        public void Shelf(Vector3 at, Vector3 outward, float size, Color amber)
        {
            var up = Vector3.up;
            var dir = Vector3.ProjectOnPlane(outward, up).normalized;
            var side = Vector3.Cross(dir, up);
            const int segments = 11;
            var cream = C(0xffe29d);
            for (int row = 0; row < 7; row++)
            {
                var (r, y, slope, tint) = row switch
                {
                    0 => (.08f, .28f, .07f, Dye(amber, .53f)),
                    1 => (.52f, .24f, .16f, amber),
                    2 => (.84f, .15f, .42f, Dye(amber, .86f)),
                    3 => (.98f, .10f, .72f, Color.Lerp(amber, cream, .73f)),
                    4 => (1.0f, .03f, 1.66f, cream),
                    5 => (.93f, -.04f, 2.71f, Dye(cream, .84f)),
                    _ => (.08f, -.19f, PI, Dye(cream, .54f))
                };
                for (int i = 0; i <= segments; i++)
                {
                    float a = (i / (float)segments - .5f) * 3.55f;
                    var radial = dir * Cos(a) + side * Sin(a);
                    float wave = Sin(a * 4 + at.y * 8);
                    var p = radial * (r * (.96f + .065f * wave)) + up * (y + wave * .036f);
                    var n = up * Cos(slope) + radial * Sin(slope);
                    Vertex(at + p * size, n, Vector3.Cross(radial, up), tint, new Vector3(a, r, -1));
                    if (row > 0 && i > 0) Join(points.Count - segments - 3, segments + 1);
                }
            }
        }

        static Vector3 Tile(Spray kind, float x, float y)
        {
            int id = (int)kind;
            return new Vector3(((id & 1) + x) * .5f, ((id >> 1) + y) * .5f, id);
        }

        // Fit the strips to the opaque outline of each BranchAtlas tile. Both
        // geometry and UVs lose the same empty margins, with space for mip filtering.
        static float Margin(Spray kind, int row) => kind switch
        {
            Spray.Laurel => row == 0 ? .075f : row == 1 ? .13f : .22f,
            Spray.Fern => row == 0 ? .055f : row == 1 ? .10f : .16f,
            _ => row == 0 ? .08f : row == 1 ? .01f : .126f
        };

        static readonly float[] PalmMargins = { .355f, .29f, .20f, .12f, .035f, .012f, .014f, .035f, .062f, .17f };

        // A three-dimensional shoot. Normals radiate from the whole leaf cluster
        // while the atlas bends the normal of each individual blade.
        public void Fan(Spray kind, Vector3 at, Vector3 shoot, Vector3 side, Vector3 normal,
            Color color, float arc, float flex = 1)
        {
            var across = side.normalized;
            int columns = kind == Spray.Blossom ? 3 : 2;
            float bow = side.magnitude * .16f;
            for (int row = 0; row < 3; row++)
            {
                float t = row * .5f;
                var center = at + shoot * t + Vector3.up * (row == 1 ? arc : 0);
                float span = row == 0 ? .55f : row == 2 ? .77f : 1;
                float margin = Margin(kind, row);
                var tint = Paint.Tip(Dye(color, .71f + t * .37f), t * flex);
                for (int i = 0; i < columns; i++)
                {
                    float x = i == 0 ? margin : i == columns - 1 ? 1 - margin : .5f;
                    var edge = across * (x - .5f);
                    var n = (normal + edge * .52f + Vector3.up * (.28f - t * .56f)).normalized;
                    var p = center + side * ((x - .5f) * span);
                    if (row == 1 && x == .5f) p += normal * bow;
                    Vertex(p, n, across, tint, Tile(kind, x, t));
                    if (row > 0 && i > 0) Join(points.Count - columns - 2, columns);
                }
            }
            // Retain the bent midpoint of every large leaf cluster.
            if (distant != null && shoot.sqrMagnitude > .12f)
                Outline(2, columns - 1, 2, 1);
        }

        public void Frond(Vector3 at, Vector3 shoot, float rise, float fall, float width, float twist, Color color)
        {
            var across = Vector3.Cross(Vector3.up, shoot).normalized;
            int sections = PalmMargins.Length - 1;
            for (int row = 0; row <= sections; row++)
            {
                float t = (float)row / sections;
                var center = at + t * shoot + Vector3.up * (t * (rise - t * fall));
                var axis = (shoot + Vector3.up * (rise - 2 * fall * t)).normalized;
                var up = Vector3.Cross(axis, across);
                float ridge = .15f + Sin(t * PI) * .85f;
                float span = 1 - 2 * PalmMargins[row];
                for (int i = -1; i <= 1; i++)
                {
                    float slope = twist * t - i * .68f;
                    var n = (up + Vector3.up * .35f - across * slope).normalized;
                    var edge = across + up * slope;
                    var p = center + i * edge * (span * width * (.11f + .39f * ridge));
                    var tint = Paint.Tip(Dye(color, .72f + .32f * t + i * .044f), t);
                    Vertex(p, n, edge.normalized, tint, Tile(Spray.Palm, (i * span + 1) * .5f, t));
                    if (row > 0 && i >= 0) Join(points.Count - 5, 3);
                }
            }
            if (distant != null) Outline(sections, 2, 5, 2);
        }

        // Small folded petals share the crown draw. Height (UV.z) is zero for
        // petals resting on the ground and positive for those drifting down.
        public void Petal(Vector3 at, Vector3 axis, Vector3 side, Color color, float height)
        {
            var up = Vector3.up;
            var along = side.normalized;
            var coord = new Vector3(-1, Repeat(at.x * .39f + at.z * .27f, 1), height);
            int start = points.Count;
            Vertex(at - axis, up, along, color, coord);
            Vertex(at - side, up, along, Dye(color, .68f), coord);
            Vertex(at + side, up, along, Dye(color, 1.13f), coord);
            Vertex(at + axis + .23f * axis.magnitude * up, up, along, color, coord);
            Join(start, 2);
        }

        public Transform Draw(Transform parent, Paint paint, string name, Material material)
        {
            var mesh = paint.Track(new Mesh { name = name });
            if (points.Count > 65534) mesh.indexFormat = UnityEngine.Rendering.IndexFormat.UInt32;
            mesh.SetVertices(points);
            mesh.SetNormals(normals);
            mesh.SetTangents(tangents);
            mesh.SetUVs(0, uv);
            mesh.SetColors(colors);
            int closeCount = indices.Count;
            bool lod = distant != null && distant.Count > 0 && distant.Count < closeCount;
            if (lod) indices.AddRange(distant);
            mesh.SetTriangles(indices, 0);
            if (lod)
            {
                mesh.lodCount = 2;
                mesh.SetLods(new[] {
                    new MeshLodRange { indexStart = 0, indexCount = (uint)closeCount },
                    new MeshLodRange { indexStart = (uint)closeCount, indexCount = (uint)distant.Count }
                }, 0);
                // Switch at about 320 pixels across the bounds. A half-size
                // reflection can take the cheaper route earlier on its own.
                mesh.lodSelectionCurve = new Mesh.LodSelectionCurve { lodSlope = 1, lodBias = 1 + Log(320, 2) };
            }
            var bounds = mesh.bounds;
            bounds.Expand(.4f); // Allow the outer leaves to move in the wind.
            mesh.bounds = bounds;
            mesh.UploadMeshData(true);
            return Paint.Place(parent, name, mesh, material);
        }
    }
}
