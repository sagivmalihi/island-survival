using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    // The reef maze: coral gardens on walls of blue limestone.
    sealed partial class ReefGarden
    {
        // The island's builders plant their feet on ReefView.Ground, which is flat around this
        // point. Every tile grows here, and its holder carries the garden back onto the tile.
        static readonly Vector3 Nursery = new Vector3(0, 0, -40);
        const float Lane = Maze.Lane, Edge = Maze.Tile * .5f;
        // Warm corals stand out against the blue rock. Violet and a little turquoise are the accent.
        static readonly int[] Warm =
            { 0xff4360, 0xff5683, 0xf23270, 0xff6b2c, 0xff8161, 0xff9c38, 0xfda03c, 0xffb133, 0xf047a1, 0xe0478c };
        static readonly int[] Accent = { 0x774df0, 0x914bea, 0xad61fc, 0x28d7ca };
        static readonly int[] Tubes = { 0x914bea, 0x9860f1, 0xad61fc, 0x9b59e4, 0xe0478c, 0xff8a3d };
        static readonly int[] Giants = { 0xff4f8b, 0xff6b2c, 0xf23270 };
        static readonly int[] Stars = { 0xff5620, 0xff7138, 0xff6037, 0xff9955 };
        // Each side of the rim has its own colours, so the edge you face says which way you look:
        // pink to the north, violet to the east, orange to the south, coral red to the west.
        static readonly int[][] Compass =
        {
            new[] { 0xff5683, 0xff4360, 0xffb133 },
            new[] { 0xad61fc, 0x914bea, 0x28d7ca },
            new[] { 0xff9c38, 0xffb133, 0xff6b2c },
            new[] { 0xff8161, 0xe0478c, 0xf23270 }
        };
        Material bedrock, living, drifting;
        readonly Color[] mood = new Color[3];
        readonly List<(Vector3 at, float room)> taken = new List<(Vector3 at, float room)>();

        internal void MazeKit()
        {
            bedrock = paint.Material("ReefStone");
            living = paint.Material("ReefLife");
            drifting = paint.Material("ReefLife");
            drifting.SetFloat("_Motion", 1);
        }

        internal void MazeTile(Transform pivot, Tile tile)
        {
            // Only the shape matters here: the pivot turns the tile.
            var probe = new Tile { shape = tile.shape };
            var walls = MazeView.Pieces(tile.shape);
            taken.Clear();
            mood[0] = C(Warm[rng.Index(Warm.Length)]);
            mood[1] = C(Warm[rng.Index(Warm.Length)]);
            mood[2] = C(Accent[rng.Index(Accent.Length)]);

            int hero = rng.Index(walls.Count);
            Hero(probe, walls[hero], rng.Roll < .125f);
            for (int i = 0; i < walls.Count; i++)
            {
                // A post is a quarter of a block, a side a whole stretch of wall. The hero leaves
                // room for one more colony on its own wall.
                int count = i == hero ? 1 : walls[i].post ? 1 + (rng.Roll < .45f ? 1 : 0) : 2 + rng.Index(2);
                Dress(probe, walls[i], count);
            }
            Kelps(probe, walls);
            Fringes(probe);

            var holder = Group(pivot, "Garden");
            holder.localPosition = -Nursery;
            Merge(stone, holder, "Limestone", bedrock, true);
            Merge(reef, holder, "Coral", living, true);
            Merge(plants, holder, "Kelp and sea grass", drifting, false);
        }

        // A tile grows in at most two cells of each group. One draw for each group keeps it to three.
        void Merge(Batch[] group, Transform holder, string label, Material material, bool cast)
        {
            Batch all = null;
            for (int i = 0; i < group.Length; i++)
            {
                if (group[i] == null) continue;
                if (all == null) all = group[i];
                else all.Add(group[i]);
                group[i] = null;
            }
            if (all != null && all.HasFaces)
                all.Draw(paint, holder, label, material, cast).gameObject.layer = Meadow.DetailLayer;
        }

        // How deep a point of a tile lies inside its bank, as if every neighbour left its side
        // open. Where a neighbour closes it the bank is higher, so a coral seated by this sits a
        // little deeper in the rock and never floats in the water above it.
        static float Inside(Tile probe, Vector3 p)
        {
            float best = Clearance(Abs(p.x) - Lane, Abs(p.z) - Lane);
            for (int side = 0; side < 4; side++)
            {
                var step = Maze.Step(side);
                float along = p.x * step.x + p.z * step.z, across = Abs(p.x * step.z - p.z * step.x);
                // The stub of path on that side, if the tile has one, runs on into the neighbour's.
                float near = Maze.Opens(probe, side) ? Lane : Edge;
                best = Min(best, Clearance(Max(near - along, along - Edge - Maze.Wall), across - Lane));
            }
            return Min(best, Maze.Wall);
        }

        static float Clearance(float a, float b)
        {
            a = Max(0, a);
            b = Max(0, b);
            return Sqrt(a * a + b * b);
        }

        // The height of the bank at that depth, with its foot drawn back as far as it wanders on
        // average. The bumps of MazeLand.Lift follow the world, not the tile, and in the middle
        // of the board they are nil.
        static float Crest(float depth) => MazeLand.Lift(Realm.Reef, depth - .13f, 0, 0);

        // A free place on top of a piece of wall at least `deep` inside its bank, at the height
        // of the bank there. The deepest of the tries when asked, else the first that fits.
        bool Perch(Tile probe, MazeView.Wall wall, float deep, float room, int tries, bool deepest, out Vector3 at)
        {
            at = default;
            float best = -1;
            for (int i = 0; i < tries; i++)
            {
                var p = wall.centre + new Vector3(rng.Range(-wall.halfX, wall.halfX), 0, rng.Range(-wall.halfZ, wall.halfZ));
                float depth = Inside(probe, p);
                if (depth < deep || depth <= best || Crowded(p, room)) continue;
                best = depth;
                at = new Vector3(p.x, Crest(depth), p.z);
                if (!deepest) break;
            }
            if (best < 0) return false;
            taken.Add((at, room));
            return true;
        }

        bool Crowded(Vector3 p, float room)
        {
            foreach (var (at, other) in taken)
            {
                float dx = p.x - at.x, dz = p.z - at.z, gap = .8f * (room + other);
                if (dx * dx + dz * dz < gap * gap) return true;
            }
            return false;
        }

        // The tile's biggest colony, on one of its walls. About one tile in eight grows a wonder
        // instead: a giant fan, a ring of anemones or a tall pinnacle.
        void Hero(Tile probe, MazeView.Wall wall, bool wonder)
        {
            // A post is the corner of a block shared by four tiles. Any deep place on it, not the
            // deepest, keeps the heroes of the board off one grid.
            if (!Perch(probe, wall, wall.post ? .9f : .55f, .75f, 14, !wall.post, out var at)) return;
            var foot = Nursery + at;
            var coral = Cell(reef, foot);
            // On a stretch of wall a colony spreads along it. On a post it faces the middle.
            var along = wall.post ? Vector3.Cross(wall.inward, Up) : wall.halfX > wall.halfZ ? Right : Forward;
            along = (along + rng.Circle(.45f)).normalized;
            switch (wonder ? 4 + rng.Index(3) : rng.Index(4))
            {
                case 0:
                case 1:
                    Fan(coral, foot - Up * .08f, along, rng.Range(.8f, 1.1f), Hue());
                    break;
                case 2:
                    Pipes(coral, foot + Up * .02f, rng.Range(.7f, .95f), Tube());
                    break;
                case 3:
                    // Tables of plate coral stacked up a knuckle of rock.
                    var top = Limestone(Cell(stone, foot), foot - Up * .15f, .3f, rng.Range(.9f, 1.2f),
                        Dye(Chalk(), 1.06f), true);
                    for (int j = 0; j < 3; j++)
                        Plates(coral, Vector3.Lerp(foot, top, .3f + .3f * j) + along * (j == 1 ? -.2f : .2f),
                            rng.Range(.48f, .6f), Hue());
                    break;
                case 4:
                    Fan(coral, foot - Up * .1f, along, rng.Range(1.55f, 1.8f), C(Giants[rng.Index(Giants.Length)]));
                    break;
                case 5:
                    Anemones(probe, at);
                    break;
                default:
                    var crown = Pinnacle(foot - Up * .15f, rng.Range(2.2f, 2.8f), .55f, 4, .5f);
                    Fan(coral, crown - Up * .12f, along, .8f, Hue());
                    break;
            }
        }

        // Anemones in a ring around a dome of brain coral.
        void Anemones(Tile probe, Vector3 at)
        {
            var foot = Nursery + at;
            Dome(Cell(reef, foot), foot - Up * .05f, .3f, C(0xffb133));
            float spin = rng.Roll * Batch.Tau;
            for (int i = 0; i < 6; i++)
            {
                float angle = spin + i * Batch.Tau / 6;
                var p = at + new Vector3(Cos(angle), 0, Sin(angle)) * .52f;
                float depth = Inside(probe, p);
                // An anemone needs rock under it.
                if (depth < .4f) continue;
                Polyp(Nursery + new Vector3(p.x, Crest(depth) - .03f, p.z), rng.Range(.36f, .44f),
                    C(i % 2 == 0 ? 0xff527d : 0xc07ef0));
            }
        }

        // Smaller colonies cover the rest of the wall tops, each a little off from the last, so
        // the gardens of neighbouring tiles grow into one reef.
        void Dress(Tile probe, MazeView.Wall wall, int count)
        {
            if (wall.post && rng.Roll < .22f && Perch(probe, wall, .75f, .45f, 8, false, out var spire))
            {
                var crown = Pinnacle(Nursery + spire - Up * .12f, rng.Range(.8f, 1.8f), rng.Range(.3f, .42f), 2, .4f);
                Plates(Cell(reef, crown), crown - Up * .08f, rng.Range(.26f, .36f), Hue());
                count--;
            }
            for (int i = 0; i < count; i++)
            {
                if (!Perch(probe, wall, .62f, .32f, 10, false, out var at)) continue;
                var foot = Nursery + at;
                var coral = Cell(reef, foot);
                float roll = rng.Roll;
                if (roll < .46f) Plates(coral, foot - Up * .03f, rng.Range(.32f, .56f), Hue());
                else if (roll < .74f) Dome(coral, foot - Up * .06f, rng.Range(.16f, .3f), Hue());
                else if (roll < .88f) Pipes(coral, foot + Up * .02f, rng.Range(.32f, .46f), Tube());
                else Polyp(foot - Up * .02f, rng.Range(.3f, .42f), Hue());
            }
            // Knobs of bare rock keep the line of the bank from looking poured.
            if (rng.Roll < .6f && Perch(probe, wall, .5f, .2f, 6, false, out var knob))
                Knob(Nursery + knob, rng.Range(.18f, .34f));
        }

        // Kelp roots in the floor inside a bank and rises through it, so its fronds wave over
        // the wall tops.
        void Kelps(Tile probe, List<MazeView.Wall> walls)
        {
            int count = rng.Roll < .25f ? 0 : rng.Roll < .7f ? 1 : 2;
            for (int i = 0; i < count; i++)
                if (Perch(probe, walls[rng.Index(walls.Count)], .55f, .2f, 8, false, out var at))
                    // The lens swims 4 m up: kelp that reached it would hang across the picture.
                    Kelp(Nursery + new Vector3(at.x, 0, at.z), rng.Range(2.7f, 3.3f));
        }

        // Where the path meets a bank, sea grass, shells and starfish gather here and there.
        void Fringes(Tile probe)
        {
            for (int side = 0; side < 4; side++)
            {
                var step = Maze.Step(side);
                var outward = new Vector3(step.x, 0, step.z);
                var along = new Vector3(step.z, 0, -step.x);
                if (!Maze.Opens(probe, side))
                    Fringe(outward * Lane - along * Lane, outward * Lane + along * Lane, -outward);
                else
                {
                    // A stub of path runs between two posts, with a bank on either hand.
                    Fringe(outward * Lane + along * Lane, outward * Edge + along * Lane, -along);
                    Fringe(outward * Lane - along * Lane, outward * Edge - along * Lane, along);
                }
            }
        }

        void Fringe(Vector3 from, Vector3 to, Vector3 into)
        {
            float length = Vector3.Distance(from, to);
            var along = (to - from) / length;
            for (float s = rng.Range(0, .6f); s < length; s += rng.Range(.4f, 1.15f))
            {
                if (rng.Roll < .36f) continue;
                var p = from + along * s + into * rng.Range(-.06f, .42f);
                // A treasure floats over the middle of the tile.
                if (p.x * p.x + p.z * p.z < 1.3f * 1.3f) continue;
                var foot = Nursery + p;
                float roll = rng.Roll;
                if (roll < .5f)
                {
                    float size = rng.Range(.16f, .32f);
                    Grass(foot, size);
                    if (rng.Roll < .4f) Grass(foot + along * rng.Range(-.28f, .28f) + into * .1f, size * .7f);
                }
                else if (roll < .68f) Shells(foot);
                else if (roll < .78f) Plates(Cell(reef, foot), foot + into * .04f, rng.Range(.16f, .28f), Hue());
                else if (roll < .86f) Star(foot + into * .08f, rng.Range(.11f, .19f), C(Stars[rng.Index(Stars.Length)]));
                else if (roll < .94f) Knob(foot, rng.Range(.08f, .17f));
                else Kelp(foot - into * .1f, rng.Range(1.3f, 2));
            }
        }

        void Shells(Vector3 foot)
        {
            var b = Cell(reef, foot);
            for (int i = 2 + rng.Index(3); i > 0; i--)
            {
                float width = rng.Range(.04f, .09f);
                var tint = Color.Lerp(C(0xad826f), C(0xf2dec1), rng.Roll);
                b.Puff(foot + rng.Circle(rng.Range(0, .2f)) + Up * .01f, new Vector3(width, width * .36f, width * .56f),
                    tint, 6, 3, .129f, 0, Quaternion.Euler(0, rng.Roll * 360, 0));
            }
        }

        // A finger of limestone with cups of coral on its flanks. Returns its top.
        Vector3 Pinnacle(Vector3 foot, float height, float radius, int shelves, float cup)
        {
            var crown = Limestone(Cell(stone, foot), foot, radius, height, Dye(Chalk(), 1.06f), true);
            var coral = Cell(reef, foot);
            float spin = rng.Roll * Batch.Tau;
            for (int j = 0; j < shelves; j++)
            {
                float angle = spin + j * 2.4f;
                var dir = new Vector3(Cos(angle), 0, Sin(angle));
                var shelf = Vector3.Lerp(foot, crown, (j + 1.2f) / (shelves + 1.4f)) + dir * (.72f * radius);
                Plates(coral, shelf, cup * rng.Range(.8f, 1.2f), Hue());
            }
            return crown;
        }

        // Brain coral: a low, lumpy dome.
        void Dome(Batch b, Vector3 at, float radius, Color color) =>
            b.Puff(at + Up * (radius * .1f), new Vector3(radius, radius * .62f, radius * rng.Range(.78f, 1)), color,
                9, 4, .1f, 0, Quaternion.Euler(0, rng.Roll * 360, 0));

        // A knob of the bank's own rock.
        void Knob(Vector3 at, float radius) =>
            Cell(stone, at).Puff(at - Up * (radius * .25f), new Vector3(radius, radius * .55f, radius * .85f),
                Dye(Chalk(), 1.06f), 8, 4, .16f, 0, Quaternion.Euler(0, rng.Roll * 360, 0));

        // The island's anemone has seventeen tentacles. This one has nine, so a ring of them
        // fits in what one tile can draw.
        void Polyp(Vector3 root, float size, Color color)
        {
            var b = Cell(plants, root);
            var stem = Tip(C(0xa32287), 0);
            var tip = Tip(color, size * .28f);
            var bulb = Tip(C(0xffce7c), size * .28f);
            b.Puff(root, size * new Vector3(.5f, .2f, .5f), stem, 8, 3, .08f);
            float spin = rng.Roll * Batch.Tau;
            for (int i = 0; i < 9; i++)
            {
                float u = (i + .5f) / 9, angle = spin + i * 2.4f;
                var dir = new Vector3(Cos(angle), 0, Sin(angle));
                var at = root + size * u * .5f * dir;
                var end = at + size * (Up * (.85f - .38f * u) + dir * (.16f + .3f * u));
                b.Rod(at, end, size * .1f, size * .055f, stem, tip, 5);
                b.Puff(end, new Vector3(.09f, .11f, .09f) * size, bulb, 5, 2);
            }
        }

        // Most colonies take the colours of their own garden, a few any warm colour.
        Color Hue()
        {
            float roll = rng.Roll;
            return roll < .4f ? mood[0] : roll < .7f ? mood[1] : roll < .82f ? mood[2] : C(Warm[rng.Index(Warm.Length)]);
        }

        Color Tube() => C(Tubes[rng.Index(Tubes.Length)]);

        internal void MazeRim(Transform parent)
        {
            NorthGate();
            EastOrgan();
            Spires();
            Lip();
            KelpBeds();
            // The rim keeps the island's cells, so the camera skips the far side of the board.
            // Stone and coral are drawn out to the far plane: they close the view.
            Spill(stone, parent, "Rim limestone", bedrock, true, false);
            Spill(reef, parent, "Rim coral", living, true, false);
            Spill(plants, parent, "Rim kelp", drifting, false, true);
            Beyond(parent);
        }

        void Spill(Batch[] group, Transform parent, string label, Material material, bool cast, bool detail)
        {
            for (int i = 0; i < group.Length; i++)
            {
                var batch = group[i];
                group[i] = null;
                if (batch == null || !batch.HasFaces) continue;
                var drawn = batch.Draw(paint, parent, label, material, cast);
                if (detail) drawn.gameObject.layer = Meadow.DetailLayer;
            }
        }

        // The top of the rim bank, as MazeView builds it.
        static Vector3 OnBank(Vector3 p, float up = 0) =>
            new Vector3(p.x, MazeLand.Ground(new Point(p.x, p.z)) + MazeLand.Lift(Realm.Reef, 3, p.x, p.z) + up, p.z);

        // A point on the square `reach` out from the middle of the board. As `s` runs from 0 to 4
        // it walks clockwise from the north-west corner.
        static Vector3 Around(float s, float reach)
        {
            float u = (s - FloorToInt(s)) * 2 - 1;
            return (FloorToInt(s) & 3) switch
            {
                0 => new Vector3(u * reach, 0, reach),
                1 => new Vector3(reach, 0, -u * reach),
                2 => new Vector3(-u * reach, 0, -reach),
                _ => new Vector3(-reach, 0, u * reach)
            };
        }

        // The two landmarks keep their ground to themselves.
        static bool Gate(Vector3 p, float radius) => Abs(p.x) < 7 + radius && p.z > 30 && p.z < 39;
        static bool Organ(Vector3 p, float radius) => new Vector2(p.x - 36, p.z).magnitude < 4.5f + radius;

        void Hues(Vector3 p)
        {
            var set = Compass[Abs(p.z) >= Abs(p.x) ? (p.z > 0 ? 0 : 2) : (p.x > 0 ? 1 : 3)];
            for (int i = 0; i < 3; i++) mood[i] = C(set[i]);
        }

        // Beyond the middle of the north side a great pink arch frames open water.
        void NorthGate()
        {
            Hues(Vector3.forward);
            var left = OnBank(new Vector3(-4.6f, 0, 34), -.2f);
            var right = OnBank(new Vector3(4.6f, 0, 34), -.2f);
            foreach (var foot in new[] { left, right })
            {
                Limestone(Cell(stone, foot), foot - Up * .3f, 1.8f, 3.2f, Chalk(), true);
                for (int j = 0; j < 3; j++)
                {
                    float angle = rng.Roll * Batch.Tau;
                    var dir = new Vector3(Cos(angle), 0, Sin(angle));
                    Plates(Cell(reef, foot), foot + dir * 1.7f + Up * (.6f + .8f * j), rng.Range(.7f, 1), Hue());
                }
            }
            Arch(left, right, 1.35f);
            var top = (left + right) * .5f + Up * (1.71f + 3.48f + .7f);
            Fan(Cell(reef, top), top, Right, 2.2f, C(0xff4f8b));
        }

        // Beyond the middle of the east side violet pipes rise from a mound ringed with
        // turquoise cups.
        void EastOrgan()
        {
            Hues(Vector3.right);
            var centre = OnBank(new Vector3(36, 0, 0), -.5f);
            var coral = Cell(reef, centre);
            var top = Limestone(Cell(stone, centre), centre, 3.4f, 1.9f, Chalk(), false);
            Pipes(coral, top - Up * .25f, 2.7f, C(0x9b59e4));
            Pipes(coral, top + new Vector3(-1.2f, -.55f, 1.5f), 1.9f, C(0xad61fc));
            Pipes(coral, top + new Vector3(-.8f, -.6f, -1.7f), 2.1f, C(0x7d4df0));
            for (int i = 0; i < 8; i++)
            {
                float angle = i * Batch.Tau / 8 + rng.Range(-.2f, .2f);
                var dir = new Vector3(Cos(angle), 0, Sin(angle));
                Plates(coral, centre + dir * 2.75f + Up * rng.Range(.5f, .8f), rng.Range(.9f, 1.25f),
                    C(i % 3 == 0 ? 0x21d4bd : 0x28d7ca));
            }
            // A row of anemones at its foot faces the board.
            for (int i = 0; i < 6; i++)
            {
                float angle = PI + (i - 2.5f) * .3f;
                Polyp(OnBank(centre + new Vector3(Cos(angle), 0, Sin(angle)) * 3.5f, -.05f), rng.Range(.5f, .65f),
                    C(i % 2 == 0 ? 0xff527d : 0xc07ef0));
            }
        }

        // A ring of tall pinnacles stands on the rim with open water between them. More stand
        // near the board, where the camera sees them over the walls.
        void Spires()
        {
            for (float s = 0; s < 4;)
            {
                float radius = rng.Range(1.2f, 3);
                s += (radius + rng.Range(1.5f, 5)) / 74;
                if (s >= 4) break;
                float reach = Lerp(31.5f + radius, 44 - radius * .5f, rng.Roll * rng.Roll);
                var p = Around(s, reach);
                s += radius / 74;
                if (rng.Roll < .2f || Gate(p, radius) || Organ(p, radius)) continue;
                Hues(p);
                float height = rng.Range(4, 10);
                var crown = Pinnacle(OnBank(p, -.4f), height, radius, 2 + rng.Index(2), radius * .45f);
                var coral = Cell(reef, crown);
                Plates(coral, crown - Up * .2f, radius * .55f, Hue());
                if (height > 7.5f)
                    Fan(coral, crown - Up * .1f, Tangent(p), radius * .45f + .5f, Hue());
            }
        }

        static Vector3 Tangent(Vector3 p) => Abs(p.z) >= Abs(p.x) ? Right : Forward;

        // Colonies line the inner edge of the rim like the tops of the maze walls.
        void Lip()
        {
            for (float s = rng.Range(0, .02f); s < 4; s += rng.Range(1.3f, 3) / 65)
            {
                var p = Around(s, rng.Range(31.4f, 33.8f));
                if (Organ(p, 0)) continue;
                Hues(p);
                var at = OnBank(p);
                var coral = Cell(reef, at);
                float roll = rng.Roll;
                if (roll < .36f) Plates(coral, at - Up * .05f, rng.Range(.4f, .75f), Hue());
                else if (roll < .58f) Dome(coral, at - Up * .08f, rng.Range(.22f, .45f), Hue());
                else if (roll < .7f)
                    Fan(coral, at - Up * .1f, (Tangent(p) + rng.Circle(.4f)).normalized, rng.Range(.6f, .95f), Hue());
                else if (roll < .8f) Pipes(coral, at, rng.Range(.45f, .75f), Tube());
                else if (roll < .88f) Polyp(at - Up * .04f, rng.Range(.4f, .6f), Hue());
                else Knob(at, rng.Range(.3f, .6f));
            }
        }

        // Kelp forests rise from the floor inside the rim and wave above it.
        void KelpBeds()
        {
            for (int i = 0; i < 14; i++)
            {
                var centre = Around((i + rng.Range(.15f, .85f)) * 4 / 14f, rng.Range(33.5f, 40));
                if (!Gate(centre, 2) && !Organ(centre, 2)) Bed(centre, 3 + rng.Index(4));
            }
            // The gate stands between two forests, the organ in front of one.
            Bed(new Vector3(-9.5f, 0, 34.5f), 4);
            Bed(new Vector3(9.5f, 0, 34.5f), 4);
            Bed(new Vector3(41, 0, -3), 5);
        }

        void Bed(Vector3 centre, int count)
        {
            for (int i = 0; i < count; i++)
                Kelp(centre + rng.Circle(rng.Range(0, 2.4f)), rng.Range(6, 8));
        }

        // Paler pinnacles far out make a second plane of depth. The water swallows them before
        // the far plane of the camera.
        void Beyond(Transform parent)
        {
            var far = new Batch();
            var tops = new Batch();
            for (float s = rng.Range(0, .02f); s < 4; s += rng.Range(5, 9) / 104)
            {
                float width = rng.Range(2.2f, 4.6f);
                var foot = Around(s, rng.Range(46 + width * .5f, 58)) - Up * 3;
                var pale = Color.Lerp(C(0x56789f), C(0x86a6c8), rng.Roll);
                var crown = Limestone(far, foot, width, rng.Range(9, 16), pale, true);
                if (rng.Roll < .45f)
                    Plates(tops, crown - Up * .5f, width * .7f, Color.Lerp(C(0x2f8e8b), C(0xb05a86), rng.Roll));
            }
            far.Draw(paint, parent, "Far pinnacles", bedrock, false);
            tops.Draw(paint, parent, "Far coral", living, false);
        }
    }
}
