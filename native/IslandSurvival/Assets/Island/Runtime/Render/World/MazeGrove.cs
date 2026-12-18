using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;
using Spray = Island.World.TreeMesh.Spray;

namespace Island.World
{
    // The forest maze: hedges, ferns, flowers and trees on banks of mossy stone. What grows on a
    // tile is built in the tile's own frame and rides with it. Every hedge is jittered, so it
    // grows into the hedges of whichever tiles a push puts beside it.
    sealed class MazeGrove
    {
        enum Treat { None, Ring, Lantern, Nest, Bed }

        // Every tree grows on this flat spot of the island meadow and is carried to its place.
        static readonly Point Nursery = new Point(7, -34);
        static readonly float Top = MazeLand.Top(Realm.Forest);
        // The open middle of a tile reaches Lane from its centre; the tile ends at Edge.
        const float Lane = Maze.Lane, Edge = Maze.Tile * .5f;
        static readonly Color Deep = C(0x327a49), Bright = C(0x8bad31), Lime = C(0xc2d648);
        static readonly int[] Dry = { 0x92512c, 0xd58539, 0xf9be57, 0xb98334, 0x859535 };
        // Soft pink, warm yellow and cream, each from pale to full.
        static readonly int[] Blooms = { 0xffdbe6, 0xff9fc0, 0xfff1ad, 0xffc43d, 0xfffcf2, 0xffe3b8 };

        readonly Paint paint;
        readonly List<MazeView.Fade> fades;
        readonly Material bark, canopy, understory;

        public MazeGrove(Paint paint, List<MazeView.Fade> fades)
        {
            this.paint = paint;
            this.fades = fades;
            bark = paint.Material("Bark");
            canopy = paint.Material("Canopy");
            canopy.SetTexture("_Branches", Load<Texture2D>("BranchAtlas"));
            understory = paint.Material("Understory");
        }

        // The blossom on one stretch of hedge: one colour, and how freely it flowers.
        readonly struct Flowering
        {
            readonly Color pale, full;
            public readonly float chance;

            public Flowering(Scatter rng)
            {
                int k = rng.Index(3) * 2;
                pale = C(Blooms[k]);
                full = C(Blooms[k + 1]);
                chance = rng.Roll < .3f ? .03f : rng.Range(.12f, .32f);
            }

            public Color Pick(Scatter rng) => Color.Lerp(pale, full, rng.Roll);
        }

        // At most three renderers a tile besides its trees: leaves, small plants and one prop.
        public void Tile(Transform pivot, Tile tile)
        {
            var rng = new Scatter(4801 + tile.id * 97);
            var pieces = MazeView.Pieces(tile.shape);
            var leaves = new TreeMesh();
            var herbs = new Batch();
            var props = new Batch();
            var flowers = new Flowering(rng);

            // Rhythm, then interruption: now and then a tile has something special by one of its walls.
            var treat = rng.Roll < .14f ? (Treat)(1 + rng.Index(4)) : Treat.None;
            int spot = 4 + rng.Index(pieces.Count - 4);
            float where = rng.Range(-.45f, .45f);

            for (int i = 0; i < pieces.Count; i++)
            {
                var wall = pieces[i];
                if (wall.post)
                {
                    Post(leaves, rng, wall, flowers);
                    continue;
                }
                Side(leaves, rng, wall, flowers, treat == Treat.Nest && i == spot ? where : (float?)null);
                if (rng.Roll < .45f) Overhang(leaves, rng, wall, flowers);
            }
            Verges(leaves, herbs, rng, tile.shape, flowers);
            for (int i = 0; i < 4; i++)
                if (rng.Roll < .125f) Tree(pivot, rng, pieces[i], 7100 + tile.id * 4 + i);

            var stuff = paint.cloud;
            switch (treat)
            {
                case Treat.Ring: FairyRing(herbs, rng, pieces[spot], where); break;
                case Treat.Bed: Bed(herbs, rng, pieces[spot], where); break;
                case Treat.Nest: Nest(props, rng, pieces[spot], where); break;
                case Treat.Lantern:
                    Lantern(props, pieces[spot], where * 2);
                    stuff = paint.unlit;
                    break;
            }

            leaves.Draw(pivot, paint, "Hedges", canopy);
            if (herbs.HasFaces)
            {
                bool big = treat == Treat.Ring || treat == Treat.Bed;
                herbs.Draw(paint, pivot, "Wall foot", understory, big).gameObject.layer = Meadow.DetailLayer;
            }
            if (props.HasFaces) props.Draw(paint, pivot, treat.ToString(), stuff);
        }

