using System;
using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using Object = UnityEngine.Object;

namespace Island.World
{
    // The maze in 3D. The ground and the walls come from MazeLand, built in one piece per
    // tile place and built again for the places a push changed. The plants, corals and street
    // furniture of a tile are made once and ride with the tile.
    public sealed partial class MazeView : IDisposable
    {
        // One piece of wall on a tile, in the tile's own frame before it is turned:
        // a corner post, or a closed side. `inward` points at the middle of the tile.
        internal readonly struct Wall
        {
            public readonly Vector3 centre, inward;
            public readonly float halfX, halfZ;
            public readonly bool post;
            public Wall(Vector3 centre, Vector3 inward, float halfX, float halfZ, bool post)
            {
                this.centre = centre;
                this.inward = inward;
                this.halfX = halfX;
                this.halfZ = halfZ;
                this.post = post;
            }
        }

        // A tree that fades when it comes between the camera and the hunter.
        internal sealed class Fade
        {
            public Transform pivot;
            public Vector3 local;
            public float radius, visibility = 1;
            public Renderer trunk, leaves;
        }

        const int Cells = 24, Pad = 12;
        const float Step = Maze.Tile / Cells;
        readonly Paint paint;
        readonly Realm realm;
        readonly Transform land, scenery, finds;
        readonly Material ground, bank;
        readonly MeshFilter[] floors = new MeshFilter[Maze.Count], banks = new MeshFilter[Maze.Count];
        readonly Transform[] decor = new Transform[Maze.Count + 1];
        readonly int[] shown = new int[Maze.Count];
        readonly bool[] stale = new bool[Maze.Count];
        readonly List<Fade> fades = new List<Fade>();
        readonly MaterialPropertyBlock tint = new MaterialPropertyBlock();
        static readonly int TintId = Shader.PropertyToID("_Tint");
        readonly Transform[] loot = new Transform[Maze.Treasures], spots = new Transform[Maze.Treasures],
            beams = new Transform[Maze.Treasures], glints = new Transform[Maze.Treasures];
        readonly MeshFilter[] lootShape = new MeshFilter[Maze.Treasures];
        readonly MeshRenderer[] lootSkin = new MeshRenderer[Maze.Treasures];
        readonly Loot[] lootKind = new Loot[Maze.Treasures];
        readonly Mesh[] jewels = new Mesh[6];
        readonly int[] steps = new int[Maze.Count];
        readonly ReefWildlife wildlife;
        readonly CityView city;
        float[] height = Array.Empty<float>(), lift = Array.Empty<float>(), depth = Array.Empty<float>();
        int[] corner = Array.Empty<int>();
        int waiting;

        public int Waiting => waiting;

        public MazeView(Transform scene, Paint paint, GameState state)
        {
            this.paint = paint;
            realm = state.realm;
            var root = Group(scene, "Treasure maze");
            land = Group(root, "Land");
            scenery = Group(root, "Scenery");
            finds = Group(root, "Treasures");
            ground = realm switch
            {
                Realm.Reef => paint.Material("ReefSand"),
                Realm.City => paint.Material("CityRoad"),
                _ => paint.land
            };
            bank = paint.Material(realm switch { Realm.Reef => "ReefStone", Realm.City => "CityFacade", _ => "Fieldstone" });
            for (int i = 0; i < Maze.Count; i++)
            {
                floors[i] = Place(land, "Ground", null, ground, false).GetComponent<MeshFilter>();
                banks[i] = Place(land, "Bank", null, bank).GetComponent<MeshFilter>();
                shown[i] = -1;
            }

            var board = state.maze;
            switch (realm)
            {
                case Realm.Forest:
                    var grove = new MazeGrove(paint, fades);
                    for (int i = 0; i <= Maze.Count; i++)
                        grove.Tile(decor[Id(board, i)] = Group(scenery, "Thicket"), Tile(board, i));
                    grove.Rim(scenery);
                    break;
                case Realm.Reef:
                    paint.sky.shader = Load<Shader>("Shaders/ReefSky");
                    RenderSettings.skybox = paint.sky;
                    var garden = new ReefGarden(scenery, paint);
                    garden.MazeKit();
                    for (int i = 0; i <= Maze.Count; i++)
                        garden.MazeTile(decor[Id(board, i)] = Group(scenery, "Coral"), Tile(board, i));
                    garden.MazeRim(scenery);
                    ReefWater.Build(scenery, paint, new List<Vector3>());
                    wildlife = new ReefWildlife(scenery, paint);
                    break;
                case Realm.City:
                    city = new CityView(scenery, paint);
                    for (int i = 0; i <= Maze.Count; i++)
                        city.MazeTile(decor[Id(board, i)] = Group(scenery, "Lane"), Tile(board, i), fades);
                    city.MazeRim(scenery);
                    break;
            }
            Frame();
            Finds();
            Sync(board, true);
        }

