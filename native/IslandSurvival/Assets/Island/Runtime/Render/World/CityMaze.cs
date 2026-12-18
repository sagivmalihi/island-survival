using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;
using Spray = Island.World.TreeMesh.Spray;

namespace Island.World
{
    // The city maze: the lanes of the old quarter.
    public sealed partial class CityView
    {
        static readonly int[] Awnings = { 0x277d77, 0xc85937, 0xd9a93a, 0x3f6fb5, 0x9c4f8f };
        static readonly int[] Blooms = { 0xe8403a, 0xff6fa8, 0xd8338a, 0xfff1e0, 0xffcf3f, 0xff8a3a };
        static readonly int[] Linen = { 0xf4f1e8, 0xe2493b, 0xf6c94a, 0x4c8ed8, 0x6dbb6a, 0xf59bc0 };
        static readonly int[] Domes = { 0xf3ecdd, 0x4f8fd6, 0x8fd0c8 };
        static readonly Color Clay = C(0xbd6440), Soil = C(0x4b3526, Timber), Pool = C(0x3d8c96, Glass);
        static readonly Color Vine = C(0x667538), Canvas = C(0xf6dfa9, Cloth);
        // In a tile's own frame: the wall line nearest the middle, and the middle of a wall piece.
        const float Inner = Maze.Lane, Mid = Maze.Tile * .5f - Maze.Wall * .5f;
        // Half the width of the gap kept in the north and east rows for a landmark.
        const float Keep = 3.4f;
        Material bark;

        internal CityView(Transform parent, Paint paint)
        {
            this.paint = paint;
            root = Group(parent, "The old quarter");
            architecture = paint.Material("CityFacade");
            canopy = paint.Material("Canopy");
            canopy.SetTexture("_Branches", Paint.Load<Texture2D>("BranchAtlas"));
            understory = paint.Material("Understory");
            Skyline();
        }

        static float Eave => MazeLand.Top(Realm.City);

        internal void MazeTile(Transform pivot, Tile tile, List<MazeView.Fade> fades)
        {
            var (fronts, greenery, weeds, trunk, crown, foot) = Lane(tile);
            fronts.Draw(paint, pivot, "Lane houses", architecture);
            if (!greenery.Empty) greenery.Draw(pivot, paint, "Lane gardens", canopy);
            if (weeds.HasFaces)
                weeds.Draw(paint, pivot, "Lane weeds", understory, false).gameObject.layer = Meadow.DetailLayer;
            if (trunk == null) return;
            // The crown opens at the height of the lens, so it steps aside like the forest's trees.
            fades.Add(new MazeView.Fade
            {
                pivot = pivot,
                local = foot,
                radius = .22f,
                trunk = trunk.Draw(pivot, paint, "Courtyard tree", Bark()).GetComponent<Renderer>(),
                leaves = crown.Draw(pivot, paint, "Courtyard crown", canopy).GetComponent<Renderer>()
            });
        }

        Material Bark()
        {
            if (bark == null) bark = paint.Material("Bark");
            return bark;
        }

        // Everything a tile carries, in its own frame before it is turned. The walls themselves
        // run on across tiles, so this only adds to them: fronts, roof gardens, things overhead.
        (Batch, TreeMesh, Batch, TreeMesh, TreeMesh, Vector3) Lane(Tile tile)
        {
            var rng = new Scatter(6113 + tile.id * 97);
            var b = new Batch();
            var ivy = new TreeMesh();
            var weeds = new Batch();
            var walls = MazeView.Pieces(tile.shape);
            var shape = new Tile { shape = tile.shape };
            // What crosses the lane is chosen first, so an awning never meets a garland. A tile
            // keeps its treasure until someone takes it, so the air over the middle of a tile
            // that carries one stays free of awnings and branches.
            bool free = tile.loot == Loot.None;
            int span = tile.shape == Shape.Straight && rng.Roll < .55f ? 1 + rng.Index(2) : 0;
            int awning = free && span == 0 && rng.Roll < .5f ? 4 + rng.Index(walls.Count - 4) : -1;
            int tree = free && rng.Roll < .22f ? rng.Index(4) : -1;
            for (int i = 0; i < walls.Count; i++)
            {
                if (walls[i].post) Post(b, ivy, weeds, rng, walls[i], shape, i == tree);
                else Side(b, ivy, weeds, rng, walls[i], i == awning, span != 0);
            }
            if (span == 1) Lights(b, rng);
            if (span == 2) Washing(b, rng);
            TreeMesh trunk = null, crown = null;
            Vector3 foot = default;
            if (tree >= 0)
            {
                trunk = new TreeMesh();
                crown = new TreeMesh();
                foot = walls[tree].centre;
                StreetTree(trunk, crown, new Obstacle(ObstacleKind.Tree, new Point(foot.x, foot.z), .22f), rng, rng.Roll < .5f);
            }
            return (b, ivy, weeds, trunk, crown, foot);
        }

        // A corner post shows a wall to each open side beside it. Its roof is one quarter of
        // the block where four posts meet.
        static void Post(Batch b, TreeMesh ivy, Batch weeds, Scatter rng, MazeView.Wall wall, Tile shape, bool tree)
        {
            float sx = Mathf.Sign(wall.centre.x), sz = Mathf.Sign(wall.centre.z);
            if (Maze.Opens(shape, sz > 0 ? Maze.North : Maze.South))
                PostFace(new Front(b, new Vector3(sx * Inner, 0, sz * Mid), new Vector3(-sx, 0, 0)), ivy, weeds, rng);
            if (Maze.Opens(shape, sx > 0 ? Maze.East : Maze.West))
                PostFace(new Front(b, new Vector3(sx * Mid, 0, sz * Inner), new Vector3(0, 0, -sz)), ivy, weeds, rng);
            if (!tree) PostRoof(b, ivy, weeds, rng, wall.centre + up * Eave);
        }

        // 1.6 m of wall beside a lane stub. Things stay near its middle: the far end meets the
        // next tile, and the near end turns a corner into the middle of this one.
        static void PostFace(Front f, TreeMesh ivy, Batch weeds, Scatter rng)
        {
            float inner = Mathf.Sign(Dot(-f.origin, f.x));
            float pick = rng.Roll;
            if (pick < .14f) Lantern(f, 0, 2.05f);
            else if (pick < .24f) Downspout(new Front(f.b, f.origin - f.n * .1f, f.n), -inner * .45f, Eave, false);
            else if (pick < .32f) Niche(f, ivy, rng, 0);
            else if (pick < .44f) Pot(f.b, ivy, weeds, rng, f.P(-inner * .3f, 0, .2f), rng.Range(.14f, .18f), rng.Range(.3f, .45f), .45f);
            else if (pick < .52f) Bench(f, 0, rng);
            else if (pick < .58f) Spout(f, 0);
            else if (pick < .7f) Casement(f, ivy, rng, 0, C(Shutters[rng.Index(Shutters.Length)], Timber));
            if (rng.Roll < .3f) Creeper(f, ivy, rng, -inner * rng.Range(.35f, .6f), rng.Range(.8f, 1.6f));
            Weeds(f, weeds, rng, .7f, rng.Index(2));
        }

