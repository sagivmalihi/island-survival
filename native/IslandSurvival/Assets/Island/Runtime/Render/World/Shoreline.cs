using System;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;
using static UnityEngine.Mathf;

namespace Island.World
{
    // Water geometry and the editor's foam field use the same rock placements.
    // Keep all decoration on its own random streams and out of the simulation.
    public static class Shoreline
    {
        static void Layout(Action<Vector3, float, bool> rock, Action<Vector3, float> rush)
        {
            var rng = new Scatter(172);
            for (int i = 0; i < 282; i++)
            {
                bool ocean = i >= 114;
                float x = (i < 52 ? rng.Range(2.66f, 28) : rng.Range(28, Forest.Radius - 2)) * (i % 2 == 0 ? 1 : -1);
                var bank = new Vector3(x, 0, Forest.StreamZ(x) +
                    (i % 4 < 2 ? -1 : 1) * rng.Range(2.17f, 2.91f));
                var center = ocean ? rng.Circle(Forest.Radius + rng.Range(.12f, 1.68f)) : bank;
                float size = ocean ? rng.Range(.16f, .89f) : rng.Range(.1f, .45f);
                if (i % 3 != 0)
                    rush?.Invoke(center, size);
                for (int j = 0; j < 6; j++)
                {
                    float r = j == 0 ? size : size * rng.Range(.13f, .74f);
                    Vector3 p = center + rng.Circle(j == 0 ? 0 : rng.Range(.82f, 1.98f) * size);
                    if (Abs(p.x) < 2.32f && !ocean)
                        continue;
                    p.y = Ground(Project(p)) + r * rng.Range(-.21f, .13f);
                    rock(p, r, ocean);
                }
            }
        }

        public static void Chart(Action<Vector3, float, bool> stamp)
        {
            for (int i = -2; i <= 2; i++)
                for (int s = -1; s <= 1; s += 2)
                    stamp(new Vector3(s * Forest.BridgeHalfWidth, 0, Forest.BridgeZ + i * Bridge.PostStep), .17f, false);
            Layout((p, r, _) =>
            {
                if (r > .09f && p.y + r * .72f >= SeaLevel - .04f && p.y < SeaLevel + .08f)
                    stamp(p, r * .88f, false);
            }, null);
        }

        public static void Build(Transform root, Paint paint)
        {
            var rocks = new Batch();
            var plants = new Batch();
            var rng = new Scatter(318);
            Layout((p, r, ocean) =>
            {
                var tint = Color.Lerp(C(0x746363), C(0xe6ceb0), rng.Roll);
                var turn = Quaternion.Euler(rng.Range(-18, 18), rng.Range(0, 360), rng.Range(-19, 19));
                var shape = new Vector3(r, r * rng.Range(.43f, ocean ? .97f : .71f), r * rng.Range(.62f, 1.09f));
                rocks.Puff(p, shape, tint, r > .3f ? 9 : 6, r > .3f ? 5 : 3, .19f, -.18f, turn);
            }, (p, size) =>
            {
                for (int j = 0; j < 6; j++)
                {
                    var at = p + rng.Circle(size + rng.Range(.04f, .41f));
                    at.y = Ground(Project(at)) - .039f;
                    if (at.y > -.06f || at.y < SeaLevel - .18f)
                        continue;
                    Sedge(plants, rng, at, rng.Range(.32f, .83f));
                }
            });

            // The open middle of the stream stays clear. Small colonies of
            // water lilies collect beside the still pockets at either bank.
            for (int i = 0; i < 46; i++)
            {
                float x = (3.52f + i / 2 * 2.71f) * (i % 2 == 0 ? -1 : 1);
                var c = new Vector3(x, SeaLevel + .007f, Forest.StreamZ(x) + (i % 4 < 2 ? 1 : -1) * 1.64f);
                float start = rng.Range(0, 6);
                for (int j = 0; j < 6; j++)
                {
                    float a = start + j * 1.259f;
                    var p = c + new Vector3(Cos(a), 0, Sin(a)) * (j > 0 ? rng.Range(.381f, .532f) : 0);
                    if (Ground(Project(p)) < SeaLevel - .045f)
                        Lily(plants, p, j == 0 ? .21f : rng.Range(.083f, .174f), a, j == 0);
                }
            }
            rocks.Draw(paint, root, "Tide pools", paint.Material("Stone"));
            plants.Draw(paint, root, "Reeds and lilies", paint.Material("Understory"));
        }

