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
        // A line dragged this far is pushed when the finger lifts. From here on the map shows
        // the paths as they will be after the push.
        public const float Commit = .5f;
        // Light runs out from the hunter along every path in reach: tiles a second, tiles from
        // one pulse to the next and the length of a pulse. Past Far tiles the light is dimmer.
        const float Pace = 4.4f, Gap = 6.5f, Tail = 2.8f;
        const int Far = 8;
        // A pulse from its head back to the end of its tail, and how bright each part is.
        static readonly float[] Bands = { 0, .08f, .2f, .36f, .55f, .76f, 1 }, Bright = { 1, .8f, .6f, .42f, .26f, .12f };

        public readonly VisualElement root;
        public readonly float Size;
        readonly bool large;
        readonly float cell;
        readonly VisualElement board, lights, ends, pointer, halo, aura;
        readonly VisualElement[] rings = new VisualElement[2];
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
        // The line that is part way through a push, how far it has gone, and whether the tiles
        // drawn are already those of the board after the push.
        Push motion;
        bool moving, ahead, stale = true;
        float progress = 1, carry, slideClock = -1, painted;

        // Ground in the gaps, the walls of a tile and its paths: forest, reef, city.
        static readonly int[] Ground = { 0x1d4a2a, 0x0a3a5c, 0x6a4b35 };
        static readonly int[] Walls = { 0x3d7a3a, 0x1b6b90, 0xb5835a };
        static readonly int[] Trails = { 0x75a058, 0x4f9bb0, 0xcfa476 };
        static readonly Color Rim = C(0xffb52e), Glow = C(0xfff4c8), Navy = C(0x123852);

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
            lights = Make(clip, "Lights");
            Fill(lights);
            lights.generateVisualContent += Shine;
            if (large)
            {
                // The two tiles at the ends of a moving line cross the edge of the board:
                // the spare on its way in and the tile on its way out. They are drawn whole.
                ends = Make(root, "Ends");
                Fill(ends);
                ends.generateVisualContent += Cross;
                var loot = Make(root, "Finds");
                Fill(loot);
                finds = new Stamp[Maze.Treasures];
                for (int i = 0; i < finds.Length; i++)
                {
                    finds[i] = IconAt(loot, Icon.Gem, 0, 0, cell * .6f);
                    Show(finds[i], false);
                }
            }
            var layer = Make(root, "Hunters");
            Fill(layer);
            for (int i = Maze.Hunters - 1; i >= 1; i--)
                hunters[i] = Pin(layer, i, large ? 26 : 11, IslandMap.RivalColor(i - 1));
            float d = large ? 34 : 16, s = large ? 17 : 9, span = d + 2 * s;
            // The person's own place glows: a warm light under the marker and rings that spread from it.
            halo = Make(layer, "Glow");
            Pos(halo, -d / 2, -d / 2, d, d);
            aura = Box(halo, 0, 0, d, d, new Color(Rim.r, Rim.g, Rim.b, .55f), d / 2, "Aura");
            for (int i = 0; i < rings.Length; i++)
            {
                rings[i] = Box(halo, 0, 0, d, d, Color.clear, d / 2, "Ring");
                Edge(rings[i], large ? 4 : 2, Glow);
            }
            foreach (var e in halo.Children())
                e.usageHints = UsageHints.DynamicTransform;
            Show(halo, false);
            // The person's arrow sits behind the person's marker and turns with them.
            pointer = Make(layer, "Facing");
            Pos(pointer, -span / 2, -span / 2, span, span);
            IconAt(pointer, Icon.Target, span / 2, s * .62f, s, Cream);
            Show(pointer, false);
            hunters[0] = Pin(layer, 0, d, Teal);
        }

        // Treasures this device's hunter can reach on the board as drawn.
        public int Reachable { get; private set; }
        // How far the moving line has gone, 1 when the board is still.
        public float Progress => moving ? progress : 1;
        // The push view carries the tile that fell off to the spare's card itself. From then on
        // the map leaves that tile out.
        public bool Taken;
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

        // A push view that lets go of a line part way hands the slide the place it got to,
        // so the tiles go on from under the finger.
        public void Carry(float from) => carry = Mathf.Clamp01(from);

        // Draw this state. With a plan, draw that push part way through: 0 is the board as it
        // is with the spare waiting outside its end of the line, 1 is the board after the push.
        public void Refresh(GameState state, Push? plan = null, float pushed = 0)
        {
            var b = state?.maze;
            if (b?.tiles == null || state.players == null || state.players.Length == 0)
                return;
            float now = Time.unscaledTime;
            if (state != current)
            {
                current = state;
                stale = true;
                if (large)
                    for (int i = 0; i < Maze.Hunters && i < state.players.Length; i++)
                        faces[Mark(i)].Change(state.players[i].npc ? Icon.Robot : Icon.Person);
            }
            bool planning = plan.HasValue, slide = !planning && b.phase == Phase.Sliding && b.side >= 0;
            var move = planning ? plan.Value : new Push(b.side, b.line, 0);
            float p = 1;
            bool forward = true;
            var view = b;
            if (planning)
            {
                p = Mathf.Clamp01(pushed);
                forward = p >= Commit;
                // Copy and shift only when the push or the board under it changes.
                bool moved = Moved(b);
                if (after == null || planned == null || !Same(planned.Value, move) || moved)
                {
                    after ??= Maze.Copy(b);
                    Array.Copy(b.tiles, after.tiles, Maze.Count);
                    after.spare = b.spare;
                    after.side = b.side;
                    after.line = b.line;
                    Maze.Shift(after, move);
                }
                planned = move;
                if (forward)
                    view = after;
            }
            else
                planned = null;
            if (slide)
            {
                // The rules count the slide in ticks. The clock between two ticks keeps it smooth.
                float length = Maze.SlideTicks / (float)Rules.Rate, tick = 1 - b.slideTicks / (float)Maze.SlideTicks;
                if (slideClock < 0)
                    slideClock = now - tick * length;
                float t = Mathf.Clamp((now - slideClock) / length, tick, Mathf.Min(1, tick + 2f / Maze.SlideTicks));
                p = carry + (1 - carry) * Mathf.SmoothStep(0, 1, t);
            }
            else
            {
                slideClock = -1;
                if (!planning)
                    carry = 0;
            }

            int count = Mathf.Min(Maze.Hunters, state.players.Length);
            for (int i = 0; i < count; i++)
            {
                var at = state.players[i].position;
                places[i] = planning && forward ? Maze.Ride(after, move, at) : at;
            }
            Maze.Flood(view, Maze.Cell(places[Seat]), steps);

            bool active = planning || slide;
            bool change = stale || active != moving || view != shown ||
                (active && (p != progress || forward != ahead || !Same(move, motion)));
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
                moving = active;
                ahead = forward;
                progress = p;
                motion = move;
                board.MarkDirtyRepaint();
                ends?.MarkDirtyRepaint();
                if (large)
                    PlaceFinds();
            }
            // The light moves every frame on the big map. The small one is a glance, so it keeps up more slowly.
            if (change || large || now - painted > 1 / 15f)
            {
                painted = now;
                lights.MarkDirtyRepaint();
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
                if (Riding(where))
                {
                    at += Dir * Shift;
                    // A hunter who rides off the far end comes back in with the new tile.
                    if (where == Brink)
                        alpha = ahead ? progress : 1 - progress;
                }
                pin.style.translate = new Translate(at.x, at.y, 0);
                pin.style.opacity = alpha;
                Show(pin, true);
                if (i != Seat)
                    continue;
                pointer.style.translate = halo.style.translate = new Translate(at.x, at.y, 0);
                pointer.style.opacity = alpha;
                var facing = state.players[Seat].facing;
                Tilt(pointer, Mathf.Rad2Deg * Mathf.Atan2(facing.x, facing.z));
                Show(pointer, true);
                Show(halo, true);
                for (int k = 0; k < rings.Length; k++)
                {
                    float u = Mathf.Repeat(now / 1.5f + k * .5f, 1);
                    Scale(rings[k], Mathf.Lerp(.95f, large ? 2.9f : 2.5f, u));
                    rings[k].style.opacity = alpha * (1 - u * u);
                }
                Scale(aura, 1.5f + .22f * Mathf.Sin(now * 4.2f));
                aura.style.opacity = alpha;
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

        // The way the line moves on screen, and how far its tiles are from their own squares:
        // forward from where they were, or still short of where they will be.
        Vector2 Dir => Way(motion.side ^ 2);
        float Shift => (ahead ? progress - 1 : progress) * cell;
        bool Riding(int index) => moving && Maze.OnLine(motion, index);
        Vector2 Centre(int index) => Riding(index) ? Spot(index) + Dir * Shift : Spot(index);

        // Eleven tiles share a moving line: the ten on the board and one outside it. Before the
        // push that one is the spare, about to come in. After it, it is the tile that fell off.
        Tile Extra
        {
            get
            {
                var tile = shown.spare;
                if (!ahead)
                    tile.turn = motion.turn & 3;
                return tile;
            }
        }
        Vector2 Outside => ahead ? Spot(Maze.Exit(motion)) + Dir * (progress * cell)
            : Spot(Maze.Entry(motion)) - Dir * ((1 - progress) * cell);
        // The tile on the board that is crossing its edge: the last one going out, or the new one coming in.
        int Brink => ahead ? Maze.Entry(motion) : Maze.Exit(motion);
        // On the big map the tiles that cross the edge are drawn whole, above the frame.
        bool Apart(int index) => large && moving && index == Brink;

        void PlaceFinds()
        {
            int n = 0;
            for (int i = 0; i < Maze.Count && n < finds.Length; i++)
                if (shown.tiles[i].loot != Loot.None)
                    Find(finds[n++], shown.tiles[i].loot, Centre(i), lit[i]);
            if (moving && shown.spare.loot != Loot.None && n < finds.Length && !(ahead && Taken))
                Find(finds[n++], shown.spare.loot, Outside, false);
            for (; n < finds.Length; n++)
                Show(finds[n], false);
        }

        static void Find(Stamp stamp, Loot loot, Vector2 at, bool reach)
        {
            stamp.Change(Stamp.LootIcon(loot));
            stamp.style.translate = new Translate(at.x, at.y, 0);
            Scale(stamp, reach ? 1 : .9f);
            Show(stamp, true);
        }

        float Half => (cell - (large ? 3 : 1.5f)) * .5f;

        void Paint(MeshGenerationContext context)
        {
            if (shown == null || current == null)
                return;
            var pen = context.painter2D;
            int realm = Mathf.Clamp((int)current.realm, 0, Ground.Length - 1);
            Color wall = C(Walls[realm]), trail = C(Trails[realm]);
            float half = Half, round = cell * .18f;
            pen.lineJoin = LineJoin.Round;
            pen.lineCap = LineCap.Butt;

            pen.BeginPath();
            Rounded(pen, new Vector2(Size * .5f, Size * .5f), Size * .5f, Size * .04f);
            pen.fillColor = C(Ground[realm]);
            pen.Fill();

            bool whole = moving && !large;
            pen.BeginPath();
            for (int i = 0; i < Maze.Count; i++)
                if (!Apart(i))
                    Rounded(pen, Centre(i), half, round);
            if (whole)
                Rounded(pen, Outside, half, round);
            pen.fillColor = wall;
            pen.Fill();

            // Every path has one colour. What is in reach shows in the light that runs along it.
            // The small map is read at a glance, so there the paths in reach are a shade lighter too.
            pen.lineWidth = cell * .3f;
            for (int pass = 0; pass < 2; pass++)
            {
                pen.BeginPath();
                for (int i = 0; i < Maze.Count; i++)
                    if (!Apart(i) && lit[i] == (pass == 1))
                        Trail(pen, shown.tiles[i], Centre(i), i, half);
                if (whole && pass == 0)
                    Trail(pen, Extra, Outside, -1, half);
                pen.strokeColor = pass == 0 ? trail : Color.Lerp(trail, Glow, large ? .1f : .34f);
                pen.Stroke();
            }
        }

        // The spare coming in and the tile going out, whole, over the frame around the board.
        void Cross(MeshGenerationContext context)
        {
            if (shown == null || current == null || !moving)
                return;
            var pen = context.painter2D;
            int realm = Mathf.Clamp((int)current.realm, 0, Ground.Length - 1);
            float half = Half, round = cell * .18f;
            bool extra = !(ahead && Taken);
            pen.lineJoin = LineJoin.Round;
            pen.lineCap = LineCap.Butt;
            if (extra)
            {
                // The tile outside the board is the spare, before the push and after it. A shadow
                // and a pale frame lift it off the board and off the frame around it.
                pen.BeginPath();
                Rounded(pen, Outside + new Vector2(0, 4), half + 3, round + 3);
                pen.fillColor = new Color(Navy.r, Navy.g, Navy.b, .38f);
                pen.Fill();
            }
            pen.BeginPath();
            Rounded(pen, Centre(Brink), half, round);
            if (extra)
                Rounded(pen, Outside, half, round);
            pen.fillColor = C(Walls[realm]);
            pen.Fill();
            pen.BeginPath();
            Trail(pen, shown.tiles[Brink], Centre(Brink), -1, half);
            if (extra)
                Trail(pen, Extra, Outside, -1, half);
            pen.strokeColor = C(Trails[realm]);
            pen.lineWidth = cell * .3f;
            pen.Stroke();
            if (shown.tiles[Brink].loot != Loot.None)
                Treasure(pen, shown.tiles[Brink].loot, Centre(Brink), lit[Brink]);
            if (!extra)
                return;
            pen.BeginPath();
            Rounded(pen, Outside, half + 1, round + 1);
            pen.strokeColor = Navy;
            pen.lineWidth = 7;
            pen.Stroke();
            pen.strokeColor = Cream;
            pen.lineWidth = 4;
            pen.Stroke();
            if (shown.spare.loot != Loot.None)
                Treasure(pen, shown.spare.loot, Outside, false);
        }

        // Pulses of light that leave the hunter and run along every path in reach, then the
        // treasures on top of them.
        void Shine(MeshGenerationContext context)
        {
            if (shown == null || current == null)
                return;
            var pen = context.painter2D;
            int realm = Mathf.Clamp((int)current.realm, 0, Ground.Length - 1);
            Color trail = C(Trails[realm]);
            float half = Half, front = Mathf.Repeat(Time.unscaledTime * Pace, Gap);
            bool between = moving && progress > 0 && progress < 1;
            pen.lineCap = LineCap.Round;
            pen.lineWidth = cell * (large ? .17f : .26f);
            // The tail first, so the bright head lies on top where two pieces meet.
            for (int band = Bright.Length - 1; band >= 0; band--)
                for (int range = 1; range >= 0; range--)
                {
                    float near = Bands[band] * Tail, far = Bands[band + 1] * Tail;
                    bool any = false;
                    pen.BeginPath();
                    for (int i = 0; i < Maze.Count; i++)
                    {
                        int here = steps[i];
                        if (here < 0 || Apart(i) || here > Far != (range == 1))
                            continue;
                        int mask = Maze.Mask(shown.tiles[i]);
                        Vector2 c = Centre(i);
                        for (int side = 0; side < 4; side++)
                        {
                            if ((mask >> side & 1) == 0)
                                continue;
                            // This half of the path runs from the middle of the tile to its side:
                            // toward the hunter when the neighbour is nearer, away when it is not.
                            int next = Maze.Next(i, side);
                            bool joined = next >= 0 && Maze.Opens(shown.tiles[next], side ^ 2);
                            float end = !joined ? here + .42f : steps[next] < here ? here - .5f : here + .5f;
                            float low = Mathf.Min(here, end), length = Mathf.Abs(end - here);
                            // How far behind the head of the pulse each end of this half is.
                            float back = Mathf.Repeat(front - low, Gap), lead = back - length;
                            float a = Mathf.Max(near, lead), z = Mathf.Min(far, back);
                            if (a >= z)
                                continue;
                            // A tile part way through a push does not touch the lines beside it.
                            bool across = joined && !(between && Riding(i) != Riding(next));
                            Vector2 reach = Way(side) * (across ? cell * .5f : half);
                            pen.MoveTo(c + reach * ((low + back - z - here) / (end - here)));
                            pen.LineTo(c + reach * ((low + back - a - here) / (end - here)));
                            any = true;
                        }
                    }
                    if (!any)
                        continue;
                    pen.strokeColor = Color.Lerp(trail, Glow, Bright[band] * (range == 0 ? 1 : .55f));
                    pen.Stroke();
                }

            for (int i = 0; i < Maze.Count; i++)
                if (shown.tiles[i].loot != Loot.None && !Apart(i))
                    Treasure(pen, shown.tiles[i].loot, Centre(i), lit[i]);
            if (moving && !large && shown.spare.loot != Loot.None)
                Treasure(pen, shown.spare.loot, Outside, false);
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
        // Without an index the tile stands alone.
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
            // A tile part way through a push does not touch the lines beside it.
            bool between = moving && progress > 0 && progress < 1;
            Vector2 End(int side)
            {
                int next = index < 0 ? -1 : Maze.Next(index, side);
                bool across = next >= 0 && Maze.Joined(shown, index, side) && !(between && Riding(index) != Riding(next));
                return c + Way(side) * (across ? cell * .5f : half);
            }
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

        // One tile on its own, in the colours of the map: the spare on its card.
        public void Draw(Painter2D pen, Tile tile, Realm world, float size)
        {
            int realm = Mathf.Clamp((int)world, 0, Ground.Length - 1);
            var c = new Vector2(size * .5f, size * .5f);
            pen.lineJoin = LineJoin.Round;
            pen.lineCap = LineCap.Butt;
            pen.BeginPath();
            Rounded(pen, c, size * .5f, size * .18f);
            pen.fillColor = C(Walls[realm]);
            pen.Fill();
            pen.BeginPath();
            Trail(pen, tile, c, -1, size * .5f);
            pen.strokeColor = C(Trails[realm]);
            pen.lineWidth = size * .3f;
            pen.Stroke();
        }

        void Treasure(Painter2D pen, Loot loot, Vector2 c, bool reach)
        {
            if (large)
            {
                // A dark medallion lifts each treasure icon off the light path. One in reach has a gold rim.
                pen.BeginPath();
                pen.Arc(c, cell * .34f, 0, 360);
                pen.ClosePath();
                pen.fillColor = new Color(Navy.r, Navy.g, Navy.b, .82f);
                pen.Fill();
                if (!reach)
                    return;
                pen.strokeColor = Rim;
                pen.lineWidth = 3;
                pen.Stroke();
                return;
            }
            pen.BeginPath();
            pen.Arc(c, cell * (reach ? .25f : .2f), 0, 360);
            pen.ClosePath();
            var color = LootColor(loot);
            color.a = reach ? 1 : .8f;
            pen.fillColor = color;
            pen.Fill();
            pen.strokeColor = new Color(Navy.r, Navy.g, Navy.b, reach ? 1 : .8f);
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