        static void PostRoof(Batch b, TreeMesh ivy, Batch weeds, Scatter rng, Vector3 c)
        {
            float pick = rng.Roll;
            if (pick < .08f) Dome(b, rng, c);
            else if (pick < .2f) Chimney(b, rng, c + rng.Circle(.18f), rng.Range(.8f, 1.25f));
            else if (pick < .46f) Pots(b, ivy, weeds, rng, c, rng.Circle(1), .25f, 2);
            else if (pick < .56f) Jar(b, rng, c + rng.Circle(.2f));
            else if (pick < .575f) Cat(b, rng, c + rng.Circle(.12f));
            else if (pick < .7f) Tuft(weeds, rng, c + rng.Circle(.4f), rng.Range(.2f, .34f));
        }

        // The house whose front closes one side of the lane, then its roof.
        static void Side(Batch b, TreeMesh ivy, Batch weeds, Scatter rng, MazeView.Wall wall, bool awning, bool spanned)
        {
            var f = new Front(b, wall.centre + wall.inward * (Maze.Wall * .5f), wall.inward);
            var frame = C(Shutters[rng.Index(Shutters.Length)], Timber);
            // One end keeps the sign or a pot, the other the ivy or the downspout.
            float end = rng.Roll < .5f ? -1 : 1;
            float kind = rng.Roll;
            if (kind < .4f)
            {
                ArcadeBay(f, 0, 2.5f, frame, true, rng);
                for (int s = -1; s <= 1; s += 2)
                    if (rng.Roll < .55f)
                        Pot(b, ivy, weeds, rng, f.P(1.13f * s, 0, .2f), rng.Range(.13f, .17f), rng.Range(.3f, .46f), .45f);
            }
            else if (kind < .68f)
            {
                ArcadeBay(f, 0, 2.5f, frame, false, rng);
                if (rng.Roll < .5f)
                    Pot(b, ivy, weeds, rng, f.P(1.12f * end, 0, .2f), rng.Range(.14f, .18f), rng.Range(.34f, .5f), .45f);
            }
            else
            {
                Window(f, 0, 0, frame, rng, false);
                if (rng.Roll < .6f) WindowBox(f, ivy, rng, 0, .64f, 1.1f, frame);
            }
            if (awning) Awning(f, 1.15f, Awnings[rng.Index(Awnings.Length)], rng);
            // The bracket stays under the cornice and the board hangs above a child's head.
            else if (!spanned && rng.Roll < .2f) Sign(f, 1.12f * end, 2.1f, frame, rng.Index(3));
            if (!awning && rng.Roll < .6f)
                Creeper(f, ivy, rng, -end * rng.Range(1.02f, 1.28f), rng.Range(.8f, 2.2f));
            else if (rng.Roll < .45f)
                Downspout(new Front(b, f.origin - f.n * .1f, f.n), -end * 1.27f, Eave, false);
            if (rng.Roll < .25f) Ledge(f, ivy, rng);
            Weeds(f, weeds, rng, 1.3f, 1 + rng.Index(2));
            SideRoof(new Front(b, wall.centre + up * Eave, wall.inward), ivy, weeds, rng);
        }

        // The roof over a closed side: 2.8 m along the lane and about 1.2 m deep between parapets.
        static void SideRoof(Front top, TreeMesh ivy, Batch weeds, Scatter rng)
        {
            float pick = rng.Roll;
            if (pick < .18f) Pergola(top, ivy, rng);
            else if (pick < .38f) Planter(top, ivy, weeds, rng);
            else if (pick < .47f) Hut(top, rng);
            else if (pick < .55f) RoofLine(top, rng);
            else if (pick < .8f)
                Pots(top.b, ivy, weeds, rng, top.P(rng.Range(-.25f, .25f), 0, rng.Range(-.2f, .2f)), top.x, rng.Range(.5f, .85f), 4);
            else
                for (int i = rng.Index(3); i > 0; i--)
                    Tuft(weeds, rng, top.P(rng.Range(-1.2f, 1.2f), 0, rng.Range(-.5f, .5f)), rng.Range(.18f, .32f));
        }

        // A Straight tile has its two houses face to face across the lane, at x = ±Inner.
        // Both spans stay clear of the light that stands over a treasure in the middle.
        static void Lights(Batch b, Scatter rng)
        {
            float side = rng.Roll < .5f ? -1 : 1;
            var a = new Vector3(-Inner + .03f, 2.78f, side * rng.Range(1.1f, 1.4f));
            var d = new Vector3(Inner - .03f, 2.72f, a.z + side * rng.Range(.4f, .6f));
            Garland(b, a, d, rng.Range(.16f, .26f));
            b.Puff(a, one * .035f, Iron, 5, 3);
            b.Puff(d, one * .035f, Iron, 5, 3);
            if (rng.Roll < .6f)
            {
                var e = new Vector3(-Inner + .03f, 2.76f, d.z + side * rng.Range(.4f, .6f));
                Garland(b, d, e, rng.Range(.16f, .26f));
                b.Puff(e, one * .035f, Iron, 5, 3);
            }
        }

        static void Washing(Batch b, Scatter rng)
        {
            float z = (rng.Roll < .5f ? -1 : 1) * rng.Range(1.15f, 1.6f);
            Line(b, new Vector3(-Inner + .03f, 2.8f, z), new Vector3(Inner - .03f, 2.76f, z + rng.Range(-.2f, .2f)), .12f, rng);
        }

        // Towels and shirts on a sagging line, drawn on both sides so they read from either way.
        static void Line(Batch b, Vector3 a, Vector3 d, float slack, Scatter rng)
        {
            Cable(b, a, d, slack, .009f, C(0xeee3c8, Timber));
            var along = d - a;
            float length = along.magnitude;
            var x = along / length;
            var n = Cross(x, up);
            Vector3 On(float t) => a + along * t - up * (4 * slack * t * (1 - t));
            for (float t = rng.Range(.05f, .12f); ;)
            {
                float w = rng.Range(.2f, .42f), h = rng.Range(.28f, .58f);
                float end = t + w / length;
                if (end > .95f) break;
                Vector3 p = On(t), q = On(end);
                var color = C(Linen[rng.Index(Linen.Length)], Cloth);
                var drop = n * rng.Range(-.1f, .1f) - up * h;
                b.Face(p, q, q + drop, p + drop, color);
                b.Face(q, p, p + drop, q + drop, Dye(color, .86f));
                if (h < .42f && rng.Roll < .55f)
                {
                    // Sleeves make it a shirt.
                    var sleeve = x * .13f;
                    var hem = drop * .35f;
                    b.Face(p - sleeve * .7f, p, p + hem, p - sleeve + hem * .8f, color);
                    b.Face(p, p - sleeve * .7f, p - sleeve + hem * .8f, p + hem, Dye(color, .86f));
                    b.Face(q, q + sleeve * .7f, q + sleeve + hem * .8f, q + hem, color);
                    b.Face(q + sleeve * .7f, q, q + hem, q + sleeve + hem * .8f, Dye(color, .86f));
                }
                t = end + rng.Range(.03f, .09f);
            }
        }