        // Height of a clump's middle: it sits on the bank top with its lower part in the stone.
        static float Perch(Scatter rng, float size) => Top - .3f + .45f * size + rng.Range(-.04f, .08f);

        // One or two clumps on a corner post, drawn toward the middle of its block so the four
        // quarters of a block grow into one mound.
        static void Post(TreeMesh leaves, Scatter rng, MazeView.Wall wall, Flowering flowers)
        {
            var block = new Vector3(Sign(wall.centre.x), 0, Sign(wall.centre.z)) * .22f;
            int count = rng.Roll < .45f ? 2 : 1;
            for (int i = 0; i < count; i++)
            {
                float size = count == 2 ? rng.Range(.55f, .78f) : rng.Range(.72f, .95f);
                var at = wall.centre + block + new Vector3(rng.Range(-.4f, .4f), 0, rng.Range(-.4f, .4f));
                Clump(leaves, rng, at + up * Perch(rng, size), size, flowers);
            }
        }

        // Two or three clumps along a closed side, a little back from the path. A nest keeps a
        // hollow in its hedge.
        static void Side(TreeMesh leaves, Scatter rng, MazeView.Wall wall, Flowering flowers, float? hollow)
        {
            var across = Cross(up, wall.inward);
            float half = Max(wall.halfX, wall.halfZ);
            int count = hollow.HasValue || rng.Roll < .5f ? 2 : 3;
            for (int i = 0; i < count; i++)
            {
                float size = hollow.HasValue ? rng.Range(.5f, .64f)
                    : count == 3 ? rng.Range(.55f, .8f) : rng.Range(.68f, .95f);
                float u = hollow.HasValue ? hollow.Value + (i * 2 - 1) * rng.Range(1.05f, 1.25f)
                    : ((i + .5f) / count * 2 - 1) * half + rng.Range(-.28f, .28f);
                var at = wall.centre + across * u - wall.inward * rng.Range(-.06f, .2f);
                Clump(leaves, rng, at + up * Perch(rng, size), size, flowers);
            }
        }

        // A rounded clump of sprays grown like the crown of a tree (Woodland's Cluster), but only
        // down to a little below its middle: sprays that would point into the stone are never made.
        static void Clump(TreeMesh leaves, Scatter rng, Vector3 centre, float size, Flowering flowers)
        {
            var green = Color.Lerp(Deep, Bright, rng.Roll);
            var lime = Color.Lerp(green, Lime, rng.Range(.11f, .59f));
            bool fern = rng.Roll < .3f;
            int count = RoundToInt(9 + 9 * size);
            float phase = rng.Roll * Batch.Tau;
            for (int j = 0; j < count; j++)
            {
                float y = 1 - (j + .5f) * 1.45f / count;
                float angle = phase + j * 2.4f + rng.Roll * .69f;
                var axis = new Vector3(Sin(angle), 0, Cos(angle));
                var radial = axis * Sqrt(1 - y * y);
                var dir = radial + up * y;
                var right = Cross(up, axis);
                var slope = Cross(dir, right);
                var outwards = radial + up * (y * .66f - .15f);
                float twist = rng.Range(-1.09f, 1.09f);
                var side = right * Cos(twist) + slope * Sin(twist);
                var origin = centre + outwards * (size * rng.Range(-.13f, .24f));
                var sprout = (outwards + slope * rng.Range(-.29f, .29f)) * (size * rng.Range(.88f, 1.35f));
                var n = (dir * .68f + up * .54f + right * rng.Range(-.27f, .27f)).normalized;
                bool bloom = y > -.2f && rng.Roll < flowers.chance;
                var kind = bloom ? Spray.Blossom : fern != (rng.Roll < .23f) ? Spray.Fern : Spray.Laurel;
                var color = bloom ? flowers.Pick(rng) : Color.Lerp(y > .4f ? lime : green, lime, rng.Roll * .71f);
                if (bloom)
                {
                    origin += sprout * .38f;
                    sprout *= .68f;
                    side *= .61f;
                }
                origin += sprout * .25f;
                sprout *= .75f;
                leaves.Fan(kind, origin, sprout, side * (size * .95f * rng.Range(.85f, 1.36f)), n,
                    Dye(color, .89f + y * .24f), sprout.magnitude * .153f);
            }
        }

