using System;

namespace Island.Simulation
{
    public enum Mode { Survival, Maze }
    public enum Shape { Straight, Corner, Tee }
    public enum Loot { None, Gem, Crown, Ring, Goblet, Pearl }
    public enum Phase { Running, Planning, Sliding, Over }
    public enum Plan { None, Open, Close }

    // The spare enters from one side of the board, along one row or column, turned one of four ways.
    [Serializable]
    public struct Push
    {
        public int side, line, turn;
        public Push(int side, int line, int turn) { this.side = side; this.line = line; this.turn = turn; }
    }

    // The id never changes, so scenery can stay with a tile wherever a push takes it.
    [Serializable]
    public struct Tile
    {
        public int id, turn;
        public Shape shape;
        public Loot loot;
    }

    // Fields only. Planning and the slide are phases here, not a pause in the app,
    // so every device that follows this state freezes and resumes together.
    [Serializable]
    public sealed class MazeBoard
    {
        public Tile[] tiles;
        public Tile spare;
        public Phase phase;
        // Who is planning, or whose push is sliding. -1 while everyone runs.
        public int planner = -1;
        // Ticks left to plan. planLimit is 0 with one person, which switches the countdown off.
        public int planTicks, planLimit;
        // The last push. side is -1 before the first one.
        public int side = -1, line, slideTicks;
        // The tick the maze last stopped moving. Computer hunters wait a moment after it.
        public int settled;
        public int[] score, meter;
        public int left;
    }

    // One set of coordinates for walls, treasures, the map and the landscape.
    // Row 0 is the south edge and column 0 the west edge. The board is centred on the origin.
    public static class Maze
    {
        public const int Side = 10, Count = Side * Side, Hunters = 4, Treasures = 24;
        public const float Tile = 6, Half = Side * Tile * .5f;
        // Half the width of a path. Every path leaves its tile through the middle of a side.
        public const float Lane = 1.4f, Wall = Tile * .5f - Lane;
        public const int North = 0, East = 1, South = 2, West = 3;
        // The stand-in players in native/Tests/MazeChecks.cs measured these: with a 15 second meter
        // a child stood waiting for a third of the round; with 10 seconds no wait is long.
        public const int MeterFull = 10 * Rules.Rate, SlideTicks = Rules.Rate, PlanLimit = 12 * Rules.Rate;
        // The two dials for computer hunters: how fast they walk and how long they wait
        // before setting off again after the maze changes. At this speed a child who walks
        // and sometimes guesses a push wins about half the rounds.
        public const float Stroll = .95f;
        public const int Wait = Rules.Rate * 3 / 2;

        // Every kind is worth 1 today. Different values later change this table, not the rules.
        public static int Value(Loot loot) => loot == Loot.None ? 0 : 1;

        // Open sides as bits: north 1, east 2, south 4, west 8. A turn is a quarter clockwise.
        static readonly int[] Openings = { 0b0101, 0b0011, 0b1011 };
        public static int Mask(Tile t)
        {
            int open = Openings[(int)t.shape], turn = t.turn & 3;
            return ((open << turn) | (open >> (4 - turn))) & 15;
        }
        public static bool Opens(Tile t, int side) => (Mask(t) >> side & 1) != 0;

        public static int Index(int column, int row) => row * Side + column;
        static int Along(float v) => Math.Min(Side - 1, Math.Max(0, (int)Math.Floor((v + Half) / Tile)));
        public static int Cell(Point p) => Index(Along(p.x), Along(p.z));
        public static Point Centre(int index) =>
            new Point((index % Side + .5f) * Tile - Half, (index / Side + .5f) * Tile - Half);
        public static Point Step(int side) => side switch
        {
            North => new Point(0, 1),
            East => new Point(1, 0),
            South => new Point(0, -1),
            _ => new Point(-1, 0)
        };

        public static int Next(int index, int side)
        {
            int column = index % Side, row = index / Side;
            switch (side)
            {
                case North: row++; break;
                case East: column++; break;
                case South: row--; break;
                default: column--; break;
            }
            return column < 0 || row < 0 || column >= Side || row >= Side ? -1 : Index(column, row);
        }