        // A terracotta pot and what grows in it. The foot is sunk a little, so a pot never
        // floats where the paving dips. In a lane the plant grows up rather than out.
        static void Pot(Batch b, TreeMesh ivy, Batch weeds, Scatter rng, Vector3 at, float r, float h, float spread = 1)
        {
            var clay = Dye(Clay, rng.Range(.82f, 1.12f));
            b.Rod(at - up * .06f, at + up * h, r * .74f, r, Dye(clay, .78f), clay, 10);
            b.Ring(at + up * h, up, r * .96f, r * .12f, Dye(clay, 1.06f), 10, 4);
            var top = at + up * (h - .02f);
            b.Puff(top, new Vector3(r * .9f, r * .1f, r * .9f), Soil, 8, 2);
            if (rng.Roll < .3f) Tuft(weeds, rng, top, r * (1 + spread * 1.2f));
            else Bush(ivy, rng, top, r * 2.1f, rng.Roll < .55f, C(Blooms[rng.Index(Blooms.Length)]), spread);
        }

        static void Pots(Batch b, TreeMesh ivy, Batch weeds, Scatter rng, Vector3 c, Vector3 axis, float spread, int most)
        {
            int count = 1 + rng.Index(most);
            var aside = Cross(up, axis);
            for (int i = 0; i < count; i++)
            {
                float t = count == 1 ? 0 : spread * (2f * i / (count - 1) - 1);
                float r = rng.Range(.13f, .23f);
                var at = c + axis * (t + rng.Range(-.05f, .05f)) + aside * rng.Range(-.1f, .1f);
                Pot(b, ivy, weeds, rng, at, r, r * rng.Range(1.3f, 2.2f));
            }
        }

        // Leaves fanned around a stem, with flowers on some. `spread` below 1 keeps them upright.
        static void Bush(TreeMesh ivy, Scatter rng, Vector3 at, float size, bool bloom, Color flower, float spread = 1)
        {
            int leaves = 5 + rng.Index(3);
            float turn = rng.Range(0, Batch.Tau);
            for (int i = 0; i < leaves; i++)
            {
                var dir = Radial(turn + i * 2.4f);
                var across = Cross(up, dir);
                float reach = size * spread * rng.Range(.8f, 1.3f);
                ivy.Fan(i % 3 == 0 ? Spray.Fern : Spray.Laurel, at, dir * reach + up * (size * rng.Range(.4f, 1.1f)),
                    across * (reach * .8f), (dir + up).normalized, Leaf(rng), size * .15f);
                if (bloom && i % 2 == 0)
                    ivy.Fan(Spray.Blossom, at + up * (size * .2f), dir * (reach * .6f) + up * (size * rng.Range(.8f, 1.2f)),
                        across * (reach * .7f), (dir + up * 1.5f).normalized, Dye(flower, rng.Range(.86f, 1.12f)), size * .1f, .6f);
            }
        }

        // Ivy that roots on the roof, climbs over the parapet and falls down the front.
        static void Creeper(Front f, TreeMesh ivy, Scatter rng, float u, float drop)
        {
            Bar(f.b, f.P(u - .1f, Eave, -.35f), f.P(u - .05f, Eave + .38f, -.08f), .03f, Vine, 4);
            Bar(f.b, f.P(u - .05f, Eave + .38f, -.08f), f.P(u, 3.05f, .12f), .028f, Vine, 4);
            Drape(f, ivy, rng, u, 3.05f, .12f, drop, rng.Roll < .4f);
        }

        // Small pots along the top of a parapet, their flowers spilling toward the lane.
        static void Ledge(Front f, TreeMesh ivy, Scatter rng)
        {
            int count = 2 + rng.Index(3);
            float u = rng.Range(-1.15f, -.6f);
            var flower = C(Blooms[rng.Index(Blooms.Length)]);
            for (int i = 0; i < count && u < 1.2f; i++, u += rng.Range(.42f, .6f))
            {
                var at = f.P(u, Eave + .33f, -.1f);
                var clay = Dye(Clay, rng.Range(.85f, 1.1f));
                f.b.Rod(at - up * .02f, at + up * .17f, .065f, .09f, Dye(clay, .8f), clay, 8);
                f.b.Puff(at + up * .16f, new Vector3(.08f, .015f, .08f), Soil, 6, 2);
                for (int k = 0; k < 3; k++)
                {
                    var dir = (f.n * 1.2f + f.x * rng.Range(-.8f, .8f)).normalized;
                    ivy.Fan(Spray.Laurel, at + up * .16f, dir * .28f + up * rng.Range(-.12f, .15f), Cross(up, dir) * .22f,
                        (dir + up).normalized, Leaf(rng), .04f);
                }
                ivy.Fan(Spray.Blossom, at + up * .18f, f.n * .22f - up * .1f + f.x * rng.Range(-.1f, .1f), f.x * .26f,
                    (f.n + up).normalized, Dye(flower, rng.Range(.88f, 1.1f)), .05f, .6f);
            }
        }

        static void WindowBox(Front f, TreeMesh ivy, Scatter rng, float u, float y, float width, Color frame)
        {
            f.Box(u, y, .17f, width, .18f, .16f, frame);
            var flower = C(Blooms[rng.Index(Blooms.Length)]);
            int count = Max(3, RoundToInt(width / .2f));
            for (int i = 0; i < count; i++)
            {
                var p = f.P(u + width * ((i + .5f) / count - .5f), y + .08f, .16f);
                var dir = (f.n * rng.Range(.4f, .8f) + f.x * rng.Range(-.6f, .6f) + up * rng.Range(-.2f, .6f)).normalized;
                ivy.Fan(Spray.Laurel, p, dir * .22f, Cross(up, dir).normalized * .18f, (f.n + up).normalized, Leaf(rng), .03f);
                if (i % 2 == 0)
                    ivy.Fan(Spray.Blossom, p + up * .03f, (f.n * .4f + up) * .2f, f.x * .2f, (f.n + up).normalized,
                        Dye(flower, rng.Range(.85f, 1.1f)), .03f, .5f);
            }
        }

        // Grass gathers at the foot of a wall. Tufts start below the paving, which is not quite level.
        static void Weeds(Front f, Batch weeds, Scatter rng, float reach, int count)
        {
            for (int i = 0; i < count; i++)
                Tuft(weeds, rng, f.P(rng.Range(-reach, reach), -.05f, rng.Range(.03f, .1f)), rng.Range(.14f, .3f));
        }

