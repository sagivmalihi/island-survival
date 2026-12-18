using System;
using System.Collections.Generic;

namespace Island.Simulation
{
    // The maze has its own step. It shares the characters, the walk and the jump with the islands.
    public sealed partial class Runner
    {
        Intent[] orders = Array.Empty<Intent>();

        IReadOnlyList<Effect> StepMaze(GameState state, Intent?[] intents)
        {
            var board = state.maze;
            int count = state.players.Length;
            if (orders.Length != count) orders = new Intent[count];
            // Every controller sees the same snapshot from before the tick.
            for (int i = 0; i < count; i++)
                orders[i] = (i < intents.Length ? intents[i] : null) ?? brain.Decide(state, i);
            switch (board.phase)
            {
                case Phase.Running:
                    for (int i = 0; i < count; i++)
                        Move(state, i, state.players[i], orders[i]);
                    Gather(state);
                    if (board.left == 0)
                    {
                        board.phase = Phase.Over;
                        effects.Add(new Effect(Leader(board), default, Cue.Finish));
                        break;
                    }
                    for (int i = 0; i < count; i++)
                        board.meter[i] = Math.Min(Maze.MeterFull, board.meter[i] + 1);
                    // One push at a time. Two requests in the same tick go in slot order.
                    for (int i = 0; i < count; i++)
                    {
                        if (board.meter[i] < Maze.MeterFull) continue;
                        if (orders[i].push is Push push && Maze.Allowed(board, push))
                        {
                            Launch(state, i, push);
                            break;
                        }
                        if (orders[i].plan != Plan.Open) continue;
                        board.phase = Phase.Planning;
                        board.planner = i;
                        board.planTicks = board.planLimit;
                        break;
                    }
                    break;
                case Phase.Planning:
                    var order = orders[board.planner];
                    if (order.push is Push chosen && Maze.Allowed(board, chosen))
                        Launch(state, board.planner, chosen);
                    else if (order.plan == Plan.Close)
                        Resume(state);
                    else if (board.planLimit > 0 && --board.planTicks <= 0)
                    {
                        // Running out of time spends the push, so nobody can hold a shared game frozen.
                        board.meter[board.planner] = 0;
                        Resume(state);
                    }
                    break;
                case Phase.Sliding:
                    if (--board.slideTicks <= 0)
                        Resume(state);
                    break;
            }
            state.tick++;
            return effects;
        }

        static void Resume(GameState state)
        {
            var board = state.maze;
            if (board.phase == Phase.Sliding) board.settled = state.tick + 1;
            board.phase = Phase.Running;
            board.planner = -1;
            board.planTicks = board.slideTicks = 0;
        }

        void Launch(GameState state, int slot, Push push)
        {
            var board = state.maze;
            Maze.Shift(board, push);
            foreach (var c in state.players)
                c.position = Maze.Ride(board, push, c.position);
            board.meter[slot] = 0;
            board.phase = Phase.Sliding;
            board.planner = slot;
            board.planTicks = 0;
            board.slideTicks = Maze.SlideTicks;
            effects.Add(new Effect(slot, state.players[slot].position, Cue.Slide));
        }

        // The first hunter to touch a treasure takes it. A treasure sits in the middle of its
        // tile, so only hunters on that tile can be touching it.
        void Gather(GameState state)
        {
            var board = state.maze;
            const float reach = Rules.PickupRadius * Rules.PickupRadius;
            for (int i = 0; i < state.players.Length; i++)
            {
                int at = Maze.Cell(state.players[i].position);
                var loot = board.tiles[at].loot;
                if (loot == Loot.None) continue;
                Point centre = Maze.Centre(at);
                float mine = (state.players[i].position - centre).LengthSquared;
                if (mine > reach) continue;
                // In the same tick the closer hunter takes it, and the lower slot if they tie.
                bool beaten = false;
                for (int j = 0; j < state.players.Length && !beaten; j++)
                {
                    if (j == i) continue;
                    float theirs = (state.players[j].position - centre).LengthSquared;
                    beaten = theirs < mine || (theirs == mine && j < i);
                }
                if (beaten) continue;
                board.tiles[at].loot = Loot.None;
                board.score[i] += Maze.Value(loot);
                board.left--;
                effects.Add(new Effect(i, centre, Cue.Treasure, loot: loot));
            }
        }

        static int Leader(MazeBoard board)
        {
            int best = 0;
            for (int i = 1; i < board.score.Length; i++)
                if (board.score[i] > board.score[best]) best = i;
            return best;
        }
    }
}
