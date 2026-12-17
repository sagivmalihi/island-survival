using System;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using UnityEngine.Rendering;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;
using Spray = Island.World.TreeMesh.Spray;

namespace Island.World
{
    public sealed class Horizon
    {
        readonly Transform[] birds = new Transform[9];
        readonly Transform[] wings = new Transform[18];
        readonly Vector3[] centers = new Vector3[9];

        // Leave open water between the headlands. The first cascade lines up
        // with the end of the path along the north coast.
        readonly struct Key
        {
            public readonly Vector3 at, face, side;
            public readonly float width, peak;
            public readonly bool falls, arch;

            public Key(float angle, float offshore, float width, float peak, bool falls = false, bool arch = false)
            {
                var q = Quaternion.Euler(0, angle, 0);
                at = q * forward * (Forest.Radius + offshore);
                face = q * back;
                side = q * right;
                this.width = width;
                this.peak = peak;
                this.falls = falls;
                this.arch = arch;
            }
        }

        static readonly Key[] Keys = {
            new(0, 17, 10.4f, 8.3f, true),
            new(-21, 23, 8, 7, arch: true),
            new(18, 37, 12, 15),
            new(53, 22, 7.3f, 5.8f),
            new(92, 18, 9.7f, 11.1f, true),
            new(115, 48, 13, 17),
            new(146, 15, 5.2f, 3.1f),
            new(176, 26, 10, 9, arch: true),
            new(198, 35, 10, 15.6f),
            new(227, 14, 7.4f, 7.9f, true),
            new(249, 41, 14, 9.6f),
            new(285, 19, 6.7f, 3),
            new(305, 46, 14, 14.2f)
        };

        static void Cascades(Key key, Action<Vector3, Vector3, float, float> fall)
        {
            if (!key.falls) return;
            Vector3 lip = key.at + key.face * 4.42f + up * key.peak;
            fall(lip, key.face, 1.57f, 2.71f);
            fall(lip - key.side * 1.22f + key.face * .17f, key.face, .49f, 1.95f);
            fall(lip + key.side * 1.57f - key.face * .15f, key.face, .79f, 2.17f);
            fall(lip + key.side * 4.6f - key.face * 1.3f - up * key.peak * .43f, key.face, .52f, 1.8f);
        }

        static void Reefs(Key key, int id, Action<Vector3, float> rock)
        {
            var rnd = new Scatter(738 + id);
            for (int i = 0; i < 24; i++)
            {
                float side = rnd.Range(-1.26f, 1.26f) * key.width;
                if (Abs(side) < 3.4f && (key.arch || key.falls)) continue;
                var p = key.at + key.side * side + key.face * rnd.Range(1.74f, 6.65f);
                float size = rnd.Range(.47f, 2.17f);
                rock(p - up * .37f, size);
            }
        }

        public static void Chart(Action<Vector3, float, bool> stamp)
        {
            for (int i = 0; i < Keys.Length; i++)
            {
                Reefs(Keys[i], i, (p, radius) => stamp(p, radius, false));
                Cascades(Keys[i], (p, d, w, range) => stamp(p + d * range, w, true));
            }
        }

        public Horizon(Transform parent, Paint paint)
        {
            var cliffs = paint.Material("Stone");
            var foam = paint.Material("Falls");
            var spray = paint.Material("Mist");
            var bark = paint.Material("Bark");
            var canopy = paint.Material("Canopy");
            canopy.SetTexture("_Branches", Load<Texture2D>("BranchAtlas"));
            for (int i = 0; i < Keys.Length; i++)
            {
                var island = new Headland(Keys[i], i);
                var t = Group(parent, "Headland " + i);
                island.rock.Draw(paint, t, "Limestone", cliffs, false);
                static void NoShadows(Transform node) =>
                    node.GetComponent<MeshRenderer>().shadowCastingMode = ShadowCastingMode.Off;
                NoShadows(island.plants.Draw(t, paint, "Island shrubs", canopy));
                NoShadows(island.trunks.Draw(t, paint, "Palm stems", bark));
                if (Keys[i].falls)
                {
                    island.water.Draw(paint, t, "Waterfalls", foam, false);
                    island.mist.Draw(paint, t, "Spray", spray, false);
                }
            }
            Gulls(parent, paint);
        }

        sealed class Headland
        {
            public readonly Batch rock = new Batch(), water = new Batch(), mist = new Batch();
            public readonly TreeMesh plants = new TreeMesh(), trunks = new TreeMesh();
            readonly Scatter rnd;
            readonly Key key;

