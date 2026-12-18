namespace Island.Simulation
{
    // A computer hunter sends the same Intent a person does and never asks for a push.
    // Nothing is remembered between ticks: the same snapshot always gives the same step.
    internal sealed class MazeBrain
    {
        readonly int[] steps = new int[Maze.Count], parent = new int[Maze.Count];

        public Intent Decide(GameState state, int slot)
        {
            var board = state.maze;
            // A short pause after the maze changes, staggered so three hunters do not set off as one.
            if (board.phase != Phase.Running || state.tick - board.settled < Maze.Wait + slot * 6)
                return default;
            var self = state.players[slot];
            int here = Maze.Cell(self.position);
            Maze.Flood(board, here, steps, parent);
            int goal = -1, best = int.MaxValue;
            for (int i = 0; i < Maze.Count; i++)
                if (steps[i] >= 0 && board.tiles[i].loot != Loot.None && steps[i] < best)
                {
                    best = steps[i];
                    goal = i;
                }
            if (goal < 0)
            {
                // Nothing in reach. Wait at the reachable spot nearest a treasure.
                for (int i = 0; i < Maze.Count; i++)
                {
                    if (board.tiles[i].loot == Loot.None) continue;
                    for (int k = 0; k < Maze.Count; k++)
                    {
                        if (steps[k] < 0) continue;
                        int gap = System.Math.Abs(i % Maze.Side - k % Maze.Side) +
                            System.Math.Abs(i / Maze.Side - k / Maze.Side);
                        int cost = gap * 1000 + steps[k];
                        if (cost >= best) continue;
                        best = cost;
                        goal = k;
                    }
                }
                if (goal < 0) return default;
            }
            Point target = Maze.Centre(here);
            if (goal != here)
            {
                int next = goal;
                while (parent[next] != here) next = parent[next];
                // Head for the next tile only once lined up with the path that leads there.
                Point axis = (Maze.Centre(next) - target).Unit;
                float across = (self.position - target).Dot(axis.Right);
                if (System.Math.Abs(across) <= Maze.Lane - Rules.Body - .05f)
                    target = Maze.Centre(next);
            }
            Point delta = target - self.position;
            if (delta.LengthSquared < .15f * .15f) return default;
            return new Intent { move = delta.Unit * Maze.Stroll };
        }
    }
}
