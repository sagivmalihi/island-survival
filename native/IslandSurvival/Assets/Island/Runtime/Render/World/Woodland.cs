using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static Island.World.Surface;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;
using Spray = Island.World.TreeMesh.Spray;

namespace Island.World
{
    public static class Woodland
    {
        public static void Build(Transform parent, Paint paint, GameState state, TreeCover cover)
        {
            Meadow.Boulders(parent, paint, state);
            var bark = paint.Material("Bark");
            var leaves = paint.Material("Canopy");
            leaves.SetTexture("_Branches", Paint.Load<Texture2D>("BranchAtlas"));
            int seed = 6575;
            foreach (var o in state.obstacles)
            {
                if (o.kind != ObstacleKind.Tree && o.kind != ObstacleKind.Blossom)
                    continue;
                // A change to one tree should not reseed every tree downstream.
                var tree = new Tree(o, seed++);
                var trunk = tree.trunk.Draw(parent, paint, "Chestnut", bark);
                var crown = tree.leaves.Draw(parent, paint,
                    o.kind == ObstacleKind.Blossom ? "Coral blossoms" : "Leaf canopy", leaves);
                cover.Register(tree.foot, o.radius, trunk, crown);
            }
        }

        // One tree for the maze. It grows at a spot on the meadow and is carried to its tile,
        // so the caller places both parts by the foot.
        internal static void Plant(Transform parent, Paint paint, Material bark, Material leaves, Obstacle o, int seed,
            out Transform trunk, out Transform crown, out Vector3 foot)
        {
            var tree = new Tree(o, seed);
            trunk = tree.trunk.Draw(parent, paint, "Chestnut", bark);
            crown = tree.leaves.Draw(parent, paint,
                o.kind == ObstacleKind.Blossom ? "Coral blossoms" : "Leaf canopy", leaves);
            foot = tree.foot;
        }

        sealed class Tree
        {
            public readonly TreeMesh trunk = new TreeMesh(true), leaves = new TreeMesh(true);
            public readonly Vector3 foot;
            readonly Scatter rng, accents;
            readonly float radius;
            readonly bool flowers, landmark, gateway, fern;
            readonly Color bark, green;

            public Tree(Obstacle tree, int seed)
            {
                rng = new Scatter(seed);
                accents = new Scatter(18 * seed + 47);
                foot = At(tree.at);
                radius = tree.radius;
                flowers = tree.kind == ObstacleKind.Blossom;
                landmark = flowers && radius > 2;
                gateway = tree.at.z < -12 && Abs(tree.at.x) < 6.3f;
                bool palm = !flowers && !gateway && radius < .72f &&
                    (Forest.StreamDistance(tree.at) < 4.15f || tree.at.Length > Forest.Radius - 5.4f && rng.Roll < .71f);
                fern = rng.Roll < .44f;
                bark = palm ? C(0xf4dbad) : Color.Lerp(C(0xbdab9b), C(0xf4be89), rng.Roll);
                green = fern ? Color.Lerp(C(0x49872f), C(0x96ae33), rng.Roll)
                    : Color.Lerp(C(0x327a49), C(0x8bad31), rng.Roll);
                Roots(palm);
                if (palm) Palm();
                else Broadleaf();
                if (flowers) Petals();
            }

            static Vector3 Direction(float angle) => new Vector3(Sin(angle), 0, Cos(angle));
            Color Coral => Color.Lerp(C(0xffebea), C(0xffc0ca), rng.Roll);
            Color Lime => Color.Lerp(green, C(0xc2d648), rng.Range(.11f, .59f));