            public Headland(Key key, int id)
            {
                this.key = key;
                rnd = new Scatter(id * 179 + 708);
                var stone = Color.Lerp(C(0x94848a), C(0xd2b394), rnd.Roll);
                Reefs(key, id, (p, r) =>
                {
                    var shape = new Vector3(r, r * rnd.Range(.31f, .99f), r * .76f);
                    rock.Puff(p, shape, Dye(stone, rnd.Range(.56f, .93f)), 9, 5, .24f, -.17f,
                        Quaternion.Euler(0, rnd.Range(0, 360), 11));
                    if (shape.y > .98f && rnd.Roll < .63f) Shrub(p + up * shape.y * .72f, .84f);
                });
                for (int i = -4; i <= 4; i++)
                {
                    if (key.arch && Abs(i) < 2) continue;
                    float h = key.peak * (1 - .127f * Abs(i)) * rnd.Range(.49f, 1.37f);
                    float w = key.width * rnd.Range(.16f, .29f);
                    var c = key.at + key.side * (key.width * i * .233f) + key.face * rnd.Range(-1.8f, 1.5f);
                    if (key.falls && Abs(i) <= 1)
                    {
                        c -= key.face * 1.9f;
                        h = key.peak * rnd.Range(.9f, 1.02f);
                    }
                    var top = c + up * h;
                    Cliff(top, h + 1.8f, w, w * rnd.Range(.88f, 1.31f), stone);
                    Shrub(top, w);
                    if (Abs(i) == 3 || i == -2)
                        Palm(top, rnd.Range(2.63f, 4.5f));
                    if (key.arch || (key.falls && Abs(i) < 2)) continue;
                    var terrace = c + key.face * 1.31f + up * (h * rnd.Range(.12f, .56f));
                    Cliff(terrace, terrace.y + 1.4f, w, w * 1.12f, Dye(stone, .79f));
                    Shrub(terrace, w);
                }
                if (key.arch)
                    Arch(stone);
                if (key.falls)
                {
                    var lip = key.at + key.face * 2.27f + up * (key.peak - .19f);
                    Cliff(lip, key.peak + 1.9f, 3.74f, 2.27f, stone);
                    Cliff(lip + key.side * 4.6f - key.face * 1.45f - up * key.peak * .43f,
                        key.peak, 1.31f, 1.97f, stone);
                    for (int k = -2; k <= 2; k++)
                        Shrub(lip + key.side * (k * 1.28f) - key.face * 1.62f, 1.4f);
                    WaterGarden(lip, stone);
                    Cascades(key, Waterfall);
                }
            }

            void WaterGarden(Vector3 lip, Color stone)
            {
                // Dark, wet outcrops break the wide face into alternating
                // sunlit shelves and pockets of shade beside each cascade.
                for (int sign = -1; sign <= 1; sign += 2)
                {
                    for (int j = 0; j < 5; j++)
                    {
                        float y = (1-j*.213f)*key.peak;
                        var p = lip + key.side*(sign*(3.56f+rnd.Range(-.15f,.38f)))
                            + key.face*rnd.Range(1.03f,2.09f);
                        p.y = y;
                        float w = rnd.Range(.93f,1.34f);
                        var size = new Vector3(w, rnd.Range(1.21f,2.23f), w*1.29f);
                        rock.Puff(p, size, Dye(stone,.81f), 10, 6, .17f, -.17f,
                            Quaternion.LookRotation(key.face) * Quaternion.Euler(6,0,sign * rnd.Range(-11,27)));
                        if (j > 0 && j != 2)
                            Shrub(p + key.face*w + up*size.y*.46f, w*1.17f);
                        if (j == 0)
                        {
                            Shrub(p+up*size.y*.83f,1.73f);
                            if (sign < 0) Palm(p+up*size.y*.75f, 3.18f);
                        }
                    }
                }
                // Tie the upper edge of the curtain of water into the rock.
                for (int i = -4; i <= 4; i++)
                {
                    var p = lip + key.side*(i*.71f) + key.face * .85f + up*.028f;
                    rock.Puff(p, new Vector3(.92f,.46f,.92f), Dye(stone,.72f),
                        10,5,.18f,-.2f);
                    if (Abs(i) > 2) Shrub(p + up*.39f, .76f);
                }
            }

