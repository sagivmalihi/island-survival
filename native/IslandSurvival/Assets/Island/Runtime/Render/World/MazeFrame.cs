using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    public sealed partial class MazeView
    {
        // The land beyond the skirt never changes, so it is built once. Its inner edge sits
        // just under the skirts of the edge tiles, which hides the change of grid.
        void Frame()
        {
            var b = new Batch();
            float outer = Maze.Half + MazeLand.Rim;
            if (realm == Realm.City)
            {
                float top = MazeLand.Top(realm), a = Maze.Half;
                Roof(b, -outer, a, outer, outer, top);
                Roof(b, -outer, -outer, outer, -a, top);
                Roof(b, -outer, -a, -a, a, top);
                Roof(b, a, -a, outer, a, top);
            }
            else
            {
                const float step = .5f;
                float inner = Maze.Half + MazeLand.Skirt - step;
                int n = RoundToInt(outer * 2 / step), w = n + 1;
                var index = new int[w * w];
                float High(float x, float z) => MazeLand.Ground(new Point(x, z)) + MazeLand.Lift(realm, 3, x, z);
                for (int j = 0; j <= n; j++)
                    for (int i = 0; i <= n; i++)
                    {
                        float x = i * step - outer, z = j * step - outer;
                        float far = Max(Abs(x), Abs(z));
                        index[i + j * w] = -1;
                        if (far < inner - .01f) continue;
                        float h = High(x, z);
                        var normal = new Vector3(High(x - .25f, z) - High(x + .25f, z), .5f,
                            High(x, z - .25f) - High(x, z + .25f)).normalized;
                        float sink = far < inner + .01f ? .12f : 0;
                        int k = index[i + j * w] = b.Vertex(new Vector3(x, h - sink, z), normal,
                            Rock(MazeLand.Lift(realm, 3, x, z), x, z));
                        if (i == 0 || j == 0) continue;
                        int left = index[i - 1 + j * w], below = index[i + (j - 1) * w], corner = index[i - 1 + (j - 1) * w];
                        if (left >= 0 && below >= 0 && corner >= 0) b.Quad(corner, left, k, below);
                    }
            }
            Place(land, "Rim", b.Bake(paint, "Maze rim"), bank);
        }

        static readonly Color Stone = C(0xe0cca2), Chalk = C(0xf9dfb4), Slate = C(0x625e56);
        static readonly int[] Washes = { 0xdfac78, 0xe4b77e, 0xbe7553, 0x9ab6a3, 0xe1bf94, 0xc98568, 0xd0a76f, 0x80a99f };

        // Limewash drifts from one colour to the next along a lane, so no wall changes colour
        // at the border of a tile.
        static Color Wash(float x, float z)
        {
            // Unity's noise can step a hair outside 0 to 1.
            float t = Repeat(PerlinNoise(x * .085f + 211, z * .085f + 233) * 2.2f * (Washes.Length - 1), Washes.Length - 1);
            int i = Min(Washes.Length - 2, FloorToInt(t));
            var color = Color.Lerp(C(Washes[i]), C(Washes[i + 1]), MazeLand.Ease(.3f, .7f, t - i));
            color.a = .89f;
            return color;
        }

        static void Roof(Batch b, float x0, float z0, float x1, float z1, float y)
        {
            var normal = Vector3.up;
            Color Tint(float x, float z) => Dye(Stone, .8f + .28f * PerlinNoise(x * .3f + 60, z * .3f + 80));
            b.Quad(b.Vertex(new Vector3(x0, y, z0), normal, Tint(x0, z0)), b.Vertex(new Vector3(x0, y, z1), normal, Tint(x0, z1)),
                b.Vertex(new Vector3(x1, y, z1), normal, Tint(x1, z1)), b.Vertex(new Vector3(x1, y, z0), normal, Tint(x1, z0)));
        }

        // The old quarter has straight walls exactly where the rules stop you.
        Batch Blocks(MazeBoard board, int column, int row)
        {
            var b = new Batch();
            const int last = Maze.Side * 3 - 1;
            float top = MazeLand.Top(Realm.City);
            for (int bj = row * 3; bj < row * 3 + 3; bj++)
                for (int bi = column * 3; bi < column * 3 + 3; bi++)
                {
                    bool solid = Maze.Solid(board, bi, bj);
                    float x0 = Maze.Low(bi), x1 = Maze.High(bi), z0 = Maze.Low(bj), z1 = Maze.High(bj);
                    if (solid) Roof(b, x0, z0, x1, z1, top);
                    for (int side = 0; side < 4; side++)
                    {
                        var step = Maze.Step(side);
                        int ni = bi + (int)step.x, nj = bj + (int)step.z;
                        bool inside = ni >= 0 && nj >= 0 && ni <= last && nj <= last;
                        bool other = !inside || Maze.Solid(board, ni, nj);
                        // A wall stands between a block and open ground. An open stub that
                        // meets the edge of the board is closed by the rim.
                        if (solid == other || (!solid && inside)) continue;
                        var outward = new Vector3(step.x, 0, step.z) * (solid ? 1 : -1);
                        var middle = new Vector3(step.x > 0 ? x1 : step.x < 0 ? x0 : (x0 + x1) * .5f, 0,
                            step.z > 0 ? z1 : step.z < 0 ? z0 : (z0 + z1) * .5f);
                        Facade(b, middle, outward, step.x != 0 ? z1 - z0 : x1 - x0, top);
                    }
                }
            return b;
        }

        static void Facade(Batch b, Vector3 middle, Vector3 outward, float width, float top)
        {
            var along = Vector3.Cross(Vector3.up, outward);
            var half = along * (width * .5f);
            Vector3 p = middle - half, q = middle + half;
            float low = MazeLand.Ground(new Point(middle.x, middle.z)) - .12f;
            Color wp = Wash(p.x, p.z), wq = Wash(q.x, q.z);
            b.Quad(b.Vertex(p + Vector3.up * low, outward, Dye(wp, .9f)), b.Vertex(q + Vector3.up * low, outward, Dye(wq, .9f)),
                b.Vertex(q + Vector3.up * top, outward, wq), b.Vertex(p + Vector3.up * top, outward, wp));
            // Stone at the foot, a cornice and a parapet. Each runs a little past its own
            // wall so the pieces of neighbouring walls close up at the corners.
            void Course(float y, float height, float thick, float offset, Color color)
            {
                var size = Mathf.Abs(outward.x) > .5f ? new Vector3(thick, height, width + 2 * thick)
                    : new Vector3(width + 2 * thick, height, thick);
                b.Box(middle + Vector3.up * y + outward * offset, size, color);
            }
            Course(.2f, .44f, .09f, .035f, Slate);
            Course(top - .09f, .16f, .13f, .055f, Stone);
            Course(top + .16f, .34f, .2f, -.1f, Chalk);
        }
    }
}
