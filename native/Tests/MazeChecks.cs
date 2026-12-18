using System;
using System.Collections.Generic;
using System.Linq;
using Island.Simulation;

// The treasure maze, checked without the editor. The last part plays whole rounds with
// stand-in players and prints how long they take, for tuning the numbers in Maze.cs.
static partial class Checks
{
    static string Snap<T>(T value) => System.Text.Json.JsonSerializer.Serialize(value, Fields);
    static string Layout(MazeBoard b) => string.Join(",", b.tiles.Select(t => t.id * 4 + t.turn)) + "+" + b.spare.id;

    static GameState NewMaze(uint seed = 72, int people = 1) => Maze.Start("אלה 72!", seed, Realm.Forest, people: people);

    static void MazeInvariants(GameState s)
    {
        var b = s.maze;
        Check(s.mode == Mode.Maze && b.tiles.Length == Maze.Count && s.players.Length == Maze.Hunters, "a board of 100 tiles and 4 hunters");
        var ids = new HashSet<int>(b.tiles.Select(t => t.id)) { b.spare.id };
        Check(ids.Count == Maze.Count + 1 && ids.Min() == 0 && ids.Max() == Maze.Count, "101 different tiles");
        int waiting = b.tiles.Count(t => t.loot != Loot.None) + (b.spare.loot != Loot.None ? 1 : 0);
        Check(waiting == b.left, "every treasure is on one tile or already found");
        Check(b.score.Sum() == Maze.Treasures - b.left, "the scores add up to the treasures found");
        Check((b.phase == Phase.Over) == (b.left == 0), "the round ends with the last treasure");
        Check(b.planner >= -1 && b.planner < Maze.Hunters && (b.planner >= 0) == (b.phase is Phase.Planning or Phase.Sliding), "one planner while frozen");
        for (int i = 0; i < Maze.Hunters; i++)
        {
            var c = s.players[i];
            Check(c.position.IsFinite && c.facing.IsFinite && c.Alive, "finite, living hunters");
            Check(Maze.Open(b, c.position, Rules.Body - .001f), "no hunter is outside the board or inside a wall");
            Check(b.meter[i] >= 0 && b.meter[i] <= Maze.MeterFull && b.score[i] >= 0, "meter and score in range");
        }
    }

    static void MazeBoards()
    {
        var steps = new int[Maze.Count];
        int straights = 0, reach = 0;
        for (uint seed = 1; seed <= 300; seed++)
        {
            var s = NewMaze(seed);
            MazeInvariants(s);
            var b = s.maze;
            Check(b.left == Maze.Treasures && b.spare.loot == Loot.None, "24 treasures on the board");
            for (int i = 0; i < Maze.Count; i++)
            {
                int column = i % Maze.Side, row = i / Maze.Side;
                bool corner = (column <= 2 || column >= 7) && (row <= 2 || row >= 7);
                Check(!corner || b.tiles[i].loot == Loot.None, "no treasure within two tiles of a corner");
                if (b.tiles[i].shape == Shape.Straight) straights++;
            }
            for (int slot = 0; slot < Maze.Hunters; slot++)
            {
                int region = Maze.Flood(b, Maze.Home(slot), steps);
                Check(region >= 6, "no hunter starts closed in");
                reach += region;
                Check(Maze.Cell(s.players[slot].position) == Maze.Home(slot), "hunters start in the corners");
            }
            Check(Save(NewMaze(seed)) == Save(s), "the board comes from the seed");
        }
        var kinds = NewMaze().maze.tiles.Where(t => t.loot != Loot.None).GroupBy(t => t.loot).ToArray();
        Check(kinds.Length == 5 && kinds.All(k => Maze.Value(k.Key) == 1), "five kinds of treasure, each worth 1");
        Console.WriteLine($"Maze · 300 boards, {straights / 300f:F1} straight tiles and {reach / 1200f:F1} tiles in reach of a corner on average");
    }

