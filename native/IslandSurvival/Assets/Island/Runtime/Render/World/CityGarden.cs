using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;
using Spray = Island.World.TreeMesh.Spray;

namespace Island.World
{
    public sealed partial class CityView
    {
        static Color Leaf(Scatter rng) => Color.Lerp(C(0x2c7141), C(0xb8cf41), rng.Roll);

        // Ivy rooted on a cornice. The side shoots curl out from a stem that
        // remains attached when the tips move in the breeze.
        static void Drape(Front wall, TreeMesh ivy, Scatter rng, float u, float y, float depth,
            float length, bool bloom)
        {
            int count = Max(2, CeilToInt(length / .31f));
            float slope = rng.Range(-.12f, .12f);
            var p = wall.P(u, y, depth);
            for (int j = 0; j < count; j++)
            {
                float t = j / (float)count;
                u += slope + rng.Range(-.114f, .104f);
                var next = wall.P(u, y - (j + 1) * length / count, depth + rng.Range(-.061f, .061f));
                Bar(wall.b, p, next, .026f, C(0x667538), 4);
                for (int side = -1; side <= 1; side += 2)
                {
                    var tip = wall.x * side * rng.Range(.12f, .56f) + wall.n * rng.Range(.05f, .27f)
                        - up * rng.Range(.23f, .66f);
                    float scale = 1.21f - .59f * t;
                    ivy.Fan(side > 0 ? Spray.Laurel : Spray.Fern, p, scale * tip,
                        (wall.x - side * up * .32f) * (.65f * scale), wall.n, Leaf(rng), .074f, .48f);
                }
                if (bloom && rng.Roll < .35f)
                    ivy.Fan(Spray.Blossom, p, wall.n * .27f - up * .54f, wall.x * .54f, wall.n,
                        Color.Lerp(C(0xffdda1), C(0xfe8bd4), rng.Roll), .086f, .69f);
                p = next;
            }
        }

        void Garden(GameState state)
        {
            var bark = paint.Material("Bark");
            const int grid = 6;
            const float span = Forest.Radius * 2 / grid;
            for (int tile = 0; tile < grid * grid; tile++)
            {
                var rng = new Scatter(1286 + 279 * tile);
                float x = (tile % grid - grid / 2) * span, z = (tile / grid - grid / 2) * span;
                var wood = new TreeMesh();
                var green = new TreeMesh();
                var herbs = new Batch();
                var rubble = new Batch();
                int trees = 0;
                bool Here(Point p) => p.x >= x && p.x < x + span && p.z >= z && p.z < z + span;
                foreach (var o in state.obstacles)
                {
                    if (!Here(o.at)) continue;
                    if (o.kind == ObstacleKind.Tree)
                    {
                        bool jacaranda = o.at.z < -18 || o.at.x < -3 && o.at.z > 0 || o.at.z > 18;
                        StreetTree(wood, green, o, rng, jacaranda);
                        trees++;
                    }
                    if (o.kind == ObstacleKind.Stone)
                    {
                        var at = At(o.at);
                        for (int i = 0; i < 13; i++)
                        {
                            float r = i == 0 ? o.radius * .78f : rng.Range(.097f, .29f);
                            var p = at + rng.Circle(i == 0 ? 0 : rng.Range(r, o.radius * 1.26f));
                            rubble.Box(p + up * (.24f * r), new Vector3(1.59f, .99f, 1.26f) * r,
                                Dye(i % 4 == 0 ? C(0xb56541, Plaster) : Limestone, rng.Range(.68f, 1.08f)),
                                Turn(up, rng.Range(0, 360)) * Turn(right, rng.Range(-24, 24)) * Turn(forward, rng.Range(-21, 21)));
                        }
                    }
                    if (o.kind == ObstacleKind.Building) continue;
                    for (int j = 0; j < 8; j++)
                    {
                        var offset = rng.Circle(o.radius + rng.Range(.08f, .62f));
                        var point = o.at + new Point(offset.x, offset.z);
                        if (j == 1) Leaves.Flowers(herbs, rng, At(point), rng.Range(.45f, .79f), Leaf(rng));
                        else Tuft(herbs, rng, At(point), rng.Range(.21f, .54f));
                    }
                }

                for (int i = 0; i < 1560; i++)
                {
                    var p = new Point(x + rng.Roll * span, z + rng.Roll * span);
                    if (p.Length > Forest.Radius) continue;
                    float edge = BlockDistance(p);
                    if (edge < .04f) continue;
                    float d = City.TrailDistance(p);
                    float track = Abs(p.x - Track(p.z).x);
                    bool rail = p.z < 22 && Abs(track - .71f) < .27f;
                    if (edge > 1.6f && p.Length < Forest.Radius - 2.3f && !rail && (d < 1.76f || rng.Roll > .26f)) continue;
                    float size = rng.Range(.14f, .45f) * (rail ? .58f : 1);
                    Tuft(herbs, rng, At(p), size);
                    if (i % 15 == 0 && !rail)
                        Leaves.Flowers(herbs, rng, At(p), rng.Range(.38f, .7f), Leaf(rng));
                    else if (i % 11 == 0 && !rail)
                        Leaves.Rosette(herbs, rng, At(p), rng.Range(.35f, .68f), Leaf(rng));
                }
                if (trees > 0)
                {
                    wood.Draw(root, paint, "Plane trees", bark);
                    green.Draw(root, paint, "Street canopies", canopy);
                }
                if (herbs.Count != 0)
                    herbs.Draw(paint, root, "Pavement garden", understory).gameObject.layer = Meadow.DetailLayer;
                if (rubble.Count > 0) Draw(rubble, "Fallen masonry");
            }
            Conservatory();
        }