        // Ivy, or a row of drooping ferns, hangs from under the hedge down the path side of a wall.
        static void Overhang(TreeMesh leaves, Scatter rng, MazeView.Wall wall, Flowering flowers)
        {
            var across = Cross(up, wall.inward);
            float half = Max(wall.halfX, wall.halfZ) - .25f;
            var lip = wall.centre + wall.inward * .4f + up * (Top - .36f);
            bool ivy = rng.Roll < .55f;
            int count = ivy ? 2 + rng.Index(2) : 3 + rng.Index(3);
            for (int i = 0; i < count; i++)
            {
                var at = lip + across * Lerp(-half, half, (i + rng.Range(.15f, .85f)) / count);
                if (ivy)
                {
                    Ivy(leaves, rng, at, wall.inward, rng.Range(.8f, 1.45f), flowers);
                    continue;
                }
                var shoot = wall.inward * rng.Range(.25f, .42f) - up * rng.Range(.55f, .95f) + across * rng.Range(-.22f, .22f);
                leaves.Fan(Spray.Fern, at, shoot, across * rng.Range(.34f, .5f), (wall.inward + up * .4f).normalized,
                    Color.Lerp(Bright, Lime, rng.Range(.1f, .5f)), .16f, .55f);
            }
        }

        // A strand of ivy: pairs of leaf sprays down a stem that leans out over the stone.
        static void Ivy(TreeMesh leaves, Scatter rng, Vector3 top, Vector3 into, float length, Flowering flowers)
        {
            var across = Cross(up, into);
            int count = Max(2, CeilToInt(length / .3f));
            var p = top;
            for (int j = 0; j < count; j++)
            {
                float scale = 1.15f - .5f * j / count;
                for (int side = -1; side <= 1; side += 2)
                {
                    var tip = across * (side * rng.Range(.12f, .42f)) + into * rng.Range(.05f, .22f) - up * rng.Range(.22f, .5f);
                    leaves.Fan(side > 0 ? Spray.Laurel : Spray.Fern, p, tip * scale,
                        (across - up * (side * .32f)) * (.6f * scale), into, Color.Lerp(Deep, Lime, rng.Roll), .07f, .48f);
                }
                if (rng.Roll < flowers.chance * 1.5f)
                    leaves.Fan(Spray.Blossom, p, into * .25f - up * .45f, across * .5f, into, flowers.Pick(rng), .08f, .69f);
                p += into * rng.Range(.03f, .08f) + across * rng.Range(-.09f, .09f) - up * (length / count);
            }
        }

        // The edge of the open ground away from the tile border: the wall line of every closed
        // side, both walls of every open stub, and the corners where two closed sides meet.
        static void Verges(TreeMesh leaves, Batch herbs, Scatter rng, Shape shape, Flowering flowers)
        {
            var probe = new Tile { shape = shape };
            for (int side = 0; side < 4; side++)
            {
                var step = Maze.Step(side);
                var outward = new Vector3(step.x, 0, step.z);
                var across = Cross(up, outward);
                if (!Maze.Opens(probe, side))
                    Verge(leaves, herbs, rng, (outward - across) * Lane, (outward + across) * Lane, -outward, flowers);
                else
                    for (int s = -1; s <= 1; s += 2)
                        Verge(leaves, herbs, rng, across * (s * Lane) + outward * Lane,
                            across * (s * Lane) + outward * Edge, across * -s, flowers);
                int next = (side + 1) & 3;
                if (Maze.Opens(probe, side) || Maze.Opens(probe, next)) continue;
                var after = Maze.Step(next);
                var corner = (outward + new Vector3(after.x, 0, after.z)) * Lane;
                Nook(leaves, herbs, rng, corner, -corner.normalized);
            }
        }

        // Ferns, grass, flowers and fallen leaves along one stretch of wall foot, in loose groups
        // with gaps between them, never in step.
        static void Verge(TreeMesh leaves, Batch herbs, Scatter rng, Vector3 from, Vector3 to, Vector3 into,
            Flowering flowers)
        {
            float length = Distance(from, to);
            var along = (to - from) / length;
            for (float t = rng.Range(.05f, .8f); t < length; t += rng.Range(.4f, 1.4f))
            {
                if (rng.Roll < .3f) continue;
                var root = from + along * t + into * (.04f + .36f * rng.Roll * rng.Roll) + down * .04f;
                // A treasure floats over the middle of the tile.
                if (root.x * root.x + root.z * root.z < 1.25f * 1.25f) continue;
                float pick = rng.Roll;
                if (pick < .34f) Fern(leaves, rng, root, into, rng.Range(.38f, .7f));
                else if (pick < .7f) Tuft(herbs, rng, root, rng.Range(.22f, .44f));
                else if (pick < .85f) Posies(herbs, rng, root, rng.Range(.2f, .34f));
                else Litter(herbs, rng, root + up * .02f);
                if (rng.Roll < .35f)
                    Tuft(herbs, rng, root + along * rng.Range(-.3f, .3f) + into * rng.Range(-.03f, .1f), rng.Range(.15f, .28f));
            }
            // Petals drop from a flowering hedge, and a few are still on their way down.
            int petals = RoundToInt(length * flowers.chance * 9);
            for (int i = 0; i < petals; i++)
            {
                var p = from + along * rng.Range(0, length) + into * (.02f + .5f * rng.Roll * rng.Roll) + up * .02f;
                var axis = rng.Circle(rng.Range(.03f, .06f));
                leaves.Petal(p, axis, Cross(up, axis) * .71f, flowers.Pick(rng), i % 5 == 4 ? rng.Range(1.5f, 2.3f) : 0);
            }
        }