    static void MazeWalls()
    {
        var s = NewMaze();
        var b = s.maze;
        uint roll = Rng.Seed(5);
        for (int i = 0; i < 40000; i++)
        {
            var p = new Point((float)(Rng.Next(ref roll) * 2 - 1) * 34, (float)(Rng.Next(ref roll) * 2 - 1) * 34);
            Check(Maze.Open(b, Maze.Resolve(b, p), Rules.Body - .001f), "every point settles on open ground");
        }
        for (int i = 0; i < Maze.Count; i++)
        {
            Check(Maze.Open(b, Maze.Centre(i), Maze.Lane - .01f), "the middle of every tile is open");
            for (int side = 0; side < 4; side++)
            {
                // Walk from the middle of a tile toward a side. An open side lets you reach the edge
                // of the tile. Standing on the border also needs the neighbour to open the other way.
                Point edge = Maze.Centre(i) + Maze.Step(side) * (Maze.Tile * .5f - Rules.Body - .01f);
                Point beyond = Maze.Centre(i) + Maze.Step(side) * (Maze.Tile * .5f);
                Check(Maze.Open(b, edge, Rules.Body) == Maze.Opens(b.tiles[i], side), "a path leaves through the middle of an open side");
                Check(Maze.Open(b, beyond, Rules.Body) == Maze.Joined(b, i, side), "neighbouring paths join only when both sides are open");
            }
        }
        // Hold the stick in each direction from every corner. Jumping never clears a wall.
        var run = new Runner();
        for (int turn = 0; turn < 16; turn++)
        {
            float angle = turn * (float)Math.PI / 8;
            var push = new Intent { move = new Point((float)Math.Cos(angle), (float)Math.Sin(angle)), run = true };
            var all = new Intent?[] { push, push, push, push };
            for (int t = 0; t < 240; t++)
            {
                push.jump = t % 3 == 0;
                all[0] = all[1] = all[2] = all[3] = push;
                run.Step(s, all);
                MazeInvariants(s);
            }
        }
        Console.WriteLine("Maze · 40,000 points settle on open ground, and 16 runs into the walls stay inside the paths");
    }

    // Moves a treasure onto a tile, or off it, by trading with a tile in another row and column.
    static void Stock(MazeBoard b, int at, bool treasure)
    {
        if ((b.tiles[at].loot != Loot.None) == treasure) return;
        for (int i = 0; i < Maze.Count; i++)
        {
            if (i % Maze.Side == at % Maze.Side || i / Maze.Side == at / Maze.Side || (b.tiles[i].loot != Loot.None) != treasure) continue;
            (b.tiles[i].loot, b.tiles[at].loot) = (b.tiles[at].loot, b.tiles[i].loot);
            return;
        }
    }