        // A way through needs both tiles to open onto the shared side.
        public static bool Joined(MazeBoard b, int index, int side)
        {
            int next = Next(index, side);
            return next >= 0 && Opens(b.tiles[index], side) && Opens(b.tiles[next], side ^ 2);
        }

        // Steps from one tile to every tile it can reach, -1 elsewhere. Returns how many it reached.
        // A hunter always stands on the open part of its own tile, so tiles are enough.
        public static int Flood(MazeBoard b, int from, int[] steps, int[] parent = null)
        {
            for (int i = 0; i < Count; i++) steps[i] = -1;
            Span<int> queue = stackalloc int[Count];
            int head = 0, tail = 0;
            steps[from] = 0;
            queue[tail++] = from;
            while (head < tail)
            {
                int at = queue[head++];
                for (int side = 0; side < 4; side++)
                {
                    if (!Joined(b, at, side)) continue;
                    int next = Next(at, side);
                    if (steps[next] >= 0) continue;
                    steps[next] = steps[at] + 1;
                    if (parent != null) parent[next] = at;
                    queue[tail++] = next;
                }
            }
            return tail;
        }

        // Each tile is three bands by three: the corner posts are always solid, the middle is
        // always open and each side is either a stub of path or a piece of wall.
        // The landscape reads the same bands, so what you see is what stops you.
        public static int Band(float v)
        {
            float t = v + Half;
            int tile = Math.Min(Side - 1, Math.Max(0, (int)Math.Floor(t / Tile)));
            float local = t - tile * Tile;
            return tile * 3 + (local < Wall ? 0 : local < Tile - Wall ? 1 : 2);
        }
        public static float Low(int band) => band / 3 * Tile - Half + (band % 3 == 0 ? 0 : band % 3 == 1 ? Wall : Tile - Wall);
        public static float High(int band) => band / 3 * Tile - Half + (band % 3 == 0 ? Wall : band % 3 == 1 ? Tile - Wall : Tile);

        public static bool Solid(MazeBoard b, int bandX, int bandZ)
        {
            int i = bandX % 3, j = bandZ % 3;
            if (i == 1 && j == 1) return false;
            if (i != 1 && j != 1) return true;
            int side = j == 2 ? North : j == 0 ? South : i == 2 ? East : West;
            return !Opens(b.tiles[Index(bandX / 3, bandZ / 3)], side);
        }

        public static bool Open(MazeBoard b, Point p, float radius)
        {
            float edge = Half - radius;
            if (!(Math.Abs(p.x) <= edge && Math.Abs(p.z) <= edge)) return false;
            int x1 = Band(p.x + radius), z1 = Band(p.z + radius);
            for (int z = Band(p.z - radius); z <= z1; z++)
                for (int x = Band(p.x - radius); x <= x1; x++)
                {
                    if (!Solid(b, x, z)) continue;
                    float dx = p.x - Math.Min(High(x), Math.Max(Low(x), p.x));
                    float dz = p.z - Math.Min(High(z), Math.Max(Low(z), p.z));
                    if (dx * dx + dz * dz < radius * radius) return false;
                }
            return true;
        }

        // Walls are too tall to jump, so the height of a jump does not matter here.
        public static Point Resolve(MazeBoard b, Point p, float radius = Rules.Body)
        {
            const float slack = .0001f;
            if (!p.IsFinite) return Centre(0);
            float edge = Half - radius - slack;
            Point start = p;
            for (int pass = 0; pass < 6; pass++)
            {
                p = new Point(Math.Min(edge, Math.Max(-edge, p.x)), Math.Min(edge, Math.Max(-edge, p.z)));
                bool moved = false;
                int x1 = Band(p.x + radius), z1 = Band(p.z + radius);
                for (int z = Band(p.z - radius); z <= z1; z++)
                    for (int x = Band(p.x - radius); x <= x1; x++)
                    {
                        if (!Solid(b, x, z)) continue;
                        float dx = p.x - Math.Min(High(x), Math.Max(Low(x), p.x));
                        float dz = p.z - Math.Min(High(z), Math.Max(Low(z), p.z));
                        float squared = dx * dx + dz * dz;
                        if (squared >= radius * radius) continue;
                        if (squared > 1e-10f)
                        {
                            float d = (float)Math.Sqrt(squared), scale = (radius - d + slack) / d;
                            p = new Point(p.x + dx * scale, p.z + dz * scale);
                        }
                        else
                        {
                            // The middle of the body is inside the block. Leave by the nearest face.
                            float west = p.x - Low(x), east = High(x) - p.x, south = p.z - Low(z), north = High(z) - p.z;
                            float least = Math.Min(Math.Min(west, east), Math.Min(south, north));
                            if (least == west) p.x = Low(x) - radius - slack;
                            else if (least == east) p.x = High(x) + radius + slack;
                            else if (least == south) p.z = Low(z) - radius - slack;
                            else p.z = High(z) + radius + slack;
                        }
                        moved = true;
                    }
                if (!moved) return p;
            }
            // The middle of a tile is always open.
            return Open(b, p, radius - slack) ? p : Centre(Cell(start));
        }

