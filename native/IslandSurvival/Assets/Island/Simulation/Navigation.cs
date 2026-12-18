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
        readonly int[] parent = new int[Count], cost = new int[Count], seen = new int[Count];
        readonly int[] queue = new int[Count + 1], location = new int[Count], rank = new int[Count];
        int stamp, size;
        // Cache only routes with identical endpoints. The exact steering from
        // either end of a cell is recomputed from the current snapshot.
        sealed class Route
        {
            public int start = -1, goal, length;
            public int[] cells = new int[256];
        }
        readonly Route[] routes = new Route[Rules.Slots];
        readonly bool[] blocked = new bool[Count];
        static readonly int[] Neighbors = { 1, -1, Side, -Side, Side + 1, Side - 1, -Side + 1, -Side - 1 };
        Obstacle[] geometry;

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
            foreach (var route in routes) if (route != null) route.start = -1;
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
            int nearest = CellOf(p.z) * Side + CellOf(p.x);
            if (!blocked[nearest] && Forest.Clear(geometry, p, Centre(nearest), Clearance)) return nearest;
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

        // A full map flood for each moving target was disproportionately costly
        // with six opponents. An indexed A* heap visits just the useful corridor.
        void Push(int cell, int goal)
        {
            int dx = Math.Abs(cell % Side - goal % Side), dz = Math.Abs(cell / Side - goal / Side);
            int estimate = 10 * Math.Max(dx, dz) + 4 * Math.Min(dx, dz);
            rank[cell] = (cost[cell] + estimate) * 4096 + estimate;
            int i = location[cell];
            if (i == 0) i = ++size;
            while (i > 1 && rank[queue[i / 2]] > rank[cell])
            {
                queue[i] = queue[i / 2];
                location[queue[i]] = i;
                i /= 2;
            }
            queue[i] = cell;
            location[cell] = i;
        }

        int Pop()
        {
            int first = queue[1], last = queue[size--];
            if (size > 0)
            {
                int i = 1;
                while (2 * i <= size)
                {
                    int k = i * 2;
                    if (k < size && rank[queue[k + 1]] < rank[queue[k]]) k++;
                    if (rank[queue[k]] >= rank[last]) break;
                    queue[i] = queue[k];
                    location[queue[i]] = i;
                    i = k;
                }
                queue[i] = last;
                location[last] = i;
            }
            location[first] = -1;
            return first;
        }

        void Search(Route route, int start, int goal)
        {
            route.start = start;
            route.goal = goal;
            route.length = 0;
            if (++stamp == int.MaxValue) { Array.Clear(seen, 0, Count); stamp = 1; }
            size = 0;
            seen[goal] = stamp;
            cost[goal] = location[goal] = 0;
            Push(goal, start);
            while (size > 0)
            {
                int i = Pop();
                if (i == start)
                {
                    while (i != goal)
                    {
                        if (route.length == route.cells.Length) Array.Resize(ref route.cells, route.length * 2);
                        route.cells[route.length++] = i = parent[i];
                    }
                    return;
                }
                for (int d = 0; d < Neighbors.Length; d++)
                {
                    int step = Neighbors[d], j = i + step;
                    if (blocked[j]) continue;
                    int price = cost[i] + (d < 4 ? 10 : 14);
                    if (seen[j] == stamp && (location[j] < 0 || cost[j] <= price)) continue;
                    if (d >= 4)
                    {
                        int vertical = step < 0 ? -Side : Side;
                        if (blocked[i + vertical] || blocked[j - vertical]) continue;
                    }
                    if (seen[j] != stamp) location[j] = 0;
                    seen[j] = stamp;
                    cost[j] = price;
                    parent[j] = i;
                    Push(j, start);
                }
            }
        }

        public Point Toward(Obstacle[] obstacles, Point from, Point to, int slot = 0)
        {
            if (Forest.Clear(obstacles, from, to, Clearance)) return (to - from).Unit;
            if (!Matches(obstacles)) Rasterize(obstacles);
            int cell = Nearest(from), destination = Nearest(to);
            if (cell < 0 || destination < 0) return (to - from).Unit;
            var route = routes[slot] ??= new Route();
            if (cell != route.start || destination != route.goal) Search(route, cell, destination);
            if (route.length == 0) return (to - from).Unit;
            // Look a few metres ahead, without cutting through a corner.
            for (int i = Math.Min(route.length, 7) - 1; i >= 0; i--)
            {
                var aim = Centre(route.cells[i]);
                if (Forest.Clear(geometry, from, aim, Clearance)) return (aim - from).Unit;
            }
            return (Centre(cell) - from).Unit;
        }
    }
}