        // Leaves and plants pile up where two walls meet.
        static void Nook(TreeMesh leaves, Batch herbs, Scatter rng, Vector3 corner, Vector3 into)
        {
            var root = corner + into * .25f + down * .04f;
            Fern(leaves, rng, root, into, rng.Range(.6f, .8f));
            Litter(herbs, rng, corner + into * .42f - up * .02f);
            Tuft(herbs, rng, root + Cross(up, into) * rng.Range(-.3f, .3f) + into * .15f, rng.Range(.3f, .42f));
        }

        // A young fern at the foot of a wall leans its fronds out of the shade.
        static void Fern(TreeMesh leaves, Scatter rng, Vector3 root, Vector3 into, float size)
        {
            var across = Cross(up, into);
            var green = Color.Lerp(C(0x49872f), C(0x96ae33), rng.Roll);
            int count = 4 + rng.Index(3);
            for (int i = 0; i < count; i++)
            {
                var axis = (into * rng.Range(.2f, 1) + across * rng.Range(-1.3f, 1.3f)).normalized;
                float length = size * rng.Range(.75f, 1.15f);
                var tip = length * (axis * .66f + up * rng.Range(.25f, .75f));
                leaves.Fan(Spray.Fern, root, tip, Cross(up, axis) * (length * .74f), up,
                    Color.Lerp(green, Lime, rng.Range(.05f, .45f)), .176f * length, .41f);
            }
        }

        // A tuft of grass. Long blades bend in the wind and part around a hunter; short ones
        // fill its foot. Alpha is how far each point may bend.
        static void Tuft(Batch b, Scatter rng, Vector3 root, float size)
        {
            var tint = Color.Lerp(C(0x307446), C(0xaccd49), rng.Range(.15f, .85f));
            float start = rng.Roll * Batch.Tau, bend = size * 1.7f;
            for (int i = 0; i < 7; i++)
            {
                float a = start + 2.4f * i;
                var dir = new Vector3(Cos(a), 0, Sin(a));
                var edge = Cross(up, dir) * (size * rng.Range(.05f, .09f));
                var foot = root + dir * (size * rng.Range(.02f, .35f));
                var reach = size * (dir * rng.Range(.2f, .8f) + up * (i < 3 ? rng.Range(.85f, 1.2f) : rng.Range(.5f, .8f)));
                var n = (up - dir * .6f).normalized;
                var blade = Dye(tint, rng.Range(.85f, 1.12f));
                var elbow = foot + reach * .5f + up * (.06f * size);
                int k = b.Vertex(foot - edge, n, Tip(Dye(blade, .45f), 0));
                b.Vertex(foot + edge, n, Tip(Dye(blade, .6f), 0));
                b.Vertex(elbow - edge * .6f, n, Tip(blade, bend * .45f));
                b.Vertex(elbow + edge * .6f, n, Tip(Dye(blade, 1.06f), bend * .45f));
                b.Vertex(foot + reach, up, Tip(Color.Lerp(blade, C(0xf3e46a), .2f), bend));
                b.Quad(k, k + 1, k + 3, k + 2);
                b.Tri(k + 2, k + 3, k + 4);
            }
        }