        // A wall lantern on an iron arm. Its glass glows like the lamps of the garlands.
        static void Lantern(Front f, float u, float y)
        {
            f.Box(u, y + .2f, .025f, .12f, .32f, .05f, Iron);
            var arm = f.P(u, y + .3f, .34f);
            Bar(f.b, f.P(u, y + .3f, .03f), arm, .02f, Iron, 4);
            Bar(f.b, f.P(u, y + .08f, .03f), f.P(u, y + .3f, .22f), .015f, Iron, 4);
            var hook = arm - up * .06f;
            Bar(f.b, arm, hook, .012f, Iron, 4);
            f.b.Rod(hook - up * .02f, hook - up * .09f, .03f, .11f, Coal, Coal, 6);
            f.b.Rod(hook - up * .09f, hook - up * .34f, .085f, .07f, Honey, Honey, 6, true);
            f.b.Rod(hook - up * .34f, hook - up * .38f, .07f, .03f, Coal, Coal, 6);
            f.b.Puff(hook, one * .025f, Brass, 5, 3);
        }

        // A little arched niche with a candle and a jar of flowers.
        static void Niche(Front f, TreeMesh ivy, Scatter rng, float u)
        {
            const float y = 1.25f, r = .2f;
            f.Pane(u, y + .25f, .012f, 2 * r, .5f, Cavity);
            var hub = f.P(u, y + .5f, .012f);
            for (int k = 0; k < 6; k++)
            {
                float a = k * PI / 6, d = (k + 1) * PI / 6;
                f.Triangle(hub, hub + r * (Cos(a) * f.x + Sin(a) * up), hub + r * (Cos(d) * f.x + Sin(d) * up), Cavity);
            }
            Arch(f, u, y + .5f, .06f, .06f, r, .07f, Limestone, 5);
            for (int s = -1; s <= 1; s += 2) f.Box(u + s * (r + .035f), y + .25f, .03f, .07f, .5f, .06f, Limestone);
            f.Box(u, y - .03f, .09f, 2 * r + .2f, .06f, .18f, Chalk);
            var wax = C(0xfff4dc, Cloth);
            f.b.Rod(f.P(u - .08f, y, .1f), f.P(u - .08f, y + .14f, .1f), .025f, .025f, wax, wax, 6, true);
            f.b.Puff(f.P(u - .08f, y + .17f, .1f), new Vector3(.018f, .035f, .018f), Honey, 5, 3);
            var jar = f.P(u + .07f, y, .1f);
            f.b.Rod(jar, jar + up * .12f, .045f, .035f, Copper, Copper, 6);
            ivy.Fan(Spray.Blossom, jar + up * .1f, up * .16f + f.n * .05f, f.x * .14f, f.n,
                C(Blooms[rng.Index(Blooms.Length)]), .02f, .3f);
        }

        static void Bench(Front f, float u, Scatter rng)
        {
            var wood = Dye(Oak, rng.Range(.95f, 1.3f));
            f.Box(u, .42f, .25f, 1.1f, .06f, .32f, wood);
            f.Box(u, .72f, .07f, 1.1f, .22f, .04f, wood);
            for (int s = -1; s <= 1; s += 2) f.Box(u + s * .45f, .17f, .25f, .06f, .5f, .28f, Iron);
        }

        // A drinking fountain: a brass spout over a stone basin filled to the brim.
        static void Spout(Front f, float u)
        {
            f.Box(u, .92f, .03f, .46f, .78f, .06f, Limestone);
            f.Disk(u, 1.12f, .1f, .11f, Brass, 10);
            var lip = f.P(u, 1.03f, .2f);
            Bar(f.b, f.P(u, 1.03f, .07f), lip, .022f, Brass, 6);
            var stream = C(0xbfe8f0, Glass);
            f.b.Rod(lip, f.P(u, .64f, .22f), .012f, .02f, stream, stream, 5);
            f.Box(u, .38f, .17f, .62f, .5f, .34f, Limestone);
            const float w = .26f;
            f.b.Face(f.P(u - w, .64f, .04f), f.P(u - w, .64f, .3f), f.P(u + w, .64f, .3f), f.P(u + w, .64f, .04f), Pool);
        }

        // A small shuttered window, sometimes with a box of flowers.
        static void Casement(Front f, TreeMesh ivy, Scatter rng, float u, Color frame)
        {
            const float y = 1.75f;
            f.Box(u, y, .01f, .7f, .84f, .04f, Limestone);
            f.Pane(u, y, .035f, .5f, .64f, DarkGlass);
            for (int s = -1; s <= 1; s += 2)
                f.Box(u + s * .41f, y, .07f, .25f, .7f, .05f, frame, rng.Roll < .25f ? rng.Range(-20f, 20f) : 0);
            f.Box(u, y - .45f, .08f, .74f, .07f, .16f, Chalk);
            if (rng.Roll < .5f) WindowBox(f, ivy, rng, u, y - .57f, .6f, frame);
        }

        static void Dome(Batch b, Scatter rng, Vector3 c)
        {
            var wash = C(Domes[rng.Index(Domes.Length)], Plaster);
            const float r = .56f;
            b.Rod(c - up * .05f, c + up * .45f, r, r, Dye(wash, .86f), wash, 12);
            for (int k = 0; k < 4; k++)
            {
                var dir = Radial((k + .5f) * PI * .5f);
                // A narrow slit in a stone frame. A bare dark square reads as a hole in the picture.
                var side = Cross(up, dir) * .045f;
                var p = c + dir * (r - .012f) + up * .22f;
                var frame = side * 1.9f;
                b.Face(p + frame - up * .17f, p + frame + up * .17f, p - frame + up * .17f, p - frame - up * .17f, Limestone);
                p += dir * .006f;
                b.Face(p + side - up * .13f, p + side + up * .13f, p - side + up * .13f, p - side - up * .13f, Cavity);
            }
            b.Ring(c + up * .45f, up, r + .01f, .04f, Limestone, 12, 4);
            b.Puff(c + up * .45f, new Vector3(r, .5f, r), wash, 12, 5);
            b.Rod(c + up * .92f, c + up * 1.06f, .06f, .035f, Copper, Copper, 6);
            b.Puff(c + up * 1.1f, one * .06f, Copper, 6, 4);
            b.Rod(c + up * 1.14f, c + up * 1.34f, .018f, .006f, Gold, Gold, 4);
        }

        static void Chimney(Batch b, Scatter rng, Vector3 c, float h)
        {
            var wash = C(Facades[rng.Index(Facades.Length)], Plaster);
            var turn = Turn(up, rng.Range(0, 90));
            b.Box(c + up * (h * .5f - .05f), new Vector3(.46f, h + .1f, .56f), wash, turn);
            b.Box(c + up * h, new Vector3(.6f, .09f, .7f), Limestone, turn);
            for (int s = -1; s <= 1; s += 2)
            {
                var p = c + turn * (forward * (.14f * s)) + up * h;
                b.Rod(p, p + up * .22f, .075f, .06f, Clay, Dye(Clay, .8f), 8);
            }
        }