        public static bool Allowed(MazeBoard b, Push push) =>
            (uint)push.side < 4 && (uint)push.line < Side && (uint)push.turn < 4 &&
            // No undo: the spare may not go straight back in where it just fell out.
            !(b.side >= 0 && push.side == (b.side ^ 2) && push.line == b.line);

        // Where the spare lands, and the tile that falls off the other end.
        public static int Entry(Push push) => push.side switch
        {
            North => Index(push.line, Side - 1),
            East => Index(Side - 1, push.line),
            South => Index(push.line, 0),
            _ => Index(0, push.line)
        };
        public static int Exit(Push push) => Entry(new Push(push.side ^ 2, push.line, 0));

        public static bool OnLine(Push push, int index) =>
            (push.side & 1) == 0 ? index % Side == push.line : index / Side == push.line;

        // Slides one row or column by one tile. Treasures ride on their tiles.
        public static void Shift(MazeBoard b, Push push)
        {
            int entry = Entry(push), exit = Exit(push);
            // Walking from the exit to the entry goes against the motion of the tiles.
            int stride = (entry - exit) / (Side - 1);
            var fallen = b.tiles[exit];
            for (int i = exit; i != entry; i += stride)
                b.tiles[i] = b.tiles[i + stride];
            var spare = b.spare;
            spare.turn = push.turn & 3;
            b.tiles[entry] = spare;
            b.spare = fallen;
            b.side = push.side;
            b.line = push.line;
        }

        // Call after Shift. Everything on a tile rides with it. A hunter on the tile that
        // fell off comes back in on the new tile at the other end.
        public static Point Ride(MazeBoard after, Push push, Point at)
        {
            if (!OnLine(push, Cell(at))) return Resolve(after, at);
            Point moved = at + Step(push.side ^ 2) * Tile;
            if (Math.Abs(moved.x) > Half || Math.Abs(moved.z) > Half) return Centre(Entry(push));
            return Resolve(after, moved);
        }

        public static MazeBoard Copy(MazeBoard b) => new MazeBoard
        {
            tiles = (Tile[])b.tiles.Clone(),
            spare = b.spare,
            phase = b.phase,
            planner = b.planner,
            planTicks = b.planTicks,
            planLimit = b.planLimit,
            side = b.side,
            line = b.line,
            slideTicks = b.slideTicks,
            settled = b.settled,
            score = (int[])b.score.Clone(),
            meter = (int[])b.meter.Clone(),
            left = b.left
        };

        static readonly int[] Corners4 = { Index(0, 0), Index(Side - 1, Side - 1), Index(0, Side - 1), Index(Side - 1, 0) };
        public static int Home(int slot) => Corners4[slot % Corners4.Length];

        // The mix of shapes and how carefully the first board is laid decide how much of the maze
        // a hunter can reach before anyone pushes. With every tile turned at random a hunter
        // reaches about 6 tiles and a round takes 17 minutes, most of it waiting. With this mix a
        // hunter reaches about a third of the board and a round takes 5 to 6 minutes.
        const int Straights = 16, Corners = 30, Region = 6;
        const double Tidy = .3;