            void Roots(bool palm)
            {
                int count = landmark ? 13 : palm ? 6 : 8;
                float turn = rng.Roll * Batch.Tau;
                for (int j = 0; j < count; j++)
                {
                    var dir = Direction(turn + (j + rng.Roll * .48f) * Batch.Tau / count);
                    var across = Cross(up, dir);
                    float wide = InverseLerp(.92f, 1.27f, radius);
                    float span = radius * rng.Range(1.39f, palm ? 1.74f : 2.21f - .52f * wide);
                    var end = At(Project(foot + dir * span + across * rng.Range(-.19f, .19f)), -.084f);
                    float h = Min(1.93f, radius * rng.Range(1.3f, 2.27f)) * (palm ? .59f : 1);
                    var knee = foot + dir * radius * .94f;
                    trunk.Stem(foot + dir * radius * .50f + up * h,
                        knee - dir * (radius * .21f * wide) + up * (h * (.68f - .33f * wide)),
                        knee + dir * (radius * (.25f - .29f * wide)) + up * .014f, end,
                        Min(radius, 1.54f) * rng.Range(.24f, .37f), .031f, Dye(bark, .95f), Dye(bark, .49f), 5, 7, .094f);

                    // Clumps of young leaves, small ferns and flowers grow between the roots.
                    var baseAt = At(Project(knee + across * radius * .38f + dir * radius * (.19f + wide * .13f)));
                    for (int i = 0; i < 5; i++)
                    {
                        var axis = (dir + across * rng.Range(-1.32f, 1.32f)).normalized;
                        float length = rng.Range(.38f + wide * .17f, landmark ? 1.21f : .81f);
                        var kind = flowers && i < 2 ? Spray.Blossom : Spray.Fern;
                        float lift = kind == Spray.Blossom ? .39f : .19f;
                        var tip = length * (axis * .66f + up * rng.Range(lift, lift + .54f));
                        if (kind == Spray.Blossom)
                        {
                            var shrub = Cross(up, axis);
                            leaves.Fan(Spray.Laurel, baseAt, tip * .84f + shrub * .28f,
                                shrub * length * .81f, up, green, .16f * length, .36f);
                            tip *= .82f;
                            length *= .76f;
                        }
                        leaves.Fan(kind, baseAt, tip, Cross(up, axis) * length * .74f, up,
                            kind == Spray.Blossom ? Coral : Lime, .176f * length, .41f);
                    }
                }
            }

            void Broadleaf()
            {
                float height = gateway ? 5.72f : landmark ? 9.28f : 3.3f + radius * rng.Range(3.05f, 5.40f);
                var lean = gateway ? left * Sign(foot.x) * .78f : rng.Circle(Min(1.13f, radius * 1.16f));
                var bend = Cross(up, lean);
                var tip = foot + up * height + lean;
                var low = foot + up * (height * .33f) + bend * .18f;
                var high = foot + up * (height * .68f) + lean * .94f - bend * .31f;
                var stem = trunk.Stem(foot - up * .27f, low, high, tip, radius * 1.13f, .063f,
                    Dye(bark, .63f), bark, 11, landmark ? 24 : 15, .081f);

                int limbs = landmark ? 9 : flowers ? 7 : 5;
                float spread = landmark ? .61f : rng.Range(.347f, .485f);
                float turn = rng.Roll * Batch.Tau;
                var previous = tip;
                for (int j = 0; j < limbs; j++)
                {
                    var dir = Direction(turn + (j + rng.Roll * .41f) * Batch.Tau / limbs);
                    var side = Cross(up, dir) * (rng.Roll > .5f ? 1 : -1);
                    float reach = height * spread * rng.Range(.79f, 1.14f);
                    float level = j / (float)limbs;
                    float t = (.38f + level * .22f) + rng.Range(-.045f, .045f);
                    var fork = TreeMesh.Bezier(foot - up * .27f, low, high, tip, t);
                    var end = fork + dir * reach + up * height * rng.Range(.29f, .47f);
                    // Bent boughs reach over the path at the starting gate. Keep their
                    // lowest leaves clear of the jumping character and the coin trail.
                    if (gateway && j == 0)
                    {
                        dir = left * Sign(foot.x);
                        side = forward;
                        reach = Abs(foot.x) - 1.39f;
                        end = foot + dir * reach + up * 4.95f;
                    }
                    var heel = fork - up * (.084f * height);
                    var first = fork + dir * (.21f * reach) + up * (.105f * height) + side * .21f;
                    var second = fork + dir * (.78f * reach) + up * (.11f * height) - side * .38f;
                    float width = radius * rng.Range(.297f, .43f) * (1 - level * .33f);
                    trunk.Stem(heel, first, second, end, width * 1.11f, .038f,
                        Dye(bark, .75f), bark, 7, landmark ? 13 : 9, .081f);
                    var split = TreeMesh.Bezier(heel, first, second, end, .5f);
                    var shoot = split + (side * .46f + dir * .18f) * reach + up * (.156f * height);
                    trunk.Stem(split, split + side * .43f + up * width, shoot - up * .52f, shoot,
                        width * .52f, .018f, bark, Dye(bark, .91f), 4, 6, .047f);
                    if (landmark || j % 2 == 0)
                    {
                        var joint = TreeMesh.Bezier(heel, first, second, end, .39f);
                        Ferns(joint, dir, width * .69f, landmark ? 6 : 4);
                    }
                    var anchor = TreeMesh.Bezier(heel, first, second, end, .71f);
                    if (landmark && j % 2 == 1) Liana(previous, anchor);
                    previous = anchor;
                    float scale = height * rng.Range(.247f, .334f);
                    Cluster(end, scale, 23, false);
                    Cluster(shoot, scale * .74f, 16, false);

                    if (flowers || j % 2 == 0 && !gateway)
                        Garland(shoot, flowers ? 2.05f : 1.21f, dir);
                }
                Cluster(tip, height * .37f, 28, true);
                if (flowers || gateway || fern && radius > .67f) Vines(stem, height);
                if (landmark || gateway || radius > .58f && accents.Roll < .42f) Shelves(stem, height);
            }

