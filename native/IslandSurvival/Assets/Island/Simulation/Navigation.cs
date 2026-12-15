using System;

namespace Island.Simulation
{
    // A small, derived grid only for detours. No search progress or decision survives
    // a tick. A new runner with the same snapshot must choose the same next step.
    internal sealed class Navigation
    {
        const float Cell = .625f;
        const int Half = (int)(Forest.Radius / Cell) + 1;
        const int Side = 2 * Half + 1;
        const int Count = Side * Side;
        const float Clearance = Rules.Body - .0001f;
        readonly int[] next = new int[Count], queue = new int[Count];
        readonly bool[] blocked = new bool[Count];
        static readonly int[] Neighbors = { 1, -1, Side, -Side, Side + 1, Side - 1, -Side + 1, -Side - 1 };
        Obstacle[] geometry;
        int goal = -1;

        static int CellOf(float x) => Math.Min(Side - 1, Math.Max(0, Half + (int)Math.Round(x / Cell)));
        static Point Centre(int i) => new Point((i % Side - Half) * Cell, (i / Side - Half) * Cell);

        bool Matches(Obstacle[] obstacles)
        {
            if (geometry == null || geometry.Length != obstacles.Length)
                return false;
            for (int i = 0; i < geometry.Length; i++)
            {
                var a = geometry[i];
                var b = obstacles[i];
                if (a.radius != b.radius || a.at.x != b.at.x || a.at.z != b.at.z)
                    return false;
            }
            return true;
        }

        void Rasterize(Obstacle[] obstacles)
        {
            geometry = (Obstacle[])obstacles.Clone();
            goal = -1;
            const float edge = Forest.Radius - Rules.Body;
            // The outermost row and column are always outside the island.
            for (int i = 0; i < Count; i++)
                blocked[i] = Centre(i).LengthSquared > edge * edge;
            foreach (var o in geometry)
            {
                float gap = o.radius + Rules.Body + .065f;
                for (int z = CellOf(o.at.z - gap); z <= CellOf(o.at.z + gap); z++)
                    for (int x = CellOf(o.at.x - gap); x <= CellOf(o.at.x + gap); x++)
                    {
                        int i = z * Side + x;
                        if ((Centre(i) - o.at).LengthSquared < gap * gap)
                            blocked[i] = true;
                    }
            }
        }

        int Nearest(Point p)
        {
            int best = -1;
            float distance = float.MaxValue;
            for (int z = CellOf(p.z - 1.6f); z <= CellOf(p.z + 1.6f); z++)
                for (int x = CellOf(p.x - 1.6f); x <= CellOf(p.x + 1.6f); x++)
                {
                    int i = z * Side + x;
                    if (blocked[i])
                        continue;
                    float d = (Centre(i) - p).LengthSquared;
                    if (d >= distance || !Forest.Clear(geometry, p, Centre(i), Clearance))
                        continue;
                    distance = d;
                    best = i;
                }
            return best;
        }

        void Flood(int destination)
        {
            goal = destination;
            Array.Fill(next, -1);
            int read = 0, write = 0;
            next[goal] = goal;
            queue[write++] = goal;
            while (read < write)
            {
                int i = queue[read++];
                foreach (int step in Neighbors)
                {
                    int j = i + step;
                    if (blocked[j] || next[j] != -1)
                        continue;
                    if (Math.Abs(step) > 1 && Math.Abs(step) != Side)
                    {
                        int vertical = step < 0 ? -Side : Side;
                        if (blocked[i + vertical] || blocked[j - vertical])
                            continue;
                    }
                    next[j] = i;
                    queue[write++] = j;
                }
            }
        }

        public Point Toward(Obstacle[] obstacles, Point from, Point to)
        {
            if (Forest.Clear(obstacles, from, to, Clearance))
                return (to - from).Unit;
            if (!Matches(obstacles))
                Rasterize(obstacles);
            int cell = Nearest(from), destination = Nearest(to);
            if (cell < 0 || destination < 0)
                return (to - from).Unit;
            if (destination != goal)
                Flood(destination);
            if (next[cell] < 0)
                return (to - from).Unit;
            // Aim along the route as far as we can see. This avoids grid-shaped movement.
            while (cell != goal && Forest.Clear(geometry, from, Centre(next[cell]), Clearance))
                cell = next[cell];
            return (Centre(cell) - from).Unit;
        }
    }
}