        static Tile Tile(MazeBoard board, int i) => i < Maze.Count ? board.tiles[i] : board.spare;
        static int Id(MazeBoard board, int i) => Tile(board, i).id;

        // The pieces of wall of a tile before it is turned.
        internal static List<Wall> Pieces(Shape shape)
        {
            var list = new List<Wall>(6);
            const float mid = Maze.Tile * .5f - Maze.Wall * .5f, post = Maze.Wall * .5f;
            for (int i = 0; i < 4; i++)
            {
                var at = new Vector3(i % 2 == 0 ? -mid : mid, 0, i < 2 ? -mid : mid);
                list.Add(new Wall(at, -at.normalized, post, post, true));
            }
            var probe = new Tile { shape = shape };
            for (int side = 0; side < 4; side++)
            {
                if (Maze.Opens(probe, side)) continue;
                var step = Maze.Step(side);
                var outward = new Vector3(step.x, 0, step.z);
                list.Add(new Wall(outward * mid, -outward, step.x != 0 ? post : Maze.Lane,
                    step.z != 0 ? post : Maze.Lane, false));
            }
            return list;
        }

        // Follow the board. A push changes one line of tiles: their scenery moves with them
        // and the land is built again for that line and the lines either side of it.
        void Sync(MazeBoard board, bool all)
        {
            for (int i = 0; i < Maze.Count; i++)
            {
                var tile = board.tiles[i];
                int key = tile.id * 4 + (tile.turn & 3);
                if (shown[i] == key) continue;
                shown[i] = key;
                var centre = Maze.Centre(i);
                var pivot = decor[tile.id];
                pivot.SetPositionAndRotation(MazeLand.At(centre), Quaternion.Euler(0, 90 * (tile.turn & 3), 0));
                if (!pivot.gameObject.activeSelf) pivot.gameObject.SetActive(true);
                int column = i % Maze.Side, row = i / Maze.Side;
                for (int r = Max(0, row - 1); r <= Min(Maze.Side - 1, row + 1); r++)
                    for (int c = Max(0, column - 1); c <= Min(Maze.Side - 1, column + 1); c++)
                    {
                        int k = Maze.Index(c, r);
                        if (!stale[k]) waiting++;
                        stale[k] = true;
                    }
            }
            var spare = decor[board.spare.id];
            if (spare.gameObject.activeSelf) spare.gameObject.SetActive(false);
            // While the push view covers the screen there is a second to spread the work over.
            int budget = all || board.phase != Phase.Sliding ? Maze.Count : 6;
            for (int i = 0; i < Maze.Count && waiting > 0 && budget > 0; i++)
            {
                if (!stale[i]) continue;
                stale[i] = false;
                waiting--;
                budget--;
                Build(board, i);
            }
        }