    static void MazePushes()
    {
        var s = NewMaze(9);
        var b = s.maze;
        string before = Save(s);
        for (int side = 0; side < 4; side++)
            for (int line = 0; line < Maze.Side; line++)
            {
                int turn = b.spare.turn;
                var push = new Push(side, line, turn);
                var falls = b.tiles[Maze.Exit(push)];
                var moved = b.tiles[Maze.Entry(new Push(side, line, 0))];
                Maze.Shift(b, push);
                Check(b.spare.id == falls.id && b.tiles[Maze.Entry(push)].turn == turn, "the tile at the far end falls off and becomes the spare");
                Check(!Maze.Allowed(b, new Push(side ^ 2, line, 0)) && Maze.Allowed(b, new Push(side, line, 0)), "no pushing the spare straight back");
                int stride = (Maze.Entry(push) - Maze.Exit(push)) / (Maze.Side - 1);
                Check(b.tiles[Maze.Entry(push) - stride].id == moved.id, "the row moves one tile");
                Maze.Shift(b, new Push(side ^ 2, line, falls.turn));
                b.side = -1;
                b.line = 0;
                Check(Save(s) == before, "a push followed by its opposite gives the board back");
            }
        Check(!Maze.Allowed(b, new Push(4, 0, 0)) && !Maze.Allowed(b, new Push(0, 10, 0)) && !Maze.Allowed(b, new Push(0, 0, 4)), "only 40 places and 4 turns");

        // Everything on a tile rides with it.
        var run = new Runner();
        s = NewMaze(9);
        b = s.maze;
        var me = s.players[0];
        int row = 4;
        me.position = Maze.Centre(Maze.Index(Maze.Side - 1, row));
        int loot = Maze.Index(3, row);
        Stock(b, loot, true);
        Stock(b, Maze.Index(Maze.Side - 1, row), false);
        Stock(b, Maze.Index(0, row), false);
        var rider = s.players[1];
        rider.position = Maze.Centre(Maze.Index(5, row)) + new Point(.2f, .1f);
        Point bystander = s.players[2].position;
        int crown = b.tiles[loot].id, fallen = b.tiles[Maze.Index(Maze.Side - 1, row)].id;
        var orders = new Intent?[] { new Intent { push = new Push(Maze.West, row, 1) }, new Intent(), new Intent(), new Intent() };
        var effects = run.Step(s, orders);
        Check(b.phase == Phase.Sliding && b.planner == 0 && b.meter[0] == 0 && b.slideTicks == Maze.SlideTicks, "a full meter is one push");
        Check(effects.Any(e => e.cue == Cue.Slide && e.slot == 0), "the slide makes a sound");
        Check(b.tiles[Maze.Index(4, row)].id == crown && b.tiles[Maze.Index(4, row)].loot != Loot.None, "a treasure rides on its tile");
        Check(Maze.Cell(rider.position) == Maze.Index(6, row), "a hunter rides on its tile");
        Check(b.spare.id == fallen && Maze.Cell(me.position) == Maze.Index(0, row), "a hunter on the tile that falls off comes back in at the other end");
        Check(s.players[2].position.x == bystander.x && s.players[2].position.z == bystander.z, "other rows stay where they are");
        MazeInvariants(s);
        // Nobody moves while the row slides, and a second push waits.
        var hold = new Intent { move = new Point(1, 0), run = true, push = new Push(Maze.North, 2, 0), plan = Plan.Open };
        orders = new Intent?[] { hold, hold, hold, hold };
        string frozen = Snap(s.players);
        for (int t = 1; t < Maze.SlideTicks; t++)
        {
            run.Step(s, orders);
            Check(b.phase == Phase.Sliding && Snap(s.players) == frozen, "everything is frozen for the slide");
        }
        b.meter[1] = b.meter[2] = b.meter[3] = 0;
        run.Step(s, orders);
        Check(b.phase == Phase.Running && b.planner == -1 && b.settled == s.tick, "the slide takes one second");
        run.Step(s, orders);
        Check(b.phase == Phase.Running && b.meter[0] == 1 && Snap(s.players) != frozen, "the meter starts to fill again and everyone runs");

        // A treasure on the tile that falls off waits on the spare until a push brings it back.
        s = NewMaze(9);
        b = s.maze;
        foreach (var c in s.players) c.position = Maze.Centre(Maze.Index(4, 4));
        int exit = Maze.Exit(new Push(Maze.South, 7, 0));
        Stock(b, exit, true);
        Stock(b, Maze.Index(4, 4), false);
        int before2 = b.left;
        run.Step(s, new Intent?[] { new Intent { push = new Push(Maze.South, 7, 0) }, new Intent(), new Intent(), new Intent() });
        Check(b.spare.loot != Loot.None && b.left == before2, "a treasure that falls off waits on the spare");
        MazeInvariants(s);
        Console.WriteLine("Maze · 40 pushes undo exactly, and hunters and treasures ride with their tiles");
    }