            void Ferns(Vector3 at, Vector3 dir, float reach, int count)
            {
                var side = Cross(up, dir).normalized;
                for (int i = 0; i < count; i++)
                {
                    var axis = (dir * accents.Range(-.57f, .89f) + side * (i % 2 == 0 ? 1 : -1)).normalized;
                    float length = accents.Range(.53f, .95f) + reach;
                    var shoot = axis * length + up * accents.Range(-.59f, .2f);
                    var n = (axis + up * .52f).normalized;
                    leaves.Fan(Spray.Fern, at, shoot, Cross(up, axis) * (.68f * length), n,
                        Color.Lerp(green, C(0xb3d441), accents.Roll), .23f * length, .66f);
                }
            }

            // Long festoons between limbs frame the flowering tree from beneath.
            void Liana(Vector3 a, Vector3 d)
            {
                float drop = Min((d - a).magnitude * .74f, Min(a.y, d.y) - foot.y - 2.31f);
                if (drop < .76f) return;
                var b = LerpUnclamped(a, d, .16f) - up * drop;
                var c = LerpUnclamped(a, d, .69f) - up * (drop * .92f);
                int steps = CeilToInt(((d - a).magnitude + drop) / .34f);
                var tint = C(0x96be58);
                trunk.Stem(a, b, c, d, .042f, .026f, tint, tint, steps, 5, 0);
                for (int i = 1; i < steps; i++)
                {
                    var point = TreeMesh.Bezier(a, b, c, d, i / (float)steps);
                    var dir = accents.Circle(1);
                    var axis = dir * accents.Range(.17f, .35f) - up * accents.Range(.19f, .56f);
                    bool flower = i % 4 == 0;
                    leaves.Fan(flower ? Spray.Blossom : Spray.Laurel, point, axis,
                        Cross(up, dir) * .39f, (dir + up * .48f).normalized,
                        flower ? C(0xffbba6) : C(0x7eab3f), .07f, .63f);
                }
            }