        // Two to four small flowers of one colour on thin stems.
        static void Posies(Batch b, Scatter rng, Vector3 root, float height)
        {
            float hue = rng.Roll, phase = rng.Roll * Batch.Tau;
            var petal = C(hue < .3f ? 0xb9a8ff : hue < .65f ? 0xffbe30 : 0xfff5d8);
            int count = 2 + rng.Index(3);
            for (int i = 0; i < count; i++)
            {
                var foot = root + rng.Circle(.05f + .06f * i);
                var tilt = rng.Circle(rng.Range(.08f, .4f));
                var axis = (up + tilt).normalized;
                float h = height * rng.Range(.65f, 1), bend = h * 1.9f, size = rng.Range(.05f, .08f);
                var head = foot + (up + tilt * .5f) * h;
                b.Rod(foot, head, .011f, .005f, Tip(C(0x447333), 0), Tip(C(0xb1c847), bend), 3);
                var turn = Quaternion.FromToRotation(up, axis);
                int heart = b.Vertex(head + axis * (.15f * size), axis, Tip(C(0xff9a2a), bend));
                for (int j = 0; j < 5; j++)
                {
                    float angle = phase + j * Batch.Tau / 5;
                    var dir = turn * new Vector3(Cos(angle), 0, Sin(angle));
                    var side = Cross(axis, dir);
                    int k = b.Vertex(head + size * (dir * .75f + side * .38f), axis, Tip(petal, bend));
                    b.Vertex(head + size * (dir * 1.05f + axis * .12f), axis, Tip(Dye(petal, 1.1f), bend));
                    b.Vertex(head + size * (dir * .75f - side * .38f), axis, Tip(petal, bend));
                    b.Tri(heart, k, k + 1);
                    b.Tri(heart, k + 1, k + 2);
                }
            }
        }

        // Fallen leaves drift into a low heap against the wall. Its foot is below the ground,
        // which is not quite level from one tile place to the next.
        static void Litter(Batch b, Scatter rng, Vector3 at)
        {
            int count = 4 + rng.Index(5);
            for (int i = 0; i < count; i++)
            {
                float r = rng.Range(0, .2f), size = rng.Range(.07f, .14f);
                var p = at + rng.Circle(r) + up * (.05f * (1 - r / .2f));
                var n = (up + rng.Circle(.45f)).normalized;
                var along = rng.Circle(size);
                along -= n * Dot(along, n);
                var side = Cross(n, along).normalized * (size * rng.Range(.28f, .42f));
                var tint = C(Dry[rng.Index(Dry.Length)]);
                int k = b.Vertex(p - along * .5f, n, Tip(Dye(tint, .7f), 0));
                b.Vertex(p - side, n, Tip(Dye(tint, .85f), 0));
                b.Vertex(p + n * (.15f * size), n, Tip(tint, 0));
                b.Vertex(p + side, n, Tip(Dye(tint, .92f), 0));
                b.Vertex(p + along * .5f + n * (.1f * size), n, Tip(Dye(tint, 1.08f), 0));
                b.Tri(k, k + 1, k + 2);
                b.Tri(k, k + 2, k + 3);
                b.Tri(k + 1, k + 4, k + 2);
                b.Tri(k + 2, k + 4, k + 3);
            }
        }

        // About one post in eight carries a tree. It grows up through the bank.
        void Tree(Transform pivot, Scatter rng, MazeView.Wall post, int seed)
        {
            float radius = rng.Range(.34f, .47f);
            var kind = rng.Roll < .2f ? ObstacleKind.Blossom : ObstacleKind.Tree;
            Woodland.Plant(pivot, paint, bark, canopy, new Obstacle(kind, Nursery, radius), seed,
                out var trunk, out var crown, out var foot);
            var at = new Vector3(post.centre.x, 0, post.centre.z);
            trunk.localPosition = crown.localPosition = at - foot;
            fades.Add(new MazeView.Fade
            {
                pivot = pivot, local = at, radius = radius,
                trunk = trunk.GetComponent<Renderer>(), leaves = crown.GetComponent<Renderer>()
            });
        }

        // A fairy ring of toadstools against the foot of a wall, its far side tucked into the bank.
        static void FairyRing(Batch b, Scatter rng, MazeView.Wall wall, float u)
        {
            var across = Cross(up, wall.inward);
            var middle = wall.centre + wall.inward * .9f + across * u + down * .03f;
            const int count = 9;
            float turn = rng.Roll * Batch.Tau;
            for (int i = 0; i < count; i++)
            {
                float a = turn + (i + rng.Range(-.2f, .2f)) * Batch.Tau / count;
                var at = middle + (wall.inward * Cos(a) + across * Sin(a)) * rng.Range(.36f, .44f);
                Leaves.Mushroom(b, at, rng.Range(.24f, .36f), i % 3 == 0 ? C(0xf78521) : C(0xe54826));
            }
            Leaves.Mushroom(b, middle, .5f, C(0xe54826));
        }