        static void Tuft(Batch b, Scatter rng, Vector3 p, float size)
        {
            var tint = Leaf(rng);
            for (int i = 0; i < 5; i++)
            {
                var dir = rng.Circle(1);
                var foot = p + dir * rng.Range(.044f, .185f) - up * .013f;
                var edge = Cross(up, dir) * rng.Range(.017f, .036f);
                var tip = (dir * rng.Range(.14f, .82f) + up * rng.Range(.43f, 1.23f)) * size;
                var n = (up + dir).normalized;
                int k = b.Vertex(foot - edge, n, Paint.Tip(Dye(tint, .41f), 0));
                b.Vertex(foot + edge, n, Paint.Tip(Dye(tint, .41f), 0));
                b.Vertex(foot + tip * .47f + up * .062f - edge * .86f, n, Paint.Tip(tint, .29f));
                b.Vertex(foot + tip * .47f + up * .062f + edge * .86f, n, Paint.Tip(tint, .29f));
                b.Vertex(foot + tip, n, Paint.Tip(Dye(tint, 1.21f), size * 1.6f));
                b.Quad(k, k + 1, k + 3, k + 2);
                b.Tri(k + 2, k + 3, k + 4);
            }
        }

        static void StreetTree(TreeMesh trunk, TreeMesh crown, Obstacle o, Scatter rng, bool pink)
        {
            var foot = At(o.at);
            float r = o.radius, h = rng.Range(4.82f, 7.21f);
            var top = foot + up * h + rng.Circle(1.03f);
            // Keep a clear window down the avenue towards the station clock.
            bool avenue = foot.x > 0 && foot.x < 5 && foot.z < -8;
            if (avenue) top += right * .84f;
            var wood = C(0xf4dac4);
            var lower = foot + up * (h * .43f);
            var upper = top - up * (h * .5f) + rng.Circle(.64f);
            trunk.Stem(foot - .12f * up, lower, upper, top, r * 1.11f, .069f, Dye(wood, .66f), wood, 11, 13, .091f);
            float turn = rng.Range(0, Batch.Tau);
            for (int j = 0; j < 6; j++)
            {
                var dir = Radial(turn + j * 2.4f);
                var joint = TreeMesh.Bezier(foot - .12f * up, lower, upper, top, .38f + .054f * j);
                var end = j == 5 ? top : joint + up * rng.Range(1.34f, 2.51f) + dir * rng.Range(1.76f, 2.63f);
                if (avenue) end.x = Max(3.46f, end.x);
                var side = Cross(up, dir);
                if (j < 5)
                    trunk.Stem(joint, joint + dir * .72f + up * .61f, end - .85f * up + side * .58f, end,
                        r * .43f, .028f, wood, wood, 6, 7, .065f);
                trunk.Stem(foot + dir * r * .45f + up * .9f, foot + dir * r + up * .38f,
                    foot + dir * (r + .25f), foot + dir * (r + .62f) - up * .056f, r * .37f, .029f, wood, wood, 4, 6, .073f);
                float size = rng.Range(1.32f, 2.12f);
                for (int k = 0; k < 26; k++)
                {
                    float y = (k + .5f) / 13 - 1;
                    var toward = Radial(k * 2.4f + j);
                    var shoot = (toward * Sqrt(1 - y * y) + up * (y * .71f - .15f)) * size;
                    var across = Cross(up, toward) + up * rng.Range(-.71f, .65f);
                    bool flower = pink && rng.Roll < .49f;
                    var color = flower ? Color.Lerp(C(0xff98b5), C(0xffeff6), rng.Roll) : Leaf(rng);
                    var kind = flower ? Spray.Blossom : k % 3 == 0 ? Spray.Fern : Spray.Laurel;
                    var n = (toward * .81f + up * (y + .61f)).normalized;
                    crown.Fan(kind, end + shoot * .18f, shoot * rng.Range(.69f, 1.03f),
                        across * (size * rng.Range(.67f, 1.17f)), n, Dye(color, .9f + .23f * y), .17f * size);
                }
            }
            for (int i = 0; i < 46; i++)
            {
                var d = rng.Circle(rng.Range(.64f, 3.4f));
                var pos = At(o.at + new Point(d.x, d.z), .019f);
                var x = rng.Circle(rng.Range(.043f, .082f));
                var color = pink ? C(0xff92b3) : Color.Lerp(C(0xfab846), C(0xb34524), rng.Roll);
                crown.Petal(pos, x, Cross(x, up) * .52f, color, i % 3 == 0 ? rng.Range(1.92f, 4.16f) : 0);
            }
        }