            void Cluster(Vector3 center, float size, int count, bool high)
            {
                var tint = high ? Lime : green;
                if (flowers) count = RoundToInt(count * 1.46f);
                float phase = rng.Roll * Batch.Tau;
                for (int j = 0; j < count; j++)
                {
                    float y = 1 - (j + .5f) * 2 / count;
                    var axis = Direction(phase + j * 2.4f + rng.Roll * .69f);
                    var radial = axis * Sqrt(1 - y * y);
                    var dir = radial + up * y;
                    var right = Cross(up, axis);
                    var slope = Cross(dir, right);
                    var outwards = radial + up * (y * .66f - .15f);
                    float twist = rng.Range(-1.09f, 1.09f);
                    var side = right * Cos(twist) + slope * Sin(twist);
                    var origin = center + outwards * (size * rng.Range(-.13f, .24f));
                    var sprout = (outwards + slope * rng.Range(-.29f, .29f)) * (size * rng.Range(.88f, 1.35f));
                    var n = (dir * .68f + up * .54f + right * rng.Range(-.27f, .27f)).normalized;
                    bool bloom = flowers && rng.Roll < (high ? .85f : .68f);
                    var kind = bloom ? Spray.Blossom : (fern != (rng.Roll < .23f) ? Spray.Fern : Spray.Laurel);
                    var color = bloom ? Coral : Color.Lerp(tint, Lime, rng.Roll * .71f);
                    var shade = Dye(color, .89f + y * .24f);
                    if (bloom)
                    {
                        origin += sprout * .38f;
                        sprout *= .68f;
                        side *= .61f;
                    }
                    // Each shoot keeps its outer tip. Skip the overlapping inner
                    // quarter buried in the dense centre of the crown.
                    origin += sprout * .25f;
                    sprout *= .75f;
                    if (bloom && y < 0)
                    {
                        var bud = origin + sprout * .16f;
                        trunk.Stem(center, origin, origin, bud, .021f, .011f, bark, bark, 1, 3, 0);
                    }
                    leaves.Fan(kind, origin, sprout, side * (size * .95f * rng.Range(.85f, 1.36f)), n,
                        shade, sprout.magnitude * .153f);
                }
            }

            // Tendrils and lower racemes give the flowering landmark a second silhouette
            // at the height of the follow camera, below its broad crown.
            void Garland(Vector3 from, float length, Vector3 dir)
            {
                float drop = Min(length * rng.Range(.69f, 1.27f), from.y - foot.y - 2.23f);
                if (drop < .39f) return;
                int parts = CeilToInt(drop / .35f);
                var side = Cross(up, dir);
                var p = from;
                for (int j = 0; j < parts; j++)
                {
                    float span = .64f - .32f * j / parts;
                    var end = p - up * (drop / parts) + side * rng.Range(-.068f, .068f) + .042f * dir;
                    var width = (side + dir * rng.Range(-.98f, .98f)).normalized * span;
                    leaves.Fan(flowers ? Spray.Blossom : Spray.Fern, p, end - p - up * .26f, width,
                        (dir + up * .32f).normalized, flowers ? Coral : Lime, 0, .71f);
                    p = end;
                }
            }

            void Vines(TreeMesh.StemSurface stem, float height)
            {
                int strands = landmark ? 10 : flowers ? 4 : 2;
                for (int j = 0; j < strands; j++)
                {
                    float turn = (j + rng.Roll * .48f) / strands;
                    float t = rng.Range(.32f, .47f);
                    float curl = rng.Range(-.047f, .047f) / radius;
                    var start = stem.At(t, turn, out var outward);
                    int parts = 4 + rng.Index(5);
                    for (int k = 0; k < parts; k++)
                    {
                        t -= rng.Range(.34f, .51f) / height;
                        if (t < .083f) break;
                        turn += curl + rng.Range(-.012f, .012f);
                        var end = stem.At(t, turn, out var normal);
                        var side = Cross(up, outward).normalized;
                        var drop = end - start;
                        var bend = outward * rng.Range(.087f, .18f);
                        var width = side * rng.Range(.49f, .76f);
                        if (flowers)
                            trunk.Stem(start, start + drop * .27f + bend * .54f, end - drop * .45f + bend,
                                end, .029f, .025f, C(0x93a44c), C(0x808345), 3, 5, 0);
                        var shoot = bend + side * (k % 2 == 0 ? -.27f : .27f);
                        leaves.Fan(Spray.Fern, start, drop * 1.21f + bend, width, outward, Lime, .06f, .34f);
                        leaves.Fan(Spray.Laurel, start, shoot - up * .43f, width * .7f,
                            outward, green, .13f, .62f);
                        if (flowers && (k + j) % 4 == 1)
                        {
                            var tip = bend - up * .51f;
                            leaves.Fan(Spray.Blossom, start, tip + shoot, side * .37f - up * .19f,
                                outward, Coral, .04f, .43f);
                            leaves.Fan(Spray.Blossom, start, tip * .72f - .58f * shoot + bend * 1.7f,
                                side * .31f + up * .11f, outward, Coral, .06f, .38f);
                            Ferns(start, outward, .08f, 3);
                        }
                        start = end;
                        outward = normal;
                    }
                }
            }