        static MazeBoard Deal(ref uint roll)
        {
            var tiles = new Tile[Count + 1];
            for (int i = 0; i < tiles.Length; i++)
                tiles[i] = new Tile
                {
                    shape = i < Straights ? Shape.Straight : i < Straights + Corners ? Shape.Corner : Shape.Tee,
                    turn = (int)(Rng.Next(ref roll) * 4)
                };
            for (int i = tiles.Length - 1; i > 0; i--)
            {
                int j = (int)(Rng.Next(ref roll) * (i + 1));
                (tiles[i], tiles[j]) = (tiles[j], tiles[i]);
            }
            for (int i = 0; i < tiles.Length; i++) tiles[i].id = i;
            var b = new MazeBoard { tiles = new Tile[Count], spare = tiles[Count] };
            Array.Copy(tiles, b.tiles, Count);
            // Each hunter starts on a bend that opens into the board.
            for (int turn = 0; turn < 4; turn++)
            {
                int at = turn == 0 ? Index(0, 0) : turn == 1 ? Index(0, Side - 1) : turn == 2 ? Index(Side - 1, Side - 1) : Index(Side - 1, 0);
                b.tiles[at].shape = Shape.Corner;
                b.tiles[at].turn = turn;
            }
            // Lay most tiles so their paths meet the neighbours already down. A dealt board
            // with every tile turned at random is mostly dead ends.
            for (int i = 0; i < Count; i++)
            {
                bool tidy = Rng.Next(ref roll) < Tidy;
                int pick = (int)(Rng.Next(ref roll) * 4);
                if (!tidy || Array.IndexOf(Corners4, i) >= 0) continue;
                int best = int.MinValue;
                for (int n = 0; n < 4; n++)
                {
                    var trial = b.tiles[i];
                    trial.turn = (pick + n) & 3;
                    int fit = 0;
                    for (int side = 0; side < 4; side++)
                    {
                        int next = Next(i, side);
                        bool open = Opens(trial, side);
                        if (next < 0) fit -= open ? 1 : 0;
                        else if (next < i) fit += open == Opens(b.tiles[next], side ^ 2) ? (open ? 1 : 0) : -1;
                    }
                    if (fit <= best) continue;
                    best = fit;
                    b.tiles[i].turn = trial.turn;
                }
            }
            return b;
        }

        static bool NearCorner(int index)
        {
            int column = index % Side, row = index / Side;
            return (column <= 2 || column >= Side - 3) && (row <= 2 || row >= Side - 3);
        }

        // Spread the treasures: each new one takes the candidate farthest from those already down.
        static void Scatter(MazeBoard b, ref uint roll)
        {
            Span<int> placed = stackalloc int[Treasures];
            for (int n = 0; n < Treasures; n++)
            {
                int best = -1, quality = -1;
                for (int tries = 0; tries < 14; tries++)
                {
                    int at = (int)(Rng.Next(ref roll) * Count);
                    if (NearCorner(at) || b.tiles[at].loot != Loot.None) continue;
                    int nearest = int.MaxValue;
                    for (int k = 0; k < n; k++)
                    {
                        int dx = at % Side - placed[k] % Side, dz = at / Side - placed[k] / Side;
                        nearest = Math.Min(nearest, dx * dx + dz * dz);
                    }
                    if (nearest > quality) { quality = nearest; best = at; }
                }
                if (best < 0)
                    for (int at = 0; at < Count && best < 0; at++)
                        if (!NearCorner(at) && b.tiles[at].loot == Loot.None) best = at;
                placed[n] = best;
                b.tiles[best].loot = (Loot)(1 + n % 5);
            }
            b.left = Treasures;
        }

        internal static MazeBoard Build(uint seed)
        {
            // The board has its own random stream, like the opening spawns on the islands.
            uint roll = Rng.Seed(seed ^ 0x6d617a65u);
            var steps = new int[Count];
            for (int attempt = 0; attempt < 400; attempt++)
            {
                var b = Deal(ref roll);
                bool fair = true;
                // A hunter that starts closed in would have nothing to do. Deal again.
                foreach (int corner in Corners4)
                    fair &= Flood(b, corner, steps) >= Region;
                if (!fair) continue;
                Scatter(b, ref roll);
                return b;
            }
            throw new InvalidOperationException("No fair maze for seed " + seed);
        }