        // A bed of big flowers at the foot of a wall, with one scarlet heliconia among them.
        static void Bed(Batch b, Scatter rng, MazeView.Wall wall, float u)
        {
            var across = Cross(up, wall.inward);
            var line = wall.centre + wall.inward * .8f + down * .03f;
            for (int i = 0; i < 4; i++)
            {
                var root = line + across * (u + (i - 1.5f) * .55f + rng.Range(-.12f, .12f)) + wall.inward * rng.Range(.05f, .2f);
                var green = Color.Lerp(C(0x307446), C(0xaccd49), rng.Range(.3f, .8f));
                if (i == 2) Leaves.Heliconia(b, rng, root, rng.Range(.8f, .95f), green);
                else Leaves.Flowers(b, rng, root, rng.Range(.8f, 1), green);
            }
        }

        // A lantern hangs from a crook planted in the hedge, out over the foot of the wall.
        static void Lantern(Batch b, MazeView.Wall wall, float u)
        {
            var into = wall.inward;
            Color wood = C(0x6b4528), iron = C(0x3a3135), glass = C(0xffd36e);
            var foot = wall.centre + Cross(up, into) * u + into * .15f + up * (Top - .75f);
            var top = foot + up * 1.1f;
            b.Rod(foot, top, .05f, .04f, Dye(wood, .8f), wood, 6);
            // The crook bends over in a quarter circle, then runs level out over the path.
            var bend = top + into * .3f;
            var last = top;
            for (int i = 1; i <= 4; i++)
            {
                float a = i * PI / 8;
                var p = bend - into * (.3f * Cos(a)) + up * (.3f * Sin(a));
                b.Rod(last, p, .04f, .04f, wood, wood, 6);
                last = p;
            }
            var hook = last + into * .6f;
            b.Rod(last, hook, .04f, .03f, wood, wood, 6);
            b.Puff(hook, one * .045f, wood, 6, 3);
            var lamp = hook - up * .42f;
            b.Rod(hook, lamp + up * .3f, .009f, .009f, iron, iron, 4);
            b.Puff(lamp + up * .33f, one * .026f, iron, 6, 3);
            b.Rod(lamp + up * .18f, lamp + up * .31f, .145f, .02f, iron, Dye(iron, 1.3f), 8, true);
            b.Rod(lamp - up * .12f, lamp + up * .18f, .095f, .105f, Dye(glass, .9f), glass, 8);
            b.Rod(lamp - up * .16f, lamp - up * .12f, .12f, .12f, iron, iron, 8, true);
            for (int i = 0; i < 4; i++)
            {
                float a = (i + .5f) * PI / 2;
                var corner = new Vector3(Cos(a), 0, Sin(a)) * .11f;
                b.Rod(lamp + corner - up * .12f, lamp + corner + up * .18f, .012f, .012f, iron, iron, 4);
            }
        }

        // A nest of twigs in a hollow of the hedge, three blue eggs, and a robin keeping watch.
        static void Nest(Batch b, Scatter rng, MazeView.Wall wall, float u)
        {
            var into = wall.inward;
            var across = Cross(up, into);
            var at = wall.centre + across * u + into * .1f + up * (Top - .34f);
            b.Puff(at - up * .1f, new Vector3(.38f, .15f, .38f), C(0x6c8a35), 10, 5, .15f);
            b.Puff(at + up * .03f, new Vector3(.24f, .08f, .24f), C(0x6e4a2c), 10, 4);
            b.Ring(at + up * .09f, up, .23f, .065f, C(0x8c6239), 14, 5);
            b.Ring(at + up * .14f, up, .21f, .045f, C(0xa8794a), 14, 5);
            for (int i = 0; i < 8; i++)
            {
                var dir = rng.Circle(1);
                var from = at + dir * .2f + up * rng.Range(.07f, .16f);
                b.Rod(from, from + (dir + rng.Circle(.6f)) * rng.Range(.09f, .16f) + up * rng.Range(-.02f, .05f),
                    .011f, .006f, C(0x7a5232), C(0xa98257), 3);
            }
            for (int i = 0; i < 3; i++)
                b.Puff(at + up * .14f - into * .05f + Quaternion.Euler(0, 120 * i + 60, 0) * (into * .07f), new Vector3(.05f, .066f, .05f),
                    C(0xa6dced), 8, 5, 0, -.12f, Quaternion.Euler(rng.Range(-30f, 30f), 0, rng.Range(-30f, 30f)));
            // The robin perches on the near rim, where the hedge does not hide it, and faces the path.
            var face = Quaternion.LookRotation(into);
            Color brown = C(0x8a5d3b), breast = C(0xf2793a);
            var body = at + into * .19f + across * .05f + up * .27f;
            b.Puff(body, new Vector3(.1f, .095f, .125f), brown, 10, 6, 0, 0, face);
            b.Puff(body + into * .055f - up * .015f, new Vector3(.078f, .072f, .062f), breast, 9, 5, 0, 0, face);
            b.Puff(body - into * .15f + up * .04f, new Vector3(.045f, .022f, .095f), Dye(brown, .75f), 7, 3, 0, 0,
                face * Quaternion.Euler(-20, 0, 0));
            var head = body + into * .085f + up * .105f;
            b.Puff(head, one * .072f, brown, 9, 6);
            b.Puff(head + into * .03f - up * .025f, new Vector3(.056f, .044f, .038f), breast, 8, 4, 0, 0, face);
            b.Rod(head + into * .062f, head + into * .125f - up * .01f, .021f, .002f, C(0xe9a23b), C(0xf7c55a), 5);
            for (int s = -1; s <= 1; s += 2)
                b.Puff(head + into * .052f + across * (s * .038f) + up * .02f, one * .015f, C(0x1d1820), 6, 3);
        }