            void Shelves(TreeMesh.StemSurface stem, float height)
            {
                int groups = landmark ? 7 : gateway ? 2 : 1;
                for (int j = 0; j < groups; j++)
                {
                    float turn = (j + accents.Roll * .72f) / groups;
                    float y = accents.Range(1.13f, landmark ? 2.69f : 1.89f);
                    float size = accents.Range(.19f, landmark ? .39f : .28f);
                    float step = accents.Range(.012f, .033f) / radius;
                    int count = 2 + accents.Index(3);
                    for (int k = 0; k < count; k++)
                    {
                        var at = stem.At(y / height, turn, out var normal);
                        var amber = Color.Lerp(C(0xee7443), C(0xffb144), accents.Roll);
                        trunk.Shelf(at - normal * .046f, normal, size, amber);
                        y += size * .47f;
                        size *= accents.Range(.66f, .96f);
                        turn += step * (k % 2 == 0 ? 1 : -.45f);
                    }
                }
            }

            void Petals()
            {
                int count = landmark ? 280 : 110;
                for (int i = 0; i < count; i++)
                {
                    float distance = rng.Range(radius * 1.09f, radius + (landmark ? 4.71f : 2.64f));
                    var site = Project(foot + rng.Circle(distance));
                    if (Forest.StreamDistance(site) < 2.74f) continue;
                    var axis = rng.Circle(rng.Range(.028f, .068f));
                    var tint = Color.Lerp(C(0xff5775), C(0xffddd1), rng.Roll);
                    bool falling = i % 4 == 0;
                    var side = Cross(falling ? (up + rng.Circle(1)).normalized : Normal(site), axis);
                    leaves.Petal(At(site, .024f), axis, side * .71f, tint, falling ? rng.Range(2.47f, 4.74f) : 0);
                }
            }

            void Palm()
            {
                float height = rng.Range(5.47f, 8.23f);
                var lean = (new Vector3(foot.x, 0, foot.z).normalized + rng.Circle(.52f)) * rng.Range(1.15f, 2.23f);
                var tip = foot + up * height + lean;
                trunk.Stem(foot - up * .32f, foot + up * (height * .54f) - lean * .37f,
                    tip - up * (height * .27f) - lean * .17f, tip, radius * 1.14f, radius * .26f,
                    Dye(bark, .6f), bark, 20, 14, .027f, true);
                int count = 18 + rng.Index(4);
                float turn = rng.Roll * Batch.Tau;
                for (int j = 0; j < count; j++)
                {
                    var dir = Direction(turn + j * 2.4f + rng.Roll * .28f);
                    float t = j / (float)count;
                    float length = (4.18f - 1.59f * t) * rng.Range(.85f, 1.19f);
                    float rise = rng.Range(1.86f, 3.39f) + 2.3f * t;
                    float fall = rise + Lerp(2.68f, -2.17f, t);
                    var tint = Color.Lerp(C(0x848033), C(0x96b837), t);
                    if (j > 2) tint = Color.Lerp(green, Lime, t);
                    leaves.Frond(tip - up * .14f, dir * length, rise, fall,
                        length * rng.Range(.34f, .47f), rng.Range(-.51f, .51f), tint);
                }
                // The lowest fronds are older and hang close to the trunk.
                for (int j = 0; j < 5; j++)
                {
                    var dir = Direction(turn + (j + accents.Roll * .59f) * Batch.Tau / 5);
                    float rise = accents.Range(.38f, 1.24f);
                    leaves.Frond(tip - up * .13f, dir * accents.Range(1.16f, 2.57f),
                        rise, rise + accents.Range(1.39f, 2.96f), accents.Range(.71f, 1.07f),
                        accents.Range(-.49f, .49f), Color.Lerp(C(0x937435), green, accents.Roll));
                }
            }
        }
    }
}