        void Conservatory()
        {
            var b = new Batch();
            var growth = new TreeMesh();
            var rng = new Scatter(815);
            var p = Flat(City.Fountain);
            b.Rod(p, p + up * .48f, 1.69f, 1.57f, Slate, Limestone, 24, true);
            b.Ring(p + up * .54f, up, 1.55f, .144f, Chalk, 28, 6);
            b.Rod(p + up * .47f, p + up * .491f, 1.5f, 1.5f, Copper, DarkGlass, 28, true);
            b.Rod(p + up * .49f, p + up * 1.56f, .48f, .25f, Teal, Copper, 12, true);
            b.Ring(p + up * 1.46f, up, .31f, .083f, Gold);
            var sphere = new Batch();
            sphere.Puff(zero, .36f * one, Gold, 14, 9);
            sphere.Ring(zero, new Vector3(.5f, .8f, .1f), .91f, .069f, Brass, 32, 6);
            sphere.Ring(zero, new Vector3(.5f, -.54f, .61f), 1.02f, .041f, Copper, 32, 5);
            sphere.Puff(forward * .93f, .117f * one, Honey);
            orrery = sphere.Draw(paint, root, "Clockwork sun", architecture);
            orrery.localPosition = p + up * 2.37f;

            var last = zero;
            int i = 0;
            foreach (var site in City.Garden)
            {
                var at = Flat(site);
                float h = i == 1 || i == 2 ? 4.81f : 3.81f;
                b.Rod(at, at + up * h, .47f, .36f, Limestone, Chalk, 12, true, .083f);
                b.Box(at + up * .29f, one * 1.04f, Slate);
                b.Box(at + up * h, new Vector3(1.05f, .32f, 1.01f), Chalk);
                if (i > 0 && i != 3)
                {
                    var axis = (at - last).normalized;
                    var facing = Cross(axis, up);
                    var wall = new Front(b, (last + at) * .5f + facing * .36f, facing);
                    float r = (at - last).magnitude * .5f - .28f;
                    Arch(wall, 0, 3.62f, .07f, .75f, r, .43f, Limestone, 14);
                    Drape(wall, growth, rng, -.82f, 4.91f, .15f, 2.77f, true);
                    Drape(wall, growth, rng, 1.21f, 4.76f, .16f, 2.11f, false);
                }
                last = at;
                i++;
            }
            Draw(b, "Ruined conservatory", growth);
        }
    }
}
