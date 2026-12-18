using Island.Simulation;
using UnityEngine;
using static UnityEngine.Mathf;

namespace Island.World
{
    // The maze landscape is a function of the board and of the place. It never asks which tile
    // a point is on, so the ground and the walls run across tile borders without a seam.
    public static class MazeLand
    {
        // Tiles along the edge of the board also carry this much of the land beyond it.
        // Past the skirt the land no longer depends on the board.
        public const float Skirt = 3, Rim = 15;
        const float Reach = 3.2f;

        public static float Top(Realm realm) => realm == Realm.City ? 3 : realm == Realm.Reef ? 2.05f : 2.2f;

        // Paths are level enough that a bush planted on one tile still sits right on another.
        public static float Ground(Point p) =>
            .06f * Sin(p.x * .31f + .6f * Sin(p.z * .23f)) + .045f * Cos(p.z * .37f - p.x * .11f);

        public static Vector3 At(Point p, float up = 0) => new Vector3(p.x, Ground(p) + up, p.z);

        // Distance to the edge of the ground the rules let you walk on.
        // Positive inside a wall, negative on a path. Everything beyond the board is wall.
        public static float Depth(MazeBoard board, float x, float z)
        {
            const int last = Maze.Side * 3 - 1;
            bool beyond = Abs(x) > Maze.Half || Abs(z) > Maze.Half;
            int bx = Maze.Band(x), bz = Maze.Band(z);
            bool solid = beyond || Maze.Solid(board, bx, bz);
            int span = solid ? 2 : 1;
            float best = Reach * Reach;
            for (int j = Max(0, bz - span); j <= Min(last, bz + span); j++)
                for (int i = Max(0, bx - span); i <= Min(last, bx + span); i++)
                {
                    if (Maze.Solid(board, i, j) == solid) continue;
                    float dx = x - Clamp(x, Maze.Low(i), Maze.High(i));
                    float dz = z - Clamp(z, Maze.Low(j), Maze.High(j));
                    best = Min(best, dx * dx + dz * dz);
                }
            float d = Sqrt(best);
            return solid ? d : -Min(d, Min(Maze.Half - Abs(x), Maze.Half - Abs(z)));
        }

        // A bank of rock or coral does not follow a ruler. Its foot stays a little behind the
        // line the rules use, so a hunter pressed against a wall never stands inside it.
        public static float Wander(float x, float z) =>
            -.13f + .36f * (PerlinNoise(x * .43f + 131, z * .43f + 177) - .5f)
            + .14f * (PerlinNoise(x * 1.3f + 105, z * 1.3f + 191) - .5f);

        // 0 below `from`, 1 above `to`, and a soft S between. Unity's SmoothStep takes
        // its arguments the other way round from the one in shaders.
        public static float Ease(float from, float to, float x) => SmoothStep(0, 1, InverseLerp(from, to, x));

        // Height of a bank above the ground, from how deep the point is inside it.
        public static float Lift(Realm realm, float depth, float x, float z)
        {
            if (depth <= 0) return 0;
            float rise = Ease(0, .42f, depth);
            float crown = .3f * Ease(.45f, 1.5f, depth);
            float bumps = (PerlinNoise(x * .9f + 140, z * .9f + 160) - .5f) * .24f;
            float outside = Max(Abs(x), Abs(z)) - Maze.Half;
            // The camera can hang a few metres past the edge of the board. The land rises
            // only beyond that, so it never stands in front of the lens.
            float ridge = 1.7f * Ease(5.5f, 12, outside);
            return rise * (Top(realm) - .3f + crown + bumps + ridge);
        }
    }
}