        public void Present(GameState state, float time, Camera view, Vector3 target, int seat)
        {
            var board = state.maze;
            Sync(board, false);
            var eye = view.transform.position;
            Clear(eye, target);
            wildlife?.Swim(time, eye, target);
            city?.Tick(time, eye, target);

            Maze.Flood(board, Maze.Cell(state.players[seat].position), steps);
            var facing = view.transform.rotation;
            int used = 0;
            for (int i = 0; i < Maze.Count && used < loot.Length; i++)
            {
                var kind = board.tiles[i].loot;
                if (kind == Loot.None) continue;
                int k = used++;
                if (lootKind[k] != kind)
                {
                    lootKind[k] = kind;
                    lootShape[k].sharedMesh = jewels[(int)kind];
                    lootSkin[k].sharedMaterial = kind == Loot.Gem || kind == Loot.Pearl ? paint.magic : paint.gold;
                }
                var at = MazeLand.At(Maze.Centre(i));
                float phase = time * 2.3f + i * .86f;
                var point = at + Vector3.up * (.78f + .08f * Sin(phase));
                Show(loot[k], true);
                Show(spots[k], true);
                Show(glints[k], true);
                loot[k].SetPositionAndRotation(point, Quaternion.Euler(0, phase * 38, 0));
                spots[k].position = at + Vector3.up * .03f;
                glints[k].SetPositionAndRotation(point + facing * new Vector3(.2f, .2f, -.14f),
                    facing * Quaternion.Euler(0, 0, phase * 31));
                glints[k].localScale = Vector3.one * Pow(Max(0, Sin(phase * 1.32f)), 7);
                // The light over a treasure says "you can get to this one now".
                bool reachable = steps[i] >= 0 && board.phase != Phase.Over;
                Show(beams[k], reachable);
                if (reachable) beams[k].position = at;
            }
            for (int k = used; k < loot.Length; k++)
            {
                Show(loot[k], false);
                Show(spots[k], false);
                Show(glints[k], false);
                Show(beams[k], false);
            }
        }

        static void Show(Transform t, bool on)
        {
            if (t.gameObject.activeSelf != on) t.gameObject.SetActive(on);
        }

        // The same rule as the trees on the islands: the whole tree recedes, its shadow stays.
        void Clear(Vector3 camera, Vector3 player)
        {
            var start = Surface.Project(camera);
            var ray = Surface.Project(player) - start;
            float inverse = 1 / Max(ray.LengthSquared, .001f);
            // The lens rides at the height of the crowns. A crown over the hunter, or over
            // the next steps of the path, hides more than its trunk does.
            var sight = ray + ray.Unit * 3;
            float span = 1 / Max(sight.LengthSquared, .001f);
            foreach (var tree in fades)
            {
                if (!tree.pivot.gameObject.activeInHierarchy) continue;
                var toTree = Surface.Project(tree.pivot.TransformPoint(tree.local)) - start;
                float along = toTree.Dot(ray) * inverse;
                var gap = toTree - ray * Clamp01(along);
                float distance = gap.Length - tree.radius + Max(0, along - .81f) * 3;
                var box = tree.leaves.bounds;
                var toCrown = Surface.Project(box.center) - start;
                var beside = toCrown - sight * Clamp01(toCrown.Dot(sight) * span);
                float crown = MazeLand.Ease(.4f, 1.4f, beside.Length - Max(box.extents.x, box.extents.z) * .8f);
                // The boughs spread as wide as the leaves, so the whole tree steps aside as one.
                float visibility = Min(MazeLand.Ease(.9f, 1.7f, distance), crown);
                if (tree.visibility == visibility) continue;
                tree.visibility = visibility;
                tint.SetColor(TintId, new Color(1, 1, 1, visibility));
                tree.trunk.SetPropertyBlock(visibility == 1 ? null : tint);
                tree.leaves.SetPropertyBlock(visibility == 1 ? null : tint);
            }
        }

        // Sample the land on a lattice that every tile place shares, one step wider than the
        // place itself so the slope at an edge matches the neighbour's.
        void Build(MazeBoard board, int index)
        {
            int column = index % Maze.Side, row = index / Maze.Side;
            int west = column == 0 ? Pad : 0, east = column == Maze.Side - 1 ? Pad : 0;
            int south = row == 0 ? Pad : 0, north = row == Maze.Side - 1 ? Pad : 0;
            int nx = Cells + west + east, nz = Cells + south + north;
            int gx = column * Cells - west, gz = row * Cells - south;
            Sample(board, gx, gz, nx, nz);
            Replace(floors[index], Floor(gx, gz, nx, nz), "Maze ground");
            var walls = realm == Realm.City ? Blocks(board, column, row) : Banks(gx, gz, nx, nz);
            Replace(banks[index], walls, "Maze wall");
        }

        static void Replace(MeshFilter filter, Batch batch, string name)
        {
            // These meshes belong to the view, not to Paint: a push replaces them many times a round.
            if (filter.sharedMesh) Object.Destroy(filter.sharedMesh);
            // The editor keeps a readable copy: the tests compare the land with the board.
            filter.sharedMesh = batch != null && batch.HasFaces ? batch.Bake(name, Application.isEditor) : null;
        }

