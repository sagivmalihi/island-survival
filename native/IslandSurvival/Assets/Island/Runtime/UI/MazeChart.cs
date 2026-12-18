using System;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    // The map of the maze. This is the one place where the tiles show as tiles.
    // The board fills the element exactly: tile (column, row) is a square of Size / 10,
    // with column 0 on the left and row 0 at the bottom (north is up).
    public sealed class MazeChart
    {
        public readonly VisualElement root;
        public readonly float Size;
        readonly bool large;
        readonly float cell;
        readonly VisualElement board, pointer;
        readonly VisualElement[] hunters = new VisualElement[Maze.Hunters];
        readonly Stamp[] faces = new Stamp[Maze.Hunters];
        readonly Stamp[] finds;
        readonly Point[] places = new Point[Maze.Hunters];
        readonly int[] steps = new int[Maze.Count];
        // What the board layer shows now, so a frame that changes none of it paints nothing.
        readonly Tile[] drawn = new Tile[Maze.Count];
        readonly bool[] lit = new bool[Maze.Count];
        // The board the preview was made from, to know when to make it again.
        readonly Tile[] basis = new Tile[Maze.Count];
        Tile basisSpare;
        GameState current;
        MazeBoard shown, after;
        Push? planned;
        Push motion;
        bool sliding, previewing, stale = true;
        float progress = 1;

        // Ground in the gaps, the walls of a tile, and a path out of reach: forest, reef, city.
        static readonly int[] Ground = { 0x1d4a2a, 0x0a3a5c, 0x6a4b35 };
        static readonly int[] Walls = { 0x3d7a3a, 0x1b6b90, 0xb5835a };
        static readonly int[] Trails = { 0x75a058, 0x4f9bb0, 0xcfa476 };
        static readonly Color Rim = C(0xffb52e), Glow = C(0xfff4c8), Navy = C(0x123852), Tint = C(0xffa53a);

        public MazeChart(VisualElement parent, float size, bool large)
        {
            Size = size;
            this.large = large;
            cell = size / Maze.Side;
            root = Make(parent, large ? "Maze board" : "Maze minimap");
            Pos(root, 0, 0, size, size);
            // Tiles that slide off the edge are cut at the board. Hunters are not, so one
            // standing at the edge keeps its whole marker.
            var clip = Make(root, "Board");
            Fill(clip);
            clip.style.overflow = Overflow.Hidden;
            board = Make(clip, "Tiles");
            Fill(board);
            board.generateVisualContent += Paint;
            if (large)
            {
                finds = new Stamp[Maze.Treasures];
                for (int i = 0; i < finds.Length; i++)
                {
                    finds[i] = IconAt(clip, Icon.Gem, 0, 0, cell * .6f);
                    Show(finds[i], false);
                }
            }
            var layer = Make(root, "Hunters");
            Fill(layer);
            for (int i = Maze.Hunters - 1; i >= 1; i--)
                hunters[i] = Pin(layer, i, large ? 26 : 11, IslandMap.RivalColor(i - 1));
            // The person's arrow sits behind the person's marker and turns with them.
            float d = large ? 34 : 16, s = large ? 17 : 9, span = d + 2 * s;
            pointer = Make(layer, "Facing");
            Pos(pointer, -span / 2, -span / 2, span, span);
            IconAt(pointer, Icon.Target, span / 2, s * .62f, s, Cream);
            Show(pointer, false);
            hunters[0] = Pin(layer, 0, d, Teal);
        }

        // Treasures this device's hunter can reach on the board as drawn.
        public int Reachable { get; private set; }
        // The slot this device plays. Its marker is the large teal one with the arrow.
        public int Seat;

        // Marker 0 is mine. The others keep their slot order, and so their colours.
        int Mark(int slot) => slot == Seat ? 0 : slot < Seat ? slot + 1 : slot;

        VisualElement Pin(VisualElement parent, int slot, float d, Color fill)
        {
            // A dark rim keeps the marker apart from the light paths it stands on.
            float o = large ? 2 : 1.2f, edge = large ? 3 : 1.6f;
            var pin = Box(parent, -d / 2 - o, -d / 2 - o, d + 2 * o, d + 2 * o, Navy, d / 2 + o, "Hunter " + slot);
            var face = Box(pin, o, o, d, d, fill, d / 2, "Face");
            Edge(face, edge, Cream);
            if (large)
                faces[slot] = IconAt(face, slot == 0 ? Icon.Person : Icon.Robot, d / 2 - edge, d / 2 - edge, d * .74f, Cream);
            Show(pin, false);
            return pin;
        }

        // Draw this state. With a preview, draw the board as it would be after that push.
        public void Refresh(GameState state, Push? preview = null)
        {
            var b = state?.maze;
            if (b?.tiles == null || state.players == null || state.players.Length == 0)
                return;
            if (state != current)
            {
                current = state;
                stale = true;
                if (large)
                    for (int i = 0; i < Maze.Hunters && i < state.players.Length; i++)
                        faces[Mark(i)].Change(state.players[i].npc ? Icon.Robot : Icon.Person);
            }
            var view = b;
            bool planning = preview.HasValue;
            if (preview is Push push)
            {
                // Copy and shift only when the push or the board under it changes.
                bool moved = Moved(b);
                if (after == null || planned == null || !Same(planned.Value, push) || moved)
                {
                    after ??= Maze.Copy(b);
                    Array.Copy(b.tiles, after.tiles, Maze.Count);
                    after.spare = b.spare;
                    after.side = b.side;
                    after.line = b.line;
                    Maze.Shift(after, push);
                }
                planned = push;
                view = after;
            }
            else
                planned = null;
            bool slide = !planning && b.phase == Phase.Sliding && b.side >= 0;
            float t = slide ? Mathf.SmoothStep(0, 1, 1 - b.slideTicks / (float)Maze.SlideTicks) : 1;
            var move = planning ? planned.Value : new Push(b.side, b.line, 0);

            int count = Mathf.Min(Maze.Hunters, state.players.Length);
            for (int i = 0; i < count; i++)
            {
                var p = state.players[i].position;
                places[i] = planning ? Maze.Ride(after, move, p) : p;
            }
            Maze.Flood(view, Maze.Cell(places[Seat]), steps);

            bool change = stale || slide != sliding || t != progress || planning != previewing ||
                (planning && !Same(move, motion)) || view != shown;
            int found = 0;
            for (int i = 0; i < Maze.Count; i++)
            {
                var tile = view.tiles[i];
                bool on = steps[i] >= 0;
                if (on && tile.loot != Loot.None)
                    found++;
                if (on == lit[i] && Same(tile, drawn[i]))
                    continue;
                lit[i] = on;
                drawn[i] = tile;
                change = true;
            }
            Reachable = found;
            if (change)
            {
                stale = false;
                shown = view;
                sliding = slide;
                previewing = planning;
                progress = t;
                motion = move;
                board.MarkDirtyRepaint();
                if (large)
                    PlaceFinds();
            }

            // Markers move as transforms, so walking never repaints the board.
            for (int i = 0; i < Maze.Hunters; i++)
            {
                var pin = hunters[Mark(i)];
                if (i >= count)
                {
                    Show(pin, false);
                    continue;
                }
                Vector2 at = Pixel(places[i]);
                float alpha = 1;
                int where = Maze.Cell(places[i]);
                if (sliding && Maze.OnLine(motion, where))
                {
                    at += Way(motion.side) * (1 - progress) * cell;
                    // A hunter who rode off the far end comes back in with the new tile.
                    if (where == Maze.Entry(motion))
                        alpha = progress;
                }
                pin.style.translate = new Translate(at.x, at.y, 0);
                pin.style.opacity = alpha;
                Show(pin, true);
                if (i != Seat)
                    continue;
                pointer.style.translate = new Translate(at.x, at.y, 0);
                pointer.style.opacity = alpha;
                var facing = state.players[Seat].facing;
                Tilt(pointer, Mathf.Rad2Deg * Mathf.Atan2(facing.x, facing.z));
                Show(pointer, true);
            }
        }

        bool Moved(MazeBoard b)
        {
            bool moved = !Same(b.spare, basisSpare);
            basisSpare = b.spare;
            for (int i = 0; i < Maze.Count; i++)
            {
                if (Same(b.tiles[i], basis[i]))
                    continue;
                basis[i] = b.tiles[i];
                moved = true;
            }
            return moved;
        }

        static bool Same(Tile a, Tile b) => a.id == b.id && a.turn == b.turn && a.loot == b.loot;
        static bool Same(Push a, Push b) => a.side == b.side && a.line == b.line && a.turn == b.turn;

        Vector2 Pixel(Point p) => new Vector2((p.x + Maze.Half) * cell / Maze.Tile, (Maze.Half - p.z) * cell / Maze.Tile);
        Vector2 Spot(int index) => new Vector2((index % Maze.Side + .5f) * cell, Size - (index / Maze.Side + .5f) * cell);

        // The direction of a side on screen. North is up.
        static Vector2 Way(int side) => side switch
        {
            Maze.North => new Vector2(0, -1),
            Maze.East => new Vector2(1, 0),
            Maze.South => new Vector2(0, 1),
            _ => new Vector2(-1, 0)
        };

        bool Gliding(int index) => sliding && Maze.OnLine(motion, index);

        // Tiles on the sliding line start back toward the side they came from, then glide home.
        Vector2 Centre(int index) => Gliding(index) ? Spot(index) + Way(motion.side) * (1 - progress) * cell : Spot(index);

        // The tile that fell off leaves past the far end.
        Vector2 Fallen => Spot(Maze.Exit(motion)) + Way(motion.side ^ 2) * progress * cell;

        bool Tinted(int index) => previewing && Maze.OnLine(motion, index);

        void PlaceFinds()
        {
            int n = 0;
            for (int i = 0; i < Maze.Count && n < finds.Length; i++)
                if (shown.tiles[i].loot != Loot.None)
                    Find(finds[n++], shown.tiles[i].loot, Centre(i), lit[i], 1);
            var spare = current.maze.spare;
            if (sliding && spare.loot != Loot.None && n < finds.Length)
                Find(finds[n++], spare.loot, Fallen, false, 1 - progress);
            for (; n < finds.Length; n++)
                Show(finds[n], false);
        }

        static void Find(Stamp stamp, Loot loot, Vector2 at, bool reach, float alpha)
        {
            stamp.Change(Stamp.LootIcon(loot));
            stamp.style.translate = new Translate(at.x, at.y, 0);
            Scale(stamp, reach ? 1 : .78f);
            stamp.style.opacity = (reach ? 1 : .55f) * alpha;
            Show(stamp, true);
        }

        void Paint(MeshGenerationContext context)
        {
            if (shown == null || current == null)
                return;
            var pen = context.painter2D;
            int realm = Mathf.Clamp((int)current.realm, 0, Ground.Length - 1);
            Color wall = C(Walls[realm]), trail = C(Trails[realm]);
            float gap = large ? 3 : 1.5f, half = (cell - gap) * .5f, round = cell * .18f;
            pen.lineJoin = LineJoin.Round;
            pen.lineCap = LineCap.Butt;

            pen.BeginPath();
            Rounded(pen, new Vector2(Size * .5f, Size * .5f), Size * .5f, Size * .04f);
            pen.fillColor = C(Ground[realm]);
            pen.Fill();

            pen.BeginPath();
            for (int i = 0; i < Maze.Count; i++)
                if (!Tinted(i))
                    Rounded(pen, Centre(i), half, round);
            pen.fillColor = wall;
            pen.Fill();
            if (previewing)
            {
                // The line that will move, so the child sees what slides.
                pen.BeginPath();
                for (int i = 0; i < Maze.Count; i++)
                    if (Tinted(i))
                        Rounded(pen, Centre(i), half, round);
                pen.fillColor = Color.Lerp(wall, Tint, .55f);
                pen.Fill();
            }
            if (sliding)
            {
                var fade = new Color(1, 1, 1, 1 - progress);
                pen.BeginPath();
                Rounded(pen, Fallen, half, round);
                pen.fillColor = wall * fade;
                pen.Fill();
                pen.BeginPath();
                Trail(pen, current.maze.spare, Fallen, -1, half);
                pen.strokeColor = trail * fade;
                pen.lineWidth = cell * .3f;
                pen.Stroke();
            }

            // Paths out of reach now, then the reachable ones lit with a gold rim.
            pen.BeginPath();
            for (int i = 0; i < Maze.Count; i++)
                if (!lit[i])
                    Trail(pen, shown.tiles[i], Centre(i), i, half);
            pen.strokeColor = trail;
            pen.lineWidth = cell * .3f;
            pen.Stroke();
            pen.BeginPath();
            for (int i = 0; i < Maze.Count; i++)
                if (lit[i])
                    Trail(pen, shown.tiles[i], Centre(i), i, half);
            pen.strokeColor = Rim;
            pen.lineWidth = cell * .44f;
            pen.Stroke();
            pen.strokeColor = Glow;
            pen.lineWidth = cell * .3f;
            pen.Stroke();

            if (previewing)
            {
                // Where the spare goes in.
                pen.BeginPath();
                Rounded(pen, Spot(Maze.Entry(motion)), half, round);
                pen.strokeColor = Pearl;
                pen.lineWidth = large ? 5 : 2.5f;
                pen.Stroke();
            }

            for (int i = 0; i < Maze.Count; i++)
                if (shown.tiles[i].loot != Loot.None)
                    Treasure(pen, shown.tiles[i].loot, Centre(i), lit[i], 1);
            if (sliding && current.maze.spare.loot != Loot.None)
                Treasure(pen, current.maze.spare.loot, Fallen, false, 1 - progress);
        }

        // A rounded square as one more piece of the current path.
        static void Rounded(Painter2D pen, Vector2 c, float half, float r)
        {
            float x0 = c.x - half, y0 = c.y - half, x1 = c.x + half, y1 = c.y + half;
            pen.MoveTo(new Vector2(x0 + r, y0));
            pen.LineTo(new Vector2(x1 - r, y0));
            pen.ArcTo(new Vector2(x1, y0), new Vector2(x1, y1), r);
            pen.LineTo(new Vector2(x1, y1 - r));
            pen.ArcTo(new Vector2(x1, y1), new Vector2(x0, y1), r);
            pen.LineTo(new Vector2(x0 + r, y1));
            pen.ArcTo(new Vector2(x0, y1), new Vector2(x0, y0), r);
            pen.LineTo(new Vector2(x0, y0 + r));
            pen.ArcTo(new Vector2(x0, y0), new Vector2(x1, y0), r);
            pen.ClosePath();
        }

        // A tile's paths, from its middle to each open side. A side that meets an open
        // neighbour reaches across the gap, so a way through reads as one unbroken path.
        void Trail(Painter2D pen, Tile tile, Vector2 c, int index, float half)
        {
            int mask = Maze.Mask(tile), a = -1, b = -1;
            // A straight run is one stroke; the stem of a tee joins it from the middle.
            for (int s = 0; s < 2 && a < 0; s++)
                if ((mask >> s & 1) != 0 && (mask >> (s + 2) & 1) != 0)
                {
                    a = s;
                    b = s + 2;
                }
            for (int s = 0; s < 4 && b < 0; s++)
                if ((mask >> s & 1) != 0)
                {
                    if (a < 0) a = s;
                    else b = s;
                }
            if (a < 0)
                return;
            bool across = index >= 0 && !Gliding(index);
            Vector2 End(int side) => c + Way(side) * (across && Maze.Joined(shown, index, side) ? cell * .5f : half);
            pen.MoveTo(End(a));
            pen.LineTo(c);
            if (b >= 0)
                pen.LineTo(End(b));
            for (int s = 0; s < 4; s++)
                if (s != a && s != b && (mask >> s & 1) != 0)
                {
                    pen.MoveTo(c);
                    pen.LineTo(End(s));
                }
        }

        void Treasure(Painter2D pen, Loot loot, Vector2 c, bool reach, float alpha)
        {
            if (large)
            {
                // A dark medallion lifts each treasure icon off the light path.
                pen.BeginPath();
                pen.Arc(c, cell * .34f, 0, 360);
                pen.ClosePath();
                pen.fillColor = new Color(Navy.r, Navy.g, Navy.b, (reach ? .85f : .45f) * alpha);
                pen.Fill();
                if (!reach)
                    return;
                pen.strokeColor = Rim;
                pen.lineWidth = 3;
                pen.Stroke();
                return;
            }
            pen.BeginPath();
            pen.Arc(c, cell * (reach ? .25f : .17f), 0, 360);
            pen.ClosePath();
            var color = LootColor(loot);
            color.a = (reach ? 1 : .6f) * alpha;
            pen.fillColor = color;
            pen.Fill();
            pen.strokeColor = new Color(Navy.r, Navy.g, Navy.b, (reach ? 1 : .6f) * alpha);
            pen.lineWidth = reach ? 1.4f : 1;
            pen.Stroke();
        }

        static Color LootColor(Loot loot) => loot switch
        {
            Loot.Gem => C(0xff3f7f),
            Loot.Crown => C(0xffc21a),
            Loot.Ring => C(0x2f8dff),
            Loot.Goblet => C(0xff8a1f),
            _ => C(0xfff3fa)
        };
    }
}