        static void Jar(Batch b, Scatter rng, Vector3 at)
        {
            var clay = Dye(Clay, rng.Range(.85f, 1.1f));
            float s = rng.Range(.85f, 1.15f);
            b.Puff(at + up * (.3f * s), new Vector3(.27f, .33f, .27f) * s, clay, 10, 6, 0, .1f);
            b.Rod(at + up * (.56f * s), at + up * (.72f * s), .11f * s, .14f * s, clay, Dye(clay, 1.08f), 10);
            b.Ring(at + up * (.72f * s), up, .14f * s, .025f, Dye(clay, 1.1f), 10, 4);
            var turn = Radial(rng.Range(0, Batch.Tau));
            for (int k = -1; k <= 1; k += 2)
                b.Ring(at + up * (.55f * s) + turn * (k * .2f * s), Cross(up, turn), .07f * s, .018f, clay, 6, 3);
        }

        // A ginger cat asleep in the sun, now and then, for whoever spots it.
        static void Cat(Batch b, Scatter rng, Vector3 at)
        {
            var fur = C(0xe98a3a, Cloth);
            var cream = C(0xffe3b8, Cloth);
            var turn = Turn(up, rng.Range(0, 360));
            Vector3 P(float x, float y, float z) => at + turn * new Vector3(x, y, z);
            b.Puff(P(0, .1f, 0), new Vector3(.2f, .11f, .14f), fur, 10, 5, 0, 0, turn);
            b.Puff(P(.17f, .12f, .06f), new Vector3(.09f, .08f, .085f), fur, 8, 5, 0, 0, turn);
            b.Puff(P(.235f, .1f, .07f), new Vector3(.035f, .03f, .04f), cream, 6, 3, 0, 0, turn);
            for (int s = -1; s <= 1; s += 2)
                b.Rod(P(.17f, .17f, .06f + s * .045f), P(.18f, .24f, .06f + s * .055f), .03f, .004f, fur, fur, 4);
            // The tail curls round the far side of the body.
            var last = P(-.17f, .05f, -.02f);
            for (int k = 1; k <= 4; k++)
            {
                float a = PI + k * .5f;
                var next = P(.2f * Cos(a), .05f, -.17f * Abs(Sin(a)));
                Bar(b, last, next, .03f, k == 4 ? cream : fur, 5);
                last = next;
            }
        }

        // A vine on a timber frame, with bougainvillea falling over the lane side.
        static void Pergola(Front top, TreeMesh ivy, Scatter rng)
        {
            var wood = Dye(Oak, rng.Range(1.1f, 1.5f));
            const float h = 1.9f, reach = 1.12f, deep = .48f;
            for (int i = -1; i <= 1; i += 2)
                for (int j = -1; j <= 1; j += 2)
                    top.Box(reach * i, h * .5f - .05f, deep * j, .09f, h + .1f, .09f, wood);
            for (int j = -1; j <= 1; j += 2) top.Box(0, h, deep * j, 2 * reach + .3f, .1f, .08f, wood);
            for (int k = 0; k < 6; k++) top.Box(reach * (k * .4f - 1), h + .08f, 0, .06f, .06f, 2 * deep + .3f, wood);
            float corner = rng.Roll < .5f ? -1 : 1;
            Bar(top.b, top.P(reach * corner, 0, deep), top.P(reach * corner, h, deep), .028f, Vine, 4);
            var flower = C(rng.Roll < .6f ? 0xd8338a : 0xff6fa8);
            for (int k = 0; k < 16; k++)
            {
                var p = top.P(rng.Range(-reach - .1f, reach + .1f), h + .12f, rng.Range(-deep - .1f, deep + .1f));
                var dir = rng.Circle(1);
                ivy.Fan(Spray.Laurel, p, dir * .42f + up * rng.Range(-.2f, .12f), Cross(up, dir) * .38f,
                    (up + dir * .4f).normalized, Leaf(rng), .05f);
                if (k % 2 == 0)
                    ivy.Fan(Spray.Blossom, p + up * .05f, dir * .32f + up * rng.Range(-.12f, .1f), Cross(up, dir) * .32f,
                        up, Dye(flower, rng.Range(.85f, 1.12f)), .05f, .7f);
            }
            for (int k = 0; k < 4; k++)
                ivy.Fan(Spray.Blossom, top.P(rng.Range(-reach, reach), h, deep + .05f), top.n * .2f - up * rng.Range(.35f, .6f),
                    top.x * .3f, top.n, Dye(flower, rng.Range(.85f, 1.1f)), .04f, .8f);
            var t = top.P(rng.Range(-.4f, .4f), 0, rng.Range(-.12f, .12f));
            top.b.Rod(t, t + up * .6f, .035f, .03f, Iron, Iron, 6);
            top.b.Rod(t + up * .6f, t + up * .64f, .28f, .28f, Chalk, Chalk, 12, true);
        }

        static void Planter(Front top, TreeMesh ivy, Batch weeds, Scatter rng)
        {
            float length = rng.Range(1.3f, 2.2f);
            float u = rng.Range(length * .5f - 1.3f, 1.3f - length * .5f), d = rng.Range(-.2f, .25f);
            var wood = Dye(Oak, rng.Range(1, 1.4f));
            top.Box(u, .16f, d, length, .36f, .4f, wood);
            top.Box(u, .35f, d, length + .06f, .05f, .46f, Dye(wood, 1.15f));
            top.Box(u, .33f, d, length - .08f, .02f, .32f, Soil);
            int plants = Max(3, RoundToInt(length / .32f));
            var flower = C(Blooms[rng.Index(Blooms.Length)]);
            bool herbs = rng.Roll < .35f;
            for (int i = 0; i < plants; i++)
            {
                var p = top.P(u + length * ((i + .5f) / plants - .5f), .34f, d + rng.Range(-.07f, .07f));
                if (herbs) Tuft(weeds, rng, p, rng.Range(.26f, .42f));
                else Bush(ivy, rng, p, rng.Range(.24f, .34f), i % 2 == 0, flower);
            }
        }

        // The little stair house that lets you out onto a roof.
        static void Hut(Front top, Scatter rng)
        {
            var wash = C(Facades[rng.Index(Facades.Length)], Plaster);
            float u = rng.Range(-.6f, .6f);
            top.Box(u, .92f, -.08f, 1.25f, 1.94f, 1, wash);
            top.Box(u, 1.92f, -.08f, 1.4f, .1f, 1.15f, Limestone);
            top.Box(u, .78f, .43f, .62f, 1.5f, .04f, C(Shutters[rng.Index(Shutters.Length)], Timber));
            top.Box(u, 1.6f, .45f, .74f, .07f, .07f, Limestone);
            top.Disk(u + .2f, .8f, .48f, .03f, Brass, 6);
        }