        static void Sedge(Batch b, Scatter rng, Vector3 at, float h)
        {
            for (int j = 0; j < 9; j++)
            {
                var d = rng.Circle(1);
                var side = Vector3.Cross(Vector3.up, d);
                var tint = Color.Lerp(C(0x427e33), C(0xb1c43c), rng.Roll);
                Vector3 start = at + d * rng.Range(.013f, .061f);
                float length = h * rng.Range(.54f, 1.21f), lean = rng.Range(.13f, .91f);
                for (int k = 0; k <= 5; k++)
                {
                    float t = k / 5f;
                    var p = start + (Vector3.up * (t - lean * t * t * .35f) + d * (lean * t * t) + side * (.091f*Sin(t*3.3f))) * length;
                    var r = side * (k == 5 ? .0006f : .016f * (1 - .47f*t));
                    var col = Tip(Color.Lerp(C(0x334129), tint, t), t * .79f);
                    var n = (d * -.78f + Vector3.up * (.22f + t*.74f)).normalized;
                    int a = b.Vertex(p - r, n, col);
                    b.Vertex(p + r, n, col);
                    if (k > 0) b.Quad(a - 2, a - 1, a + 1, a);
                }
            }
            if (rng.Roll < .37f)
            {
                var axis = (Vector3.up + rng.Circle(.146f)).normalized;
                var p = at + axis * (1.18f * h);
                b.Rod(at, p, .011f, .007f, Tip(C(0x54612c), 0), Tip(C(0xcbd05c), .76f), 5);
                b.Rod(p - axis * .14f, p, .029f, .027f, Tip(C(0x612613), .66f), Tip(C(0xa04217), .76f), 7, true);
                b.Rod(p, p + axis*.064f, .008f, .002f, Tip(C(0x713815),.76f), Tip(C(0xffd75a),.82f), 5);
            }
        }

        static void Lily(Batch b, Vector3 p, float radius, float yaw, bool flower)
        {
            var dark = Tip(C(0x12422c), 0);
            var green = Tip(Color.Lerp(C(0x35723e), C(0x799c28), .5f+.5f*Cos(yaw*3)), 0);
            const int steps = 32;
            int center = b.Vertex(p, Vector3.up, dark);
            for (int k = 0; k <= steps; k++)
            {
                float a = yaw + k * (Batch.Tau - .49f) / steps;
                var d = new Vector3(Cos(a), 0, Sin(a));
                float rim = 1 + .036f * Sin(5*a + yaw) + .022f * Cos(7*a);
                float curl = .054f + .037f*Cos(4*a) + .02f*Cos(7*a);
                float rib = k%2 == 0 ? 1 : .87f;
                var n = (Vector3.up - d*curl*3.41f + Vector3.Cross(Vector3.up,d)*(.6f*(1-rib))).normalized;
                int v = b.Vertex(p + radius*(d*.44f + Vector3.up*.014f), n, Dye(green,rib));
                b.Vertex(p + radius*(d*(rim*.91f) + Vector3.up*(curl*.47f)), n, Dye(green,rib*1.18f));
                b.Vertex(p + radius*(d*rim + Vector3.up*curl), n, Tip(C(0x9aac51),0));
                if (k > 0)
                {
                    b.Tri(center,v,v-3);
                    b.Quad(v-3,v,v+1,v-2);
                    b.Quad(v-2,v+1,v+2,v-1);
                }
            }
            if (!flower) return;
            // The folded edges of the outer petals just skim the pad.
            for (int j = 0; j < 18; j++)
            {
                float a = j * 2.4f;
                var d = new Vector3(Cos(a), 0, Sin(a));
                float f = j / 18f;
                var side = Vector3.Cross(d, Vector3.up) * (.033f - .014f * f);
                var n = (Vector3.up - d * (.13f+1.7f*f)).normalized;
                for (int k = 0; k <= 4; k++)
                {
                    float t = k * .25f;
                    float dist = Lerp(.016f,.163f-.111f*f,t);
                    float width = .06f + Sin(PI*t);
                    float h = (.034f + .114f*f)*t + .034f*t*t;
                    var mid = p+d*dist + Vector3.up*h;
                    var c = Tip(Color.Lerp(C(0xac1747),C(0xffd4e5), Pow(t,.81f)), 0);
                    int x = b.Vertex(mid-width*side, n+side*9, c);
                    b.Vertex(mid-Vector3.up*(.012f*width),n,Dye(c,1.19f));
                    b.Vertex(mid+width*side,n-side*9,c);
                    if (k == 0) continue;
                    b.Quad(x-3,x,x+1,x-2);
                    b.Quad(x-2,x+1,x+2,x-1);
                }
            }
            b.Puff(p + Vector3.up*.116f, new Vector3(.044f,.051f,.044f),Tip(C(0xffad12),0),10,4);
            for (int k = 0; k < 12; k++)
            {
                var tip = p+new Vector3(Cos(k*2.4f)*.034f,.158f+Sin(k*1.2f)*.014f,Sin(k*2.4f)*.034f);
                b.Rod(p+Vector3.up*.106f,tip,.003f,.005f,Tip(C(0xc76718),0),Tip(C(0xffdb56),0),5,true);
            }
        }
    }
}