        // Beyond the board: bushes along the lip, a deep ring of trees, two landmarks and far hills.
        public void Rim(Transform parent)
        {
            var rng = new Scatter(5531);
            var north = new Vector3(rng.Range(-1.5f, 1.5f), 0, 40.5f);
            var east = new Vector3(40.5f, 0, rng.Range(-1.5f, 1.5f));
            Lip(parent, rng);
            Woods(parent, rng, north, east);
            Stand(parent, new Obstacle(ObstacleKind.Blossom, Nursery, 2.35f), 7790, north, false);
            Spire(parent, rng, east);
            Hills(parent, rng);
        }

        // The lowest the land beyond the board can stand at a point. Within two metres of the
        // board it dips where an edge tile's path comes out, and no path is nearer than the edge.
        static float Land(float x, float z)
        {
            float beyond = Max(Abs(x), Abs(z)) - Maze.Half;
            float depth = beyond > 1.9f ? 3 : beyond + MazeLand.Wander(x, z);
            return MazeLand.Ground(new Point(x, z)) + MazeLand.Lift(Realm.Forest, depth, x, z);
        }

        // A point on the square `reach` from the centre: s runs from one corner of a side (-1)
        // to the next (1), clockwise.
        static Vector3 Around(int side, float s, float reach)
        {
            var step = Maze.Step(side);
            var outward = new Vector3(step.x, 0, step.z);
            return (outward + Cross(up, outward) * s) * reach;
        }

        // The edge of the board is a hedge too: bushes along the inner lip of the rim and a looser
        // row among the feet of the trees. One mesh to a side, so the ones behind are culled.
        void Lip(Transform parent, Scatter rng)
        {
            for (int side = 0; side < 4; side++)
            {
                var leaves = new TreeMesh();
                var flowers = new Flowering(rng);
                for (float t = rng.Roll; t < 62; t += rng.Range(.95f, 1.45f))
                {
                    if (rng.Roll < .08f) flowers = new Flowering(rng);
                    Bush(leaves, rng, Around(side, t / 31 - 1, rng.Range(30.9f, 31.5f)), rng.Range(.72f, 1.05f), flowers);
                }
                for (float t = rng.Range(0, 4); t < 68; t += rng.Range(2.6f, 5.5f))
                    Bush(leaves, rng, Around(side, t / 34 - 1, rng.Range(32.6f, 35.5f)), rng.Range(.85f, 1.25f), flowers);
                leaves.Draw(parent, paint, "Rim hedge", canopy);
            }
        }

        static void Bush(TreeMesh leaves, Scatter rng, Vector3 at, float size, Flowering flowers)
        {
            at.y = Land(at.x, at.z) - .3f + .45f * size + rng.Range(-.04f, .06f);
            Clump(leaves, rng, at, size, flowers);
        }