        static void RoofLine(Front top, Scatter rng)
        {
            float d = rng.Range(-.25f, .2f);
            var a = top.P(-1.15f, 1.3f, d);
            var e = top.P(1.15f, 1.3f, d);
            Bar(top.b, top.P(-1.15f, -.02f, d), a, .025f, Iron, 4);
            Bar(top.b, top.P(1.15f, -.02f, d), e, .025f, Iron, 4);
            Line(top.b, a, e, .1f, rng);
        }

        // A triangle seen from both sides.
        static void Both(Batch b, Vector3 p, Vector3 q, Vector3 r, Color color)
        {
            var n = Cross(q - p, r - p).normalized;
            b.Tri(b.Vertex(p, n, color), b.Vertex(q, n, color), b.Vertex(r, n, color));
            var shade = Dye(color, .8f);
            b.Tri(b.Vertex(p, -n, shade), b.Vertex(r, -n, shade), b.Vertex(q, -n, shade));
        }

        static void Pyramid(Batch b, Vector3 at, float half, float height, Color color)
        {
            var apex = at + up * height;
            for (int k = 0; k < 4; k++)
            {
                var p = at + Radial((k + .5f) * PI * .5f) * (half * Sqrt(2));
                var q = at + Radial((k + 1.5f) * PI * .5f) * (half * Sqrt(2));
                var n = Cross(p - q, apex - q).normalized;
                b.Tri(b.Vertex(q, n, color), b.Vertex(p, n, color), b.Vertex(apex, n, Dye(color, 1.15f)));
            }
        }

        // Beyond the board the roofs run on as a terrace. Houses stand on it all round, a
        // taller row behind them hides where it ends, and two landmarks tell north from east.
        internal void MazeRim(Transform parent)
        {
            var rng = new Scatter(5309);
            var weeds = new Batch();
            for (int side = 0; side < 4; side++) Row(side, weeds, rng);
            Backdrop(rng);
            ClockTower(rng);
            Lighthouse(rng);
            if (weeds.HasFaces)
                weeds.Draw(paint, parent, "Terrace weeds", understory, false).gameObject.layer = Meadow.DetailLayer;
        }

        // North and south rows run on into the corners. The middle of the north and east rows
        // is kept for a landmark.
        void Row(int side, Batch weeds, Scatter rng)
        {
            var step = Maze.Step(side);
            var outward = new Vector3(step.x, 0, step.z);
            var along = Cross(up, outward);
            float reach = side % 2 == 0 ? 37 : 30.5f;
            bool landmark = side == Maze.North || side == Maze.East;
            int index = 0;
            for (float t = -reach; reach - t > 3.6f;)
            {
                float width = Min(rng.Range(4, 8), reach - t);
                if (landmark && t < Keep && t + width > -Keep)
                {
                    if (-Keep - t > 3.6f) House(outward, along, t, -Keep - t, weeds, rng, side * 20 + index++);
                    t = Keep;
                    continue;
                }
                House(outward, along, t, width, weeds, rng, side * 20 + index++);
                // Now and then an alley of sky between two houses.
                t += width + (rng.Roll < .3f ? rng.Range(.9f, 1.8f) : 0);
            }
        }

        // A house of two or three storeys on the terrace, starting `t` metres along its row.
        void House(Vector3 outward, Vector3 along, float t, float width, Batch weeds, Scatter rng, int index)
        {
            const float rise = 2.72f;
            // A tiled roof needs a square house.
            bool tiled = rng.Roll < .4f;
            float setback = rng.Range(1, 2.5f), depth = tiled ? width : rng.Range(5, 6.5f);
            int floors = rng.Roll < .55f ? 2 : 3;
            float height = floors * rise;
            var front = along * (t + width * .5f) + outward * (Maze.Half + setback) + up * Eave;
            var centre = front + outward * (depth * .5f);
            bool turned = Abs(outward.x) > .5f;
            Vector3 Size(float w, float h, float d) => turned ? new Vector3(d, h, w) : new Vector3(w, h, d);
            var b = new Batch();
            var vines = new TreeMesh();
            var wash = C(Facades[rng.Index(Facades.Length)], Plaster);
            var frame = C(Shutters[rng.Index(Shutters.Length)], Timber);
            b.Box(centre + up * (height * .5f), Size(width, height, depth), wash);
            b.Box(centre + up * .2f, Size(width + .1f, .44f, depth + .1f), Slate);
            for (int j = 1; j <= floors; j++)
            {
                float e = j == floors ? .42f : .22f;
                b.Box(centre + up * (rise * j - .09f), Size(width + e, j == floors ? .2f : .16f, depth + e),
                    j == floors ? Chalk : Limestone);
            }
            var f = new Front(b, front, -outward);
            int bays = width < 6.4f ? 2 : 3;
            float spacing = (width - .46f) / bays;
            int door = rng.Index(bays), green = rng.Index(bays);
            // An awning reaches 1.2 m out, so only a house set well back from the board has one.
            bool awning = setback > 1.4f && rng.Roll < .45f;
            for (int bay = 0; bay < bays; bay++)
            {
                float u = spacing * (bay - .5f * (bays - 1));
                ArcadeBay(f, u, spacing, frame, bay == door, rng);
                Window(f, u, rise, frame, rng, !awning && rng.Roll < .3f);
                // The top storey of a tall house has small windows under the eaves.
                if (floors == 3) Casement(new Front(b, f.origin + up * (2 * rise), f.n), vines, rng, u, frame);
                if (bay == green || rng.Roll < .25f)
                    Drape(f, vines, rng, u + spacing * .42f, height + .12f, .2f, rng.Range(1.2f, height - 1), rng.Roll < .4f);
            }
            if (awning) Awning(f, Min(width * .5f - .35f, 2.6f), Awnings[rng.Index(Awnings.Length)], rng);
            for (int s = -1; s <= 1; s += 2) f.Box(s * (width * .5f - .11f), height * .5f, .043f, .23f, height, .11f, Limestone);
            Downspout(f, (rng.Roll < .5f ? -1 : 1) * (width * .5f - .3f), height, false);
            Porch(f, vines, weeds, rng, width, setback, spacing * (door - .5f * (bays - 1)), spacing);
            var roof = centre + up * height;
            if (tiled) Roof(b, roof, width * .5f, index, rng);
            else
            {
                for (int s = -1; s <= 1; s += 2)
                {
                    b.Box(roof + up * .3f + outward * (s * (depth * .5f - .1f)), Size(width, .6f, .2f), wash);
                    b.Box(roof + up * .3f + along * (s * (width * .5f - .1f)), Size(.2f, .6f, depth - .4f), wash);
                }
                Chimney(b, rng, roof + along * (rng.Range(-.3f, .3f) * width) + outward * (depth * .15f), rng.Range(1, 1.6f));
                if (rng.Roll < .5f) Tank(b, roof + along * rng.Range(-1, 1) - outward * (depth * .2f));
            }
            Building(b, vines, "Terrace house " + index, new Point(centre.x, centre.z),
                (turned ? depth : width) * .5f, (turned ? width : depth) * .5f);
        }

