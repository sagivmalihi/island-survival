using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static Island.World.Surface;
using static UnityEngine.Mathf;

namespace Island.World
{
    public static class Bridge
    {
        public const float PostStep = 1.82f;
        const float Z = Forest.BridgeZ;
        const float Half = Forest.BridgeHalfWidth;
        static readonly Vector3 Up = Vector3.up;

        public static void Build(Transform parent, Paint paint)
        {
            var wood = new Batch();
            var fittings = new Batch();
            var rand = new Scatter(114);
            const int count = 22;
            const float step = 2 * Forest.BridgeHalfLength / count;
            for (int i = 0; i < count; i++)
            {
                float z = Z - Forest.BridgeHalfLength + (i + .5f) * step;
                var center = new Vector3(0, Deck(z) - .001f, z);
                var rot = Quaternion.Euler((z - Z) * 2.36f, rand.Range(-.15f, .15f), 0);
                Color oak = Color.Lerp(C(0xb96137), C(0xffbd69), rand.Range(.19f, .96f));
                Board(wood, center, Half + rand.Range(.053f, .152f), (step - .016f)*.5f, oak, rot);
                for (int s = -1; s <= 1; s += 2)
                {
                    var p = center + rot * new Vector3(s * 1.83f, .001f, rand.Range(-.038f, .038f));
                    fittings.Rod(p-Up*.017f, p+Up*.005f, .054f, .046f, C(0x4e2719), C(0x5d351e), 9, true);
                    fittings.Rod(p, p+Up*.014f, .035f, .029f, C(0x683921), C(0xc38f55), 8, true);
                }
            }

            for (int side = -1; side <= 1; side += 2)
            {
                float x = side * Half;
                // The bearers follow the arc of the deck, leaving daylight under
                // the middle of the span. Planks meet them at their nail holes.
                for (int i = 0; i < 8; i++)
                {
                    float z = Z - Forest.BridgeHalfLength + i + .5f;
                    wood.Box(new Vector3(x*.85f, Deck(z)-.217f, z), new Vector3(.24f, .172f, 1.018f),
                        C(0x864629), Quaternion.Euler((z-Z)*2.36f, 0, 0));
                }
                Vector3 last = default;
                for (int i = -2; i <= 2; i++)
                {
                    float z = Z + i * PostStep;
                    bool end = Abs(i) == 2;
                    var p = new Vector3(x, Deck(z) + (end ? 1.14f : 1.06f), z);
                    var foot = new Vector3(x, -.71f, z);
                    wood.Rod(foot, p, .174f, .133f, C(0x77331f), C(0xd58845), 14, true, .034f);
                    wood.Rod(p, p + Up*.036f, .133f, .118f, C(0xd48a41), C(0xffca83), 14, true);
                    for (int j = 1; j <= 3; j++)
                        fittings.Ring(p + Up*.036f, Up, j*.032f, .0035f, C(0xa86429), 16, 4);
                    for (int k = 0; k < 4; k++)
                    {
                        var axis = new Vector3(.054f * side, 1, .031f*Sin(k));
                        fittings.Ring(p - Up*(.132f+k*.05f), axis, .145f, .029f,
                            k % 2 == 0 ? C(0xe0a456) : C(0xcc8849), 16, 7);
                    }
                    if (end)
                    {
                        var cord = p - .35f*Up;
                        fittings.Rod(cord - Up*.082f, cord, .151f, .151f, C(0x056663), C(0x25c7b2), 16, true);
                        fittings.Ring(cord, Up, .151f, .01f, C(0xffc651), 16, 5);
                        fittings.Ring(cord - Up*.082f, Up, .151f, .01f, C(0xfcb653), 16, 5);
                    }
                    if (i != -2) Twist(fittings, last - Up*.218f, p - Up*.219f);
                    last = p;
                }
            }
            wood.Draw(paint, parent, "Cedar boards", paint.wood);
            fittings.Draw(paint, parent, "Hemp and bronze", paint.cord);
        }

        static void Board(Batch b, Vector3 center, float span, float width, Color oak, Quaternion rot)
        {
            const float edge = .021f;
            Vector3 P(float s, float t, float inset, float y) =>
                center + rot * new Vector3(s*(span-inset), y, t*(width-inset));
            Vector3 Point(int k, float offset, float y) => P(k%4 < 2 ? -1 : 1, k%4 is 1 or 2 ? 1 : -1, offset, y);
            b.Face(Point(0,edge,0), Point(1,edge,0), Point(2,edge,0), Point(3,edge,0), oak);
            b.Face(Point(3,0,-.151f), Point(2,0,-.151f), Point(1,0,-.151f), Point(0,0,-.151f), Dye(oak,.67f));
            for (int i = 0; i < 4; i++)
            {
                int j = i+1;
                b.Face(Point(i,edge,0), Point(i,0,-edge), Point(j,0,-edge), Point(j,edge,0), Dye(oak,1.09f));
                b.Face(Point(i,0,-edge), Point(i,0,-.151f), Point(j,0,-.151f), Point(j,0,-edge), Dye(oak,.83f));
            }
        }

        // Three helical ridges on one continuous tube. Twist the normals with
        // the strands so the highlights follow the rope around its bends.
        static void Twist(Batch b, Vector3 start, Vector3 end)
        {
            const int slices = 64, sides = 15;
            var delta = end - start;
            for (int j = 0; j <= slices; j++)
            {
                float t = j / (float)slices;
                var p = start + t*delta - Up*(t*(1-t)*.76f);
                var tangent = (delta + Up*((2*t-1)*.76f)).normalized;
                var v = Vector3.Cross(tangent, Vector3.right);
                for (int k = 0; k < sides; k++)
                {
                    float a = Batch.Tau * k/sides;
                    float phase = 3*a + t*Batch.Tau*16;
                    var outwards = Vector3.right*Cos(a) + v*Sin(a);
                    var across = v*Cos(a) - Vector3.right*Sin(a);
                    var normal = (outwards + (across*.44f+tangent*.39f)*Sin(phase)).normalized;
                    var tint = Color.Lerp(C(0x9e5829), C(0xf4bd6b), .56f + .44f*Cos(phase));
                    int n = b.Vertex(p + outwards*(.053f+.006f*Cos(phase)), normal, tint);
                    int next = (k+1)%sides == 0 ? n+1-sides : n+1;
                    if (j > 0)
                        b.Quad(n-sides, next-sides, next, n);
                }
            }
        }
    }
}