    static void MazeFreeze()
    {
        var run = new Runner();
        var s = NewMaze(11);
        var b = s.maze;
        var walk = new Intent { move = new Point(1, 1) };
        var open = new Intent { plan = Plan.Open };
        Intent?[] Orders(Intent mine) => new Intent?[] { mine, walk, walk, walk };
        b.meter[0] = Maze.MeterFull - 2;
        run.Step(s, Orders(open));
        Check(b.phase == Phase.Running && b.meter[0] == Maze.MeterFull - 1, "the push view needs a full meter");
        run.Step(s, Orders(open));
        Check(b.phase == Phase.Planning && b.planner == 0 && b.planTicks == 0, "a full meter stops time for everyone");
        string frozen = Snap(s.players);
        for (int t = 0; t < 600; t++) run.Step(s, Orders(walk));
        Check(b.phase == Phase.Planning && Snap(s.players) == frozen, "one person may plan for as long as they like");
        Check(run.Step(s, new Intent?[] { walk, new Intent { push = new Push(0, 0, 0) }, walk, walk }).Count == 0 &&
            b.phase == Phase.Planning, "only the planner can push while time is stopped");
        run.Step(s, Orders(new Intent { plan = Plan.Close }));
        Check(b.phase == Phase.Running && b.planner == -1 && b.meter[0] == Maze.MeterFull, "backing out keeps the meter");
        run.Step(s, Orders(open));
        run.Step(s, Orders(new Intent { push = new Push(Maze.North, 5, 2) }));
        Check(b.phase == Phase.Sliding && b.meter[0] == 0 && b.side == Maze.North && b.line == 5, "pushing spends the meter");
        for (int t = 0; t < Maze.SlideTicks; t++) run.Step(s, Orders(walk));
        Check(b.phase == Phase.Running, "then everyone runs again");
        run.Step(s, Orders(new Intent { push = new Push(Maze.South, 5, 0) }));
        Check(b.phase == Phase.Running, "an empty meter cannot push");
        for (int t = 0; t < Maze.MeterFull; t++) run.Step(s, Orders(walk));
        run.Step(s, Orders(new Intent { push = new Push(Maze.South, 5, 0) }));
        Check(b.phase == Phase.Running && b.meter[0] == Maze.MeterFull, "the spare may not go straight back in");
        MazeInvariants(s);

        // With more than one person, planning has a time limit and the lower slot goes first.
        s = NewMaze(11, 2);
        b = s.maze;
        Check(!s.players[1].npc && s.players[2].npc && b.planLimit == Maze.PlanLimit, "two people share one board");
        run.Step(s, new Intent?[] { open, open, null, null });
        Check(b.phase == Phase.Planning && b.planner == 0 && b.planTicks == Maze.PlanLimit, "two requests in one tick go in slot order");
        for (int t = 1; t < Maze.PlanLimit; t++) run.Step(s, new Intent?[] { new Intent(), open, null, null });
        Check(b.phase == Phase.Planning && b.planTicks == 1, "the countdown is in the state");
        run.Step(s, new Intent?[] { new Intent(), new Intent(), null, null });
        Check(b.phase == Phase.Running && b.meter[0] == 0 && b.meter[1] == Maze.MeterFull, "time runs out and the push is spent");
        run.Step(s, new Intent?[] { new Intent { push = new Push(0, 1, 0) }, new Intent { push = new Push(1, 2, 0) }, null, null });
        Check(b.phase == Phase.Sliding && b.planner == 1 && b.side == 1 && b.line == 2, "the next person with a full meter pushes");
        Console.WriteLine("Maze · stopping time, backing out, the no-undo rule and the planning countdown");
    }