        // The strip of terrace before a house: pots by the door, a bench, a table under a
        // parasol. Nothing reaches the edge of the board.
        static void Porch(Front f, TreeMesh vines, Batch weeds, Scatter rng, float width, float setback, float door, float spacing)
        {
            for (int s = -1; s <= 1; s += 2)
                if (rng.Roll < .5f)
                    Pot(f.b, vines, weeds, rng, f.P(door + s * (spacing * .5f - .05f), 0, .3f), rng.Range(.15f, .22f), rng.Range(.35f, .55f));
            float u = rng.Range(.8f - width * .5f, width * .5f - .8f);
            float pick = rng.Roll;
            if (pick < .3f) Bench(new Front(f.b, f.P(u, 0, .3f), f.n), 0, rng);
            else if (pick < .5f && setback > 2.25f) Parasol(f, u, setback - 1.05f, rng);
            else if (pick < .62f) Jar(f.b, rng, f.P(u, 0, .55f));
            else if (pick < .68f) Cat(f.b, rng, f.P(u, 0, .5f));
        }

        static void Parasol(Front f, float u, float depth, Scatter rng)
        {
            var at = f.P(u, 0, depth);
            f.b.Rod(at - up * .04f, at + up * .7f, .045f, .035f, Iron, Iron, 6);
            f.b.Rod(at + up * .7f, at + up * .74f, .36f, .36f, Chalk, Chalk, 12, true);
            f.b.Rod(at + up * .74f, at + up * 2.3f, .025f, .025f, Oak, Oak, 5);
            var dye = C(Awnings[rng.Index(Awnings.Length)], Cloth);
            var apex = at + up * 2.32f;
            for (int k = 0; k < 8; k++)
                Both(f.b, apex, at + up * 1.98f + Radial((k + 1) * PI * .25f) * .95f,
                    at + up * 1.98f + Radial(k * PI * .25f) * .95f, k % 2 == 0 ? dye : Canvas);
            for (int s = -1; s <= 1; s += 2)
            {
                f.Box(u + s * .62f, .44f, depth, .38f, .04f, .38f, Oak);
                f.Box(u + s * .8f, .7f, depth, .04f, .5f, .38f, Oak);
                for (int j = -1; j <= 1; j += 2) f.Box(u + s * .62f, .2f, depth + j * .16f, .36f, .48f, .03f, Iron);
            }
        }

        static void Tank(Batch b, Vector3 at)
        {
            for (int k = 0; k < 4; k++)
            {
                var leg = at + Radial((k + .5f) * PI * .5f) * .4f;
                Bar(b, leg - up * .05f, leg + up * .45f, .04f, Iron, 4);
            }
            b.Rod(at + up * .45f, at + up * 1.35f, .52f, .52f, Rust, Iron, 12, true);
            b.Ring(at + up * .9f, up, .53f, .03f, Coal, 12, 4);
        }

        // A taller, plainer row further back: the roofs of a town that goes on.
        void Backdrop(Scatter rng)
        {
            for (int side = 0; side < 4; side++)
            {
                var b = new Batch();
                var step = Maze.Step(side);
                var outward = new Vector3(step.x, 0, step.z);
                var along = Cross(up, outward);
                bool turned = Abs(outward.x) > .5f;
                Vector3 Size(float w, float h, float d) => turned ? new Vector3(d, h, w) : new Vector3(w, h, d);
                float reach = side % 2 == 0 ? 44 : 36.5f;
                for (float t = -reach; reach - t > 3;)
                {
                    float width = Min(rng.Range(5, 9), reach - t), height = rng.Range(8.5f, 14.5f);
                    // The terrace ends 45 m out, and so does the town.
                    float distance = rng.Range(38, 39.5f), depth = Min(rng.Range(4.5f, 6), 45 - distance);
                    var front = along * (t + width * .5f) + outward * distance + up * Eave;
                    var centre = front + outward * (depth * .5f);
                    var tint = Color.Lerp(C(Facades[rng.Index(Facades.Length)]), C(0x8d97a8), .2f);
                    tint.a = Plaster;
                    b.Box(centre + up * (height * .5f), Size(width, height, depth), tint);
                    b.Box(centre + up * height, Size(width + .3f, .3f, depth + .3f), Limestone);
                    var f = new Front(b, front, -outward);
                    int bays = Max(2, FloorToInt(width / 1.7f));
                    for (int j = 0; j < bays; j++)
                    {
                        float u = ((j + .5f) / bays - .5f) * width;
                        for (float y = 1.4f; y < height - 1; y += 2.72f)
                        {
                            if (rng.Roll < .15f) continue;
                            var pane = rng.Roll < .25f ? C(Shutters[rng.Index(Shutters.Length)], Timber)
                                : Dye(DarkGlass, rng.Range(.7f, 1.1f));
                            f.Pane(u, y, .02f, .8f, 1.3f, pane);
                            f.Pane(u, y - .72f, .04f, 1, .1f, Limestone);
                        }
                    }
                    var roof = centre + up * height;
                    if (rng.Roll < .3f) Tank(b, roof + along * rng.Range(-1, 1));
                    else if (rng.Roll < .5f) Chimney(b, rng, roof + along * rng.Range(-1.5f, 1.5f), rng.Range(1, 1.8f));
                    t += width + (rng.Roll < .25f ? rng.Range(.6f, 1.5f) : 0);
                }
                Draw(b, "Back terraces", cast: false);
            }
        }