        // A deep, uneven ring of big trees in two loose rows, with sky between the crowns.
        void Woods(Transform parent, Scatter rng, Vector3 north, Vector3 east)
        {
            const int slots = 48;
            for (int i = 0; i < slots; i++)
            {
                float u = (i + rng.Range(-.3f, .3f)) * 4 / slots;
                int side = FloorToInt(u);
                bool near = rng.Roll < .5f;
                // The near row keeps its roots clear of the dip where a path meets the rim.
                float reach = near ? rng.Range(32.8f, 35.5f) : rng.Range(36, 43);
                float radius = near ? rng.Range(.55f, .72f) : rng.Range(.62f, 1.05f);
                var kind = rng.Roll < .17f ? ObstacleKind.Blossom : ObstacleKind.Tree;
                var at = Around(side & 3, (u - side) * 2 - 1, reach);
                // The landmarks stand alone.
                if (Distance(at, north) < 7.5f || Distance(at, east) < 6.5f) continue;
                Stand(parent, new Obstacle(kind, Nursery, radius), 7600 + i, at, reach < 37);
            }
        }

        // A tree on the rim stands at the lowest point around its foot, so no root floats over the slope.
        void Stand(Transform parent, Obstacle o, int seed, Vector3 at, bool fade)
        {
            float low = Land(at.x, at.z), reach = 1.6f * o.radius;
            for (int k = 0; k < 8; k++)
            {
                float a = k * Batch.Tau / 8;
                low = Min(low, Land(at.x + reach * Cos(a), at.z + reach * Sin(a)));
            }
            at.y = low - .05f;
            Woodland.Plant(parent, paint, bark, canopy, o, seed, out var trunk, out var crown, out var foot);
            trunk.position = crown.position = at - foot;
            if (fade)
                fades.Add(new MazeView.Fade
                {
                    pivot = trunk, local = foot, radius = o.radius,
                    trunk = trunk.GetComponent<Renderer>(), leaves = crown.GetComponent<Renderer>()
                });
        }

        // A tall needle of mossy rock beyond the east side with a small tree on its head, so east
        // never looks like north.
        void Spire(Transform parent, Scatter rng, Vector3 at)
        {
            var rock = new Batch();
            var leaves = new TreeMesh();
            var flowers = new Flowering(rng);
            var drift = rng.Circle(.16f);
            var summit = at;
            float y = Land(at.x, at.z) - .5f, width = 3.1f;
            const int tiers = 7;
            for (int i = 0; i < tiers; i++)
            {
                float t = i / (tiers - 1f), height = Lerp(2.5f, 1.6f, t);
                var middle = new Vector3(at.x, y + height * .5f, at.z);
                // Warmth, moss, brightness and dryness, as the Fieldstone shader reads them.
                var tint = new Color(rng.Range(.3f, .75f), Lerp(.2f, .7f, t), rng.Range(.62f, .95f), 1);
                rock.Puff(middle, new Vector3(width, height * .64f, width * rng.Range(.8f, .94f)), tint, 14, 7, .2f, -.12f,
                    Quaternion.Euler(rng.Range(-4f, 4f), rng.Range(0, 360f), rng.Range(-4f, 4f)));
                // Bushes cling to the ledges.
                if (i % 2 == 1)
                    for (int k = 0; k < 2; k++)
                        Clump(leaves, rng, middle + rng.Circle(width * .8f) + up * (height * .42f), rng.Range(.75f, 1.1f), flowers);
                summit = middle + up * (height * .52f);
                y += height * .8f;
                width *= rng.Range(.8f, .86f);
                at += drift + rng.Circle(.12f);
            }
            rock.Draw(paint, parent, "Rock spire", paint.Material("Fieldstone"));
            leaves.Draw(parent, paint, "Spire bushes", canopy);
            Woodland.Plant(parent, paint, bark, canopy, new Obstacle(ObstacleKind.Tree, Nursery, .46f), 7795,
                out var trunk, out var crown, out var foot);
            trunk.position = crown.position = summit - up * .2f - foot;
        }

        // Far hills close the view all round. The haze turns them blue.
        void Hills(Transform parent, Scatter rng)
        {
            var b = new Batch();
            const int count = 11;
            float turn = rng.Roll * Batch.Tau;
            for (int i = 0; i < count; i++)
            {
                float a = turn + (i + rng.Range(-.22f, .22f)) * Batch.Tau / count;
                var dir = new Vector3(Sin(a), 0, Cos(a));
                var size = new Vector3(rng.Range(16, 25), rng.Range(9, 16), rng.Range(10, 15));
                b.Puff(dir * rng.Range(62, 88) - up * (.2f * size.y), size, Color.Lerp(C(0x234b37), C(0x3c6a3d), rng.Roll),
                    18, 8, .07f, -.06f, Quaternion.LookRotation(dir));
            }
            b.Draw(paint, parent, "Far hills", paint.Material("Storybook"), false);
        }
    }
}