            // An asymmetrical weathered limestone face. Each course follows
            // the one above it, breaking away into broad shelves at the base.
            void Cliff(Vector3 crown, float height, float width, float depth, Color tint)
            {
                const int sides = 11;
                float twist = rnd.Range(0, 6);
                float tilt = rnd.Range(-.37f,.37f);
                var slant = rnd.Circle(.49f);
                var edge = new Vector3[sides];
                var center = crown + up * .08f;
                for (int row = 0; row < 6; row++)
                {
                    float f = row switch { 0 => 0, 1 => .057f, 2 => .29f, 3 => .53f, 4 => .58f, _ => 1 };
                    float scale = row switch { 0 => .74f, 1 => .93f, 2 => .87f, 3 => .94f, 4 => 1.07f, _ => 1.27f };
                    var origin = crown - up * (height * f) + slant * width * (f - .18f);
                    for (int j = 0; j < sides; j++)
                    {
                        float a = j * Batch.Tau / sides + twist;
                        float r = scale * (1 + .176f * Sin(3*a + twist + f) + rnd.Range(-.122f, .126f));
                        if (row == 4 || row == 3) r *= .89f + .14f*Cos(4*a+f);
                        var delta = key.side * (width * Cos(a)) + key.face * (depth * Sin(a));
                        var p = origin + r * delta + up * (.182f * Sin(a*2+f) + rnd.Range(-.115f, .09f)
                            + width*tilt*Cos(a+f) * .74f);
                        var n = (key.side * Cos(a) + key.face * Sin(a)) * (row == 0 ? .42f : 1);
                        n += up * (row == 0 ? 1 : row == 4 ? .58f : .09f);
                        // Vertex normals carry a little of the fluting between vertical seams.
                        n += key.side * (.33f * Sin(3*a + f));
                        float shade = (row == 3 ? .58f : row == 0 ? 1.11f : .88f) * rnd.Range(.83f, 1.13f);
                        int k = rock.Vertex(p, n.normalized, Dye(tint, shade));
                        if (row == 0)
                            edge[j] = p;
                        else
                        {
                            int next = j + 1 == sides ? k + 1 - sides : k + 1;
                            rock.Quad(k - sides, k, next, next - sides);
                        }
                    }
                }
                int tip = rock.Vertex(center, up, tint);
                for (int j = 0; j < sides; j++)
                    rock.Tri(tip, rock.Vertex(edge[j], up, tint), rock.Vertex(edge[(j+1) % sides], up, tint));
            }

            void Arch(Color tint)
            {
                for (int i = -6; i <= 6; i++)
                {
                    float a = i * .253f;
                    var p = key.at + key.side * (Sin(a) * key.width * .53f) + up * Cos(a) * key.peak;
                    var shape = new Vector3(2.26f, 1.98f, 2.04f) * rnd.Range(.91f, 1.18f);
                    rock.Puff(p, shape, Dye(tint, rnd.Range(.78f, 1.13f)), 11, 6, .19f, -.13f,
                        Quaternion.Euler(rnd.Range(-22, 25), i * 41, 9));
                    if (Abs(i) <= 3) Shrub(p + up * shape.y * .88f, 1.94f);
                }
            }

            void Shrub(Vector3 center, float size)
            {
                var green = Color.Lerp(C(0x2c6536), C(0x859f33), rnd.Roll);
                for (int j = 0; j < 19; j++)
                {
                    float a = j * 2.4f;
                    var d = new Vector3(Cos(a), 0, Sin(a));
                    float reach = rnd.Range(.29f, .98f);
                    var tip = (d * reach + up * (.82f - reach * .84f)) * size;
                    var origin = center - up * .23f + rnd.Circle(.15f * size);
                    var side = Cross(up, d) * (size * rnd.Range(.65f, 1.18f));
                    plants.Fan(j % 3 == 0 ? Spray.Fern : Spray.Laurel, origin, tip, side,
                        (d * reach + up).normalized, Dye(green, 1.19f - .33f*reach), .24f*size, .68f);
                }
                // Long, tapered trails of greenery spill over the lip.
                for (int i = 0; i < 4; i++)
                {
                    var start = center + (key.face + key.side * rnd.Range(-.74f, .74f)) * (.76f * size);
                    float l = size * rnd.Range(.29f, 1.32f);
                    plants.Fan(Spray.Fern, start, key.face * .28f - up*l, key.side*.61f,
                        key.face, Dye(green, .82f), -.07f, .25f);
                }
            }

            void Palm(Vector3 root, float h)
            {
                var lean = rnd.Circle(h * .24f);
                var head = root + up*h + lean;
                trunks.Stem(root - up * .49f, root + up * h*.26f + lean*.71f, head - up*h*.38f,
                    head, .19f, .076f, C(0x755134), C(0xae895e), 6, 6, .044f, true);
                for (int k = 0; k < 13; k++)
                {
                    float a = k * 2.4f, f = k/12f;
                    var d = new Vector3(Cos(a), 0, Sin(a));
                    var c = Color.Lerp(C(0x2b7240), C(0x92ba34), f);
                    float r = h * (.66f - .2f*f);
                    plants.Frond(head, d*r, r * (.66f+f), r * (1.56f-.53f*f), r * .49f, Sin(a)*.47f, c);
                }
            }