        // Slots below `people` are played by a person. Any slot can be either: nothing here
        // or in the step treats slot 0 differently.
        public static GameState Start(string name, uint seed, Realm look = Realm.Forest, bool hasFox = false,
            Outfit outfit = Outfit.Dragon, Design design = default, int people = 1)
        {
            var board = Build(seed);
            board.score = new int[Hunters];
            board.meter = new int[Hunters];
            board.planLimit = people > 1 ? PlanLimit : 0;
            var state = new GameState
            {
                mode = Mode.Maze,
                realm = look,
                rng = Rng.Seed(seed),
                players = new Character[Hunters],
                pickups = Array.Empty<Pickup>(),
                obstacles = Array.Empty<Obstacle>(),
                maze = board
            };
            string person = name?.Trim();
            for (int i = 0; i < Hunters; i++)
            {
                bool npc = i >= people;
                string title = name;
                if (npc)
                {
                    title = Worlds.Name(look, i - 1);
                    if (title == person) title = Worlds.Name(look, Rules.Rivals);
                }
                var c = Rules.Create(title, Centre(Home(i)), npc);
                // Look down a way out of the home bend, not at the wall between its two paths.
                for (int side = 0; side < 4; side++)
                    if (Opens(board.tiles[Home(i)], side))
                    {
                        c.facing = Step(side);
                        break;
                    }
                c.protection = 0;
                c.lives = 1;
                if (npc)
                    c.outfit = Worlds.Costume((int)look * 3 + i - 1);
                else
                {
                    c.hasFox = hasFox;
                    c.design = design.Valid ? design : default;
                    if (Outfits.CanWear(outfit, hasFox, c.design.Valid)) c.outfit = outfit;
                }
                // A full meter at the start lets a new player try a push straight away.
                board.meter[i] = MeterFull;
                state.players[i] = c;
            }
            return state;
        }

        static int Found(MazeBoard b, Point at, int[] steps, out int nearest)
        {
            Flood(b, Cell(at), steps);
            int found = 0;
            nearest = int.MaxValue;
            for (int i = 0; i < Count; i++)
                if (steps[i] >= 0 && b.tiles[i].loot != Loot.None)
                {
                    found++;
                    nearest = Math.Min(nearest, steps[i]);
                }
            return found;
        }

        static void Try(MazeBoard from, MazeBoard trial, Push push)
        {
            Array.Copy(from.tiles, trial.tiles, Count);
            trial.spare = from.spare;
            trial.side = from.side;
            trial.line = from.line;
            Shift(trial, push);
        }

        // For the bots that stand in for a person in the checks and in the review journey.
        // The computer hunters in a real round never call this: they cannot push.
        // Picks the push that opens the way to the most treasures. When no single push
        // reaches one, picks the push that leaves the most second pushes that would.
        public static Push Advise(GameState state, int slot, uint salt)
        {
            var board = state.maze;
            Point me = state.players[slot].position;
            var steps = new int[Count];
            MazeBoard first = Copy(board), second = Copy(board);
            Push best = default;
            int quality = -1;
            for (int look = 1; look <= 2 && quality < 0; look++)
                for (int n = 0; n < 4 * Side * 4; n++)
                {
                    var push = new Push(n / (Side * 4), n / 4 % Side, n % 4);
                    if (!Allowed(board, push)) continue;
                    Try(board, first, push);
                    Point at = Ride(first, push, me);
                    int score = 0;
                    if (look == 1)
                    {
                        int found = Found(first, at, steps, out int nearest);
                        if (found == 0) continue;
                        score = found * 100 - Math.Min(99, nearest);
                    }
                    else
                        for (int k = 0; k < 4 * Side * 4; k++)
                        {
                            var next = new Push(k / (Side * 4), k / 4 % Side, k % 4);
                            if (!Allowed(first, next)) continue;
                            Try(first, second, next);
                            if (Found(second, Ride(second, next, at), steps, out _) > 0) score++;
                        }
                    // Equal pushes are told apart by the salt, so a stuck bot does not repeat itself.
                    score = score * 1024 + (int)(Rng.Seed(salt ^ (uint)(n * 7919)) % 1024);
                    if (score <= quality) continue;
                    quality = score;
                    best = push;
                }
            return best;
        }
    }
}