        void Sample(MazeBoard board, int gx, int gz, int nx, int nz)
        {
            int w = nx + 3, count = w * (nz + 3);
            if (height.Length < count)
            {
                height = new float[count];
                lift = new float[count];
                depth = new float[count];
                corner = new int[count];
            }
            bool city = realm == Realm.City;
            for (int j = 0; j < nz + 3; j++)
                for (int i = 0; i < w; i++)
                {
                    float x = (gx + i - 1) * Step - Maze.Half, z = (gz + j - 1) * Step - Maze.Half;
                    float d = MazeLand.Depth(board, x, z);
                    if (!city) d += MazeLand.Wander(x, z);
                    float up = city ? 0 : MazeLand.Lift(realm, d, x, z);
                    int k = i + j * w;
                    depth[k] = d;
                    lift[k] = up;
                    height[k] = MazeLand.Ground(new Point(x, z)) + up;
                }
        }

        Vector3 Slope(int k, int w) =>
            new Vector3(height[k - 1] - height[k + 1], 2 * Step, height[k - w] - height[k + w]).normalized;

        Batch Floor(int gx, int gz, int nx, int nz)
        {
            var b = new Batch();
            int w = nx + 3;
            // The ground runs on under the walls: a wall that is cut away to show the
            // hunter behind it must not open onto the sky.
            for (int j = 0; j <= nz; j++)
                for (int i = 0; i <= nx; i++)
                {
                    int k = i + 1 + (j + 1) * w;
                    float x = (gx + i) * Step - Maze.Half, z = (gz + j) * Step - Maze.Half;
                    var normal = new Vector3(height[k - 1] - lift[k - 1] - height[k + 1] + lift[k + 1], 2 * Step,
                        height[k - w] - lift[k - w] - height[k + w] + lift[k + w]).normalized;
                    int v = b.Vertex(new Vector3(x, height[k] - lift[k], z), normal, Layers(depth[k], x, z));
                    if (i == 0 || j == 0) continue;
                    b.Quad(v - nx - 2, v - 1, v, v - nx - 1);
                }
            return b;
        }

        // What the ground is made of, for the same shaders as the islands.
        Color Layers(float d, float x, float z)
        {
            float open = Max(0, -d);
            float edge = PerlinNoise(x * .9f + 117, z * .9f + 103) - .5f;
            float foot = Clamp01(1 - open / .75f);
            switch (realm)
            {
                case Realm.Reef:
                    // Red is the swept sand of a channel, green the shell rubble along its banks.
                    return new Color(Clamp01((open - .12f + edge * .3f) / .85f),
                        PerlinNoise(x * .18f + 153, z * .21f + 146), 0, 1 - .5f * foot);
                case Realm.City:
                    // Red stays low for cobbles. Green and blue grow moss: a little everywhere,
                    // more along the foot of the walls.
                    return new Color(0, .12f + .2f * edge, Clamp01(1 - open / .5f) * (.55f + edge), 1 - .42f * foot);
                default:
                    // Red is the worn track, blue the tint of the grass either side.
                    float glade = Clamp01(1.5f * PerlinNoise(x * .14f + 191, z * .12f + 122)
                        + .47f * PerlinNoise(x * .69f + 121, z * .57f + 151) - .48f);
                    return new Color(Clamp01((open - .3f + edge * .32f) / .7f), 0, glade, 1 - .45f * foot);
            }
        }

        Batch Banks(int gx, int gz, int nx, int nz)
        {
            var b = new Batch();
            int w = nx + 3;
            for (int k = 0; k < w * (nz + 3); k++) corner[k] = -1;
            int Corner(int i, int j)
            {
                int k = i + 1 + (j + 1) * w;
                if (corner[k] >= 0) return corner[k];
                float x = (gx + i) * Step - Maze.Half, z = (gz + j) * Step - Maze.Half;
                return corner[k] = b.Vertex(new Vector3(x, height[k], z), Slope(k, w), Rock(lift[k], x, z));
            }
            for (int j = 1; j <= nz; j++)
                for (int i = 1; i <= nx; i++)
                {
                    int k = i + 1 + (j + 1) * w;
                    float a = lift[k - w - 1], c = lift[k - 1], d = lift[k], e = lift[k - w];
                    // A triangle lying flat on the ground would fight with the ground itself.
                    if (a > 0 || c > 0 || d > 0) b.Tri(Corner(i - 1, j - 1), Corner(i - 1, j), Corner(i, j));
                    if (a > 0 || d > 0 || e > 0) b.Tri(Corner(i - 1, j - 1), Corner(i, j), Corner(i, j - 1));
                }
            return b;
        }