    static void MazeTies()
    {
        var run = new Runner();
        var idle = new Intent?[] { new Intent(), new Intent(), new Intent(), new Intent() };
        var s = NewMaze(3);
        var b = s.maze;
        int at = Array.FindIndex(b.tiles, t => t.loot != Loot.None);
        var loot = b.tiles[at].loot;
        Point centre = Maze.Centre(at);
        s.players[2].position = centre + new Point(.5f, 0);
        s.players[1].position = centre + new Point(-.5f, 0);
        s.players[3].position = centre + new Point(0, .7f);
        var effects = run.Step(s, idle);
        Check(b.score[1] == 1 && b.score[2] == 0 && b.left == Maze.Treasures - 1 && b.tiles[at].loot == Loot.None, "at the same distance the lower slot takes it");
        Check(effects.Count == 1 && effects[0].cue == Cue.Treasure && effects[0].slot == 1 && effects[0].loot == loot, "one find, one sound");
        at = Array.FindIndex(b.tiles, t => t.loot != Loot.None);
        centre = Maze.Centre(at);
        s.players[0].position = centre + new Point(.6f, 0);
        s.players[3].position = centre + new Point(0, -.3f);
        run.Step(s, idle);
        Check(b.score[3] == 1 && b.score[0] == 0, "the closer hunter takes it");
        at = Array.FindIndex(b.tiles, t => t.loot != Loot.None);
        s.players[0].position = Maze.Centre(at) + new Point(.95f, 0);
        run.Step(s, idle);
        Check(b.score[0] == 0, "a treasure has to be touched");
        MazeInvariants(s);

        // The round ends when the last treasure is found. A tie stays a tie.
        s = NewMaze(3);
        b = s.maze;
        int slot = 0;
        while (b.left > 0)
        {
            at = Array.FindIndex(b.tiles, t => t.loot != Loot.None);
            Check(b.phase == Phase.Running, "play goes on until all are found");
            s.players[slot++ % 2].position = Maze.Centre(at);
            effects = run.Step(s, idle);
        }
        Check(b.phase == Phase.Over && b.score[0] == 12 && b.score[1] == 12 && effects.Any(e => e.cue == Cue.Finish), "all found: the round is over, 12 each");
        string end = Save(s);
        var go = new Intent { move = new Point(0, 1), plan = Plan.Open, push = new Push(0, 0, 0) };
        run.Step(s, new Intent?[] { go, go, go, go });
        s.tick--;
        Check(Save(s) == end, "nothing changes after the end");
        Console.WriteLine("Maze · first touch takes a treasure, ties go to the closer hunter, and 12 against 12 is a tie");
    }

    // A stand-in for a person: walks like a computer hunter at its own speed and, when nothing
    // is in reach and the meter is full, stops time and pushes toward the nearest treasure.
    sealed class StandIn
    {
        readonly Brain brain = new Brain();
        readonly int[] steps = new int[Maze.Count];
        public float speed = 1;
        public bool run;
        // How long this player looks at the push view, and how often the push is a wild guess.
        public int think = 5 * Rules.Rate;
        public double guess;
        public int pushes, thinking;
        int waited;

        public Intent Decide(GameState s, int slot)
        {
            var b = s.maze;
            if (b.phase == Phase.Planning && b.planner == slot)
            {
                thinking++;
                if (++waited < think) return default;
                waited = 0;
                pushes++;
                uint salt = (uint)(s.tick * 31 + slot);
                if (Rng.Next(ref salt) < guess)
                {
                    var wild = new Push((int)(Rng.Next(ref salt) * 4), (int)(Rng.Next(ref salt) * Maze.Side), (int)(Rng.Next(ref salt) * 4));
                    if (Maze.Allowed(b, wild)) return new Intent { push = wild };
                }
                return new Intent { push = Maze.Advise(s, slot, (uint)s.tick) };
            }
            if (b.phase != Phase.Running) return default;
            Maze.Flood(b, Maze.Cell(s.players[slot].position), steps);
            bool any = false;
            for (int i = 0; i < Maze.Count; i++) any |= steps[i] >= 0 && b.tiles[i].loot != Loot.None;
            if (!any && b.meter[slot] >= Maze.MeterFull) return new Intent { plan = Plan.Open };
            var walk = brain.Decide(s, slot);
            walk.move = walk.move.Unit * speed;
            walk.run = run;
            return walk;
        }
    }

    static (int ticks, int[] score, int pushes, int frozen) MazeRound(uint seed, Func<StandIn> player, bool check)
    {
        var s = NewMaze(seed);
        var run = new Runner();
        var me = player();
        var orders = new Intent?[Maze.Hunters];
        int frozen = 0;
        const int limit = 40 * 60 * Rules.Rate;
        while (s.maze.phase != Phase.Over)
        {
            Check(s.tick < limit, "a round ends within 40 minutes (seed " + seed + ")");
            orders[0] = me.Decide(s, 0);
            if (s.maze.phase != Phase.Running) frozen++;
            run.Step(s, orders);
            if (check && s.tick % 7 == 0) MazeInvariants(s);
        }
        MazeInvariants(s);
        return (s.tick, s.maze.score, me.pushes, frozen);
    }