        // North: a clock tower. Its long hand turns, and its copper spire rises over the roofs.
        void ClockTower(Scatter rng)
        {
            var b = new Batch();
            var vines = new TreeMesh();
            const float half = 2.4f, shaft = 14.5f, dial = 12.1f;
            var foot = new Vector3(0, Eave, Maze.Half + 2.6f + half);
            var wash = C(0xe4c095, Plaster);
            var frame = C(0x275c60, Timber);
            b.Box(foot + up * (shaft * .5f), new Vector3(2 * half, shaft, 2 * half), wash);
            b.Box(foot + up * .25f, new Vector3(2 * half + .24f, .5f, 2 * half + .24f), Slate);
            b.Box(foot + up * 5.44f, new Vector3(2 * half + .2f, .2f, 2 * half + .2f), Limestone);
            b.Box(foot + up * 9.8f, new Vector3(2 * half + .2f, .2f, 2 * half + .2f), Limestone);
            b.Box(foot + up * shaft, new Vector3(2 * half + .5f, .3f, 2 * half + .5f), Chalk);
            for (int i = -1; i <= 1; i += 2)
                for (int j = -1; j <= 1; j += 2)
                    b.Box(foot + new Vector3(i * (half - .1f), shaft * .5f, j * (half - .1f)), new Vector3(.36f, shaft, .36f), Limestone);
            var f = new Front(b, foot - forward * half, back);
            ArcadeBay(f, 0, 2.6f, frame, true, rng);
            for (int s = -1; s <= 1; s += 2) Lantern(f, s * 1.55f, 2.1f);
            Window(f, 0, 2.72f, frame, rng, true);
            f.Pane(0, 7.6f, .02f, .5f, 1.5f, DarkGlass);
            Arch(f, 0, 8.35f, .08f, .1f, .25f, .1f, Limestone, 7);
            Dial(f, dial);
            var hand = new Batch();
            hand.Box(up * .354f, new Vector3(.03f, 1.31f, .03f), C(0xb24824, Metal));
            hand.Puff(up * .906f, one * .06f, Brass, 8, 4);
            clock = hand.Draw(paint, root, "Tower clock hand", architecture, false);
            clock.localPosition = f.P(0, dial, .425f);
            // An open belfry with a bell, then the spire.
            float floor = shaft + .15f;
            for (int i = -1; i <= 1; i += 2)
                for (int j = -1; j <= 1; j += 2)
                    b.Box(foot + new Vector3(i * (half - .35f), floor + 1.45f, j * (half - .35f)), new Vector3(.7f, 2.9f, .7f), wash);
            for (int k = 0; k < 4; k++)
            {
                var n = Radial(k * PI * .5f);
                Arch(new Front(b, foot + n * half, n), 0, floor + 1, 0, .7f, half - .7f, .25f, Limestone, 9);
            }
            b.Rod(foot + up * (floor + 2.55f), foot + up * (floor + 1.45f), .22f, .6f, Brass, Gold, 14, true);
            b.Puff(foot + up * (floor + 1.35f), one * .12f, Iron, 6, 4);
            float eaves = floor + 2.95f;
            b.Box(foot + up * eaves, new Vector3(2 * half + .3f, .35f, 2 * half + .3f), Limestone);
            Pyramid(b, foot + up * (eaves + .17f), half + .05f, 5.4f, Copper);
            var tip = foot + up * (eaves + 5.57f);
            for (int k = 0; k < 4; k++)
            {
                var corner = foot + up * (eaves + .17f) + Radial((k + .5f) * PI * .5f) * ((half + .05f) * Sqrt(2));
                Bar(b, corner, tip, .05f, Gold, 4);
                b.Rod(corner, corner + up * .9f, .12f, .02f, Teal, Copper, 6);
                b.Puff(corner + up * .95f, one * .08f, Gold, 6, 4);
            }
            Bar(b, tip - up * .3f, tip + up * 1.1f, .05f, Brass);
            b.Puff(tip + up * .35f, one * .2f, Gold, 10, 6);
            b.Box(tip + up * .95f, new Vector3(.9f, .05f, .08f), Iron);
            b.Rod(tip + up * .95f + right * .45f, tip + up * .95f + right * .65f, .1f, .005f, Iron, Iron, 4);
            Drape(f, vines, rng, -1.9f, shaft - .2f, .25f, 4.2f, true);
            Drape(f, vines, rng, 1.95f, 9.6f, .25f, 3.1f, false);
            Building(b, vines, "Clock tower", new Point(foot.x, foot.z), half, half);
        }

        // East: a red and white lighthouse. Its lamp turns in an open lantern of iron bars.
        void Lighthouse(Scatter rng)
        {
            var b = new Batch();
            var vines = new TreeMesh();
            const float height = 16, low = 2.3f, high = 1.55f;
            var foot = new Vector3(Maze.Half + 4.6f, Eave, 0);
            float Radius(float y) => Lerp(low, high, y / height);
            b.Rod(foot - up * .05f, foot + up * .5f, low + .35f, low + .3f, Slate, Limestone, 24, true);
            const int bands = 6;
            for (int i = 0; i < bands; i++)
            {
                float y0 = height * i / bands + (i == 0 ? .5f : 0), y1 = height * (i + 1) / bands;
                var tint = C(i % 2 == 0 ? 0xd8432f : 0xf6efe0, Plaster);
                b.Rod(foot + up * y0, foot + up * y1, Radius(y0), Radius(y1), Dye(tint, .92f), tint, 20);
            }
            var f = new Front(b, foot - right * low, left);
            f.Pane(0, 1.4f, .03f, .95f, 1.7f, C(0x275c60, Timber));
            Arch(f, 0, 2.25f, .14f, .16f, .48f, .12f, Limestone, 7);
            for (int s = -1; s <= 1; s += 2) f.Box(s * .55f, 1.37f, .07f, .12f, 1.76f, .14f, Limestone);
            for (float y = 5.2f; y < height - 1; y += 3.6f)
            {
                float d = low - Radius(y);
                f.Pane(0, y, .03f - d, .42f, .8f, DarkGlass);
                f.Box(0, y - .45f, .07f - d, .56f, .08f, .14f, Limestone);
            }
            var deck = foot + up * height;
            b.Rod(deck - up * .3f, deck + up * .2f, high + .2f, high + .75f, Iron, Slate, 20, true);
            b.Ring(deck + up * 1.15f, up, high + .7f, .035f, Iron, 24, 4);
            for (int k = 0; k < 16; k++)
            {
                var post = deck + Radial(k * Batch.Tau / 16) * (high + .7f);
                Bar(b, post + up * .2f, post + up * 1.15f, .025f, Iron, 4);
            }
            b.Rod(deck + up * .2f, deck + up * .75f, 1.15f, 1.15f, Teal, Teal, 16, true);
            for (int k = 0; k < 8; k++)
            {
                var post = deck + Radial((k + .5f) * Batch.Tau / 8) * 1.1f;
                Bar(b, post + up * .75f, post + up * 2.6f, .045f, Iron, 4);
            }
            b.Rod(deck + up * 2.55f, deck + up * 2.75f, 1.35f, 1.35f, Copper, Copper, 16, true);
            b.Rod(deck + up * 2.75f, deck + up * 3.9f, 1.3f, .12f, Copper, Teal, 16);
            b.Puff(deck + up * 4f, one * .2f, Gold, 10, 6);
            Bar(b, deck + up * 4.1f, deck + up * 4.8f, .035f, Brass);
            var lamp = new Batch();
            lamp.Puff(zero, new Vector3(.42f, .55f, .42f), Honey, 12, 8);
            for (int s = -1; s <= 1; s += 2)
            {
                lamp.Rod(right * (s * .32f), right * (s * .62f), .2f, .5f, Gold, Gold, 14);
                lamp.Rod(right * (s * .6f), right * (s * .62f), .5f, .5f, Honey, Honey, 14, true);
            }
            orrery = lamp.Draw(paint, root, "Lighthouse lamp", architecture, false);
            orrery.localPosition = deck + up * 1.6f;
            Drape(f, vines, rng, .9f, 3.4f, .2f, 1.9f, true);
            Building(b, vines, "Lighthouse", new Point(foot.x, foot.z), low, low);
        }
    }
}