        Color Rock(float up, float x, float z)
        {
            float t = Clamp01(up / 1.9f);
            float patch = PerlinNoise(x * .21f + 107, z * .21f + 109);
            if (realm == Realm.Reef)
                return Dye(Color.Lerp(C(0x46648a), C(0x907078), patch), .62f + .5f * t);
            // Fieldstone reads warmth, moss, brightness and height. Moss gathers on the tops.
            float moss = Clamp01(.18f + .82f * t + (PerlinNoise(x * .8f + 103, z * .8f + 105) - .5f) * .5f);
            return new Color(patch, moss, .55f + .45f * PerlinNoise(x * 1.7f + 60, z * 1.7f + 90), Clamp01(up / .9f));
        }

        // The treasures and their lights are pooled: 24 at most, wherever the tiles carry them.
        void Finds()
        {
            jewels[(int)Loot.Gem] = Jewel.Gem().Bake(paint, "Ruby");
            jewels[(int)Loot.Crown] = Jewel.Crown().Bake(paint, "Crown");
            jewels[(int)Loot.Ring] = Jewel.Ring().Bake(paint, "Ring");
            jewels[(int)Loot.Goblet] = Jewel.Goblet().Bake(paint, "Goblet");
            jewels[(int)Loot.Pearl] = Jewel.Pearl().Bake(paint, "Pearl");
            var blob = new Batch();
            blob.Face(new Vector3(-1, 0, -1), new Vector3(-1, 0, 1), new Vector3(1, 0, 1), new Vector3(1, 0, -1),
                new Color(.22f, .12f, .24f, .46f));
            var spot = blob.Bake(paint, "Treasure shadow");
            var sparkle = new Batch();
            sparkle.Star(Vector3.zero, .13f, C(0xfffbd2), 4, .26f);
            var glint = sparkle.Bake(paint, "Shine");
            var column = new Batch();
            var warm = realm == Realm.Reef ? C(0xc9fff0) : C(0xffe9a3);
            column.Rod(Vector3.up * .25f, Vector3.up * 12, .3f, .16f, Tip(warm, 0), Tip(warm, 1), 14);
            column.Rod(Vector3.up * .1f, Vector3.up * 8, .85f, .5f, Tip(Dye(warm, .42f), .1f), Tip(Dye(warm, .42f), 1), 14);
            var light = column.Bake(paint, "Treasure light");
            var beacon = paint.Material("Beacon");
            for (int i = 0; i < loot.Length; i++)
            {
                loot[i] = Place(finds, "Treasure", jewels[(int)Loot.Gem], paint.gold, false);
                lootShape[i] = loot[i].GetComponent<MeshFilter>();
                lootSkin[i] = loot[i].GetComponent<MeshRenderer>();
                lootKind[i] = Loot.None;
                spots[i] = Place(finds, "Spot", spot, paint.shadow, false);
                spots[i].localScale = new Vector3(.5f, 1, .5f);
                glints[i] = Place(finds, "Glint", glint, paint.magic, false);
                beams[i] = Place(finds, "Light", light, beacon, false);
            }
        }

        public void Dispose()
        {
            foreach (var filter in floors)
                if (filter && filter.sharedMesh) Object.Destroy(filter.sharedMesh);
            foreach (var filter in banks)
                if (filter && filter.sharedMesh) Object.Destroy(filter.sharedMesh);
        }
    }

    // Five kinds of treasure. Today the kind is only a look.
    static class Jewel
    {
        static readonly Color Gold = C(0xffc21f), Deep = C(0xd98a09), Pale = C(0xffe98a);