    static void MazeRounds()
    {
        // Same seed, same intents, same game, including after a save in the middle of a slide.
        var first = NewMaze(21);
        var second = NewMaze(21);
        var a = new Runner();
        var c = new Runner();
        var one = new StandIn { think = 3 };
        var two = new StandIn { think = 3 };
        var orders = new Intent?[Maze.Hunters];
        GameState restored = null;
        Runner d = null;
        var three = new StandIn { think = 3 };
        for (int t = 0; t < 9000 && first.maze.phase != Phase.Over; t++)
        {
            orders[0] = one.Decide(first, 0);
            a.Step(first, orders);
            orders[0] = two.Decide(second, 0);
            c.Step(second, orders);
            if (restored == null && first.maze.phase == Phase.Sliding && first.maze.slideTicks == 12)
            {
                restored = System.Text.Json.JsonSerializer.Deserialize<GameState>(Save(first), Fields);
                d = new Runner();
            }
            else if (restored != null)
            {
                orders[0] = three.Decide(restored, 0);
                d.Step(restored, orders);
            }
        }
        Check(Save(first) == Save(second), "the same seed and intents give the same game");
        Check(restored != null && Save(restored) == Save(first), "a snapshot and the next intents continue the same game");

        // Computer hunters never push: left alone, the maze never moves.
        var alone = NewMaze(33);
        string board = Layout(alone.maze);
        var nobody = new Intent?[Maze.Hunters];
        for (int t = 0; t < 60 * Rules.Rate; t++)
        {
            a.Step(alone, nobody);
            if (t % 11 == 0) MazeInvariants(alone);
        }
        Check(Layout(alone.maze) == board && alone.maze.side == -1 &&
            alone.maze.meter.All(m => m == Maze.MeterFull), "computer hunters cannot change the maze");
        Check(alone.maze.score.Sum() > 0, "computer hunters collect what they can reach");

        // A bot that pushes toward the nearest treasure finishes every round.
        var rounds = new List<(int ticks, int[] score, int pushes, int frozen)>();
        for (uint seed = 1; seed <= 60; seed++)
            rounds.Add(MazeRound(seed, () => new StandIn { run = true }, seed <= 12));
        Report("a careful player who runs", rounds);

        // A child: walks, takes longer over the push view and guesses one push in three.
        rounds.Clear();
        for (uint seed = 101; seed <= 160; seed++)
            rounds.Add(MazeRound(seed, () => new StandIn { speed = .9f, think = 8 * Rules.Rate, guess = .34 }, false));
        Report("a child who walks and sometimes guesses", rounds);
    }

    static void Report(string who, List<(int ticks, int[] score, int pushes, int frozen)> rounds)
    {
        double Minutes(Func<(int ticks, int[] score, int pushes, int frozen), double> pick) => rounds.Average(pick) / Rules.Rate / 60;
        var lengths = rounds.Select(r => r.ticks / (double)Rules.Rate / 60).OrderBy(m => m).ToArray();
        int wins = rounds.Count(r => r.score[0] == r.score.Max());
        Console.WriteLine($"Maze · {rounds.Count} rounds by {who}: {Minutes(r => r.ticks):F1} min on average " +
            $"({lengths[0]:F1}–{lengths[^1]:F1}), {Minutes(r => r.frozen):F1} min of it frozen, {rounds.Average(r => r.pushes):F0} pushes, " +
            $"{rounds.Average(r => r.score[0]):F1} of {Maze.Treasures} treasures, wins or ties {wins * 100 / rounds.Count}%");
    }

    static void Mazes()
    {
        MazeBoards();
        MazeWalls();
        MazePushes();
        MazeFreeze();
        MazeTies();
        MazeRounds();
    }
}