            void Waterfall(Vector3 lip, Vector3 forward, float width, float range)
            {
                // A thin veil lifts away from the main sheet. Gravity sets the
                // spacing of the vertices and the streaks travelling over them.
                for (int pass = 0; pass < (width > 1 ? 2 : 1); pass++)
                {
                    float phase = rnd.Roll;
                    for (int j = 0; j <= 26; j++)
                    {
                        float t = j / 26f;
                        var p = lip + forward * ((range + pass * .6f) * t - .83f * (1-t))
                            - up * ((lip.y - Surface.SeaLevel + .08f) * t*t);
                        float spread = width * (.89f + .23f*t*t + .035f*Sin(10*t));
                        for (int k = 0; k <= 6; k++)
                        {
                            float x = k/6f;
                            var pos = p + key.side * ((2*x-1)*spread) + forward * (.17f*Sin(x*9 + phase));
                            int v = water.Vertex(pos, forward, new Color(x, 1-t, phase, pass == 0 ? 1 : .4f));
                            if (k > 0 && j > 0) water.Quad(v-8, v-7, v, v-1);
                        }
                    }
                }
                for (int j = 0; j < 3; j++)
                {
                    var c = lip + forward * (range + j*.68f);
                    c.y = Surface.SeaLevel - .23f;
                    var half = key.side * (width * (2.55f - j*.28f));
                    var lift = up * ((width + .61f) * (1.77f - .32f*j));
                    int v = mist.Vertex(c - half, forward, new Color(0, 0, j*.5f));
                    mist.Vertex(c + half, forward, new Color(1, 0, j*.5f));
                    mist.Vertex(c + half + lift, forward, new Color(1, 1, j*.5f));
                    mist.Vertex(c - half + lift, forward, new Color(0, 1, j*.5f));
                    mist.Quad(v, v+1, v+2, v+3);
                }
            }
        }

        void Gulls(Transform parent, Paint paint)
        {
            var rng = new Scatter(309);
            var ivory = C(0xfffee7);
            var wing = new Batch();
            wing.Puff(right*.17f + up*.04f, new Vector3(.224f,.034f,.116f), ivory, 8, 3,
                0, 0, Quaternion.Euler(0, 0, 15));
            wing.Puff(right*.478f + up*.049f - forward*.064f, new Vector3(.209f,.022f,.083f),
                C(0xd0dfea), 8, 3, 0, 0, Quaternion.Euler(0, 18, -9));
            wing.Puff(right*.628f + up*.022f - forward*.113f, new Vector3(.13f,.017f,.05f),
                C(0x253951), 7, 3, 0, 0, Quaternion.Euler(0, 25, -11));
            var feathers = wing.Bake(paint, "Pinions");
            var body = new Batch();
            body.Puff(zero, new Vector3(.079f, .072f, .253f), ivory, 8, 4);
            body.Puff(forward * .206f + up*.061f, Vector3.one * .068f, ivory, 8, 4);
            body.Rod(forward*.25f + up*.061f, forward*.364f + up*.04f, .033f, .005f,
                C(0xe79222), C(0xffcf62), 6);
            var gull = body.Bake(paint, "Gull");
            for (int i = 0; i < birds.Length; i++)
            {
                centers[i] = i < 3 ? new Vector3((i-1)*3, 3+i*1.3f, 38) :
                    rng.Circle(rng.Range(33, 43)) + up * rng.Range(3, 11);
                birds[i] = Place(parent, "Gull", gull, paint.cloud, false);
                for (int j = 0; j < 2; j++)
                    wings[i*2+j] = Place(birds[i], "Wing", feathers, paint.cloud, false);
            }
            Tick(0);
        }

        public void Tick(float t)
        {
            for (int i = 0; i < birds.Length; i++)
            {
                float a = t * (.35f + .023f * i) + i * 2.3f;
                birds[i].localPosition = centers[i] + new Vector3(8*Cos(a), Sin(2*a), 4*Sin(a));
                var heading = new Vector3(-8*Sin(a), 2*Cos(2*a), 4*Cos(a));
                birds[i].localRotation = Quaternion.LookRotation(heading) * Quaternion.Euler(0, 0, 16+9*Cos(2*a));
                float beat = 7 + 32 * Max(0, Cos(a * 3)) * Sin(t * 9 + i);
                wings[i*2].localRotation = Quaternion.Euler(0, 0, beat);
                wings[i*2+1].localRotation = Quaternion.Euler(0, 180, beat);
            }
        }
    }
}