        public static Batch Gem()
        {
            var b = new Batch();
            b.Rod(Vector3.down * .36f, Vector3.zero, .001f, .25f, C(0xb3134f), C(0xff3f7f), 6);
            b.Rod(Vector3.zero, Vector3.up * .22f, .25f, .13f, C(0xff4f8d), C(0xffa3c4), 6);
            b.Rod(Vector3.up * .22f, Vector3.up * .23f, .13f, .001f, C(0xffc2d8), C(0xfff0f5), 6);
            b.Ring(Vector3.zero, Vector3.up, .26f, .018f, C(0xffd9e6), 6, 4);
            return b;
        }

        public static Batch Crown()
        {
            var b = new Batch();
            b.Rod(Vector3.down * .13f, Vector3.up * .03f, .27f, .29f, Deep, Gold, 20);
            b.Ring(Vector3.down * .13f, Vector3.up, .275f, .03f, Pale, 20, 5);
            b.Ring(Vector3.up * .03f, Vector3.up, .29f, .024f, Pale, 20, 5);
            for (int i = 0; i < 5; i++)
            {
                float a = i * Batch.Tau / 5;
                var dir = new Vector3(Cos(a), 0, Sin(a));
                var foot = dir * .285f + Vector3.up * .02f;
                b.Rod(foot, foot + Vector3.up * .26f + dir * .04f, .085f, .012f, Gold, Pale, 6);
                b.Puff(foot + Vector3.up * .29f + dir * .045f, Vector3.one * .045f, i % 2 == 0 ? C(0xff3f7f) : C(0x33c6ff), 7, 4);
                var gem = Quaternion.Euler(0, 36, 0) * dir * .292f - Vector3.up * .05f;
                b.Puff(gem, new Vector3(.04f, .05f, .04f), i % 2 == 0 ? C(0x33c6ff) : C(0x64e08a), 7, 4);
            }
            return b;
        }

        public static Batch Ring()
        {
            var b = new Batch();
            b.Ring(Vector3.zero, Vector3.forward, .24f, .05f, Gold, 26, 8);
            b.Rod(Vector3.up * .26f, Vector3.up * .33f, .1f, .13f, Deep, Pale, 8, true);
            b.Rod(Vector3.up * .33f, Vector3.up * .44f, .12f, .001f, C(0x1f8dff), C(0xbdf3ff), 8);
            b.Rod(Vector3.up * .27f, Vector3.up * .33f, .001f, .12f, C(0x1763c9), C(0x1f8dff), 8);
            return b;
        }

        public static Batch Goblet()
        {
            var b = new Batch();
            b.Rod(Vector3.down * .34f, Vector3.down * .3f, .19f, .16f, Deep, Gold, 16, true);
            b.Rod(Vector3.down * .3f, Vector3.down * .05f, .05f, .04f, Gold, Pale, 10);
            b.Puff(Vector3.down * .16f, new Vector3(.075f, .05f, .075f), Pale, 10, 5);
            b.Rod(Vector3.down * .05f, Vector3.up * .08f, .06f, .2f, Deep, Gold, 16);
            b.Rod(Vector3.up * .08f, Vector3.up * .3f, .2f, .22f, Gold, Pale, 16);
            b.Ring(Vector3.up * .3f, Vector3.up, .22f, .02f, Pale, 16, 5);
            b.Rod(Vector3.up * .25f, Vector3.up * .26f, .2f, .001f, C(0xb3134f), C(0xff5e8f), 16);
            for (int i = 0; i < 4; i++)
            {
                float a = i * Batch.Tau / 4;
                b.Puff(new Vector3(Cos(a) * .215f, .19f, Sin(a) * .215f), Vector3.one * .036f, C(0x33c6ff), 6, 4);
            }
            return b;
        }

        public static Batch Pearl()
        {
            var b = new Batch();
            b.Puff(Vector3.up * .02f, Vector3.one * .2f, C(0xfff3fa), 18, 12);
            b.Puff(Vector3.down * .2f, new Vector3(.3f, .08f, .26f), C(0xbc78ba), 14, 5);
            for (int i = -3; i <= 3; i++)
            {
                float a = i * .36f;
                var dir = new Vector3(Sin(a), 0, -Cos(a));
                b.Rod(Vector3.down * .2f + dir * .05f, Vector3.down * .12f + dir * .33f + Vector3.up * .1f * Cos(a),
                    .05f, .028f, C(0x925bd6), C(0xffc9ed), 5);
            }
            return b;
        }
    }
}
