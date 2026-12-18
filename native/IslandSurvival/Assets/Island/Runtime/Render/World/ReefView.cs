using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    // Only the swimmers need a per-frame update. The cutaway, water, beams
    // and drifting particles all follow the same shader clock as the actors.
    public sealed class ReefView
    {
        readonly ReefWildlife wildlife;

        public ReefView(Transform parent, Paint paint, GameState state)
        {
            var reef = Group(parent, "Sunlit reef");
            paint.sky.shader = Paint.Load<Shader>("Shaders/ReefSky");
            paint.sky.name = "Through the surface";
            RenderSettings.skybox = paint.sky;

            var shoals = new ReefGarden(reef, paint);
            shoals.Build(state);
            ReefWater.Build(reef, paint, shoals.Springs);
            wildlife = new ReefWildlife(reef, paint);
        }

        public static float Ground(Point p)
        {
            float distance = p.Length;
            float slope = Clamp01((Abs(p.x) + Max(0, p.z + 11) - 1.5f) / 9);
            float dune = .34f * Sin(p.x * .21f - .14f * p.z) +
                .19f * Cos(.41f * p.z) + .12f * Sin(.52f * p.x + p.z * .24f);
            float swale = .043f * Sin(1.24f * p.x + .61f * p.z + .55f * Sin(.8f * p.z));
            float shelf = Max(0, distance - Forest.Radius - .4f);
            return slope * dune + swale - shelf * shelf * .065f;
        }

        public void Tick(float time, Vector3 eye, Vector3 target) => wildlife.Swim(time, eye, target);
    }

    // The builder and its temporary vertex buffers are only needed once.
    sealed partial class ReefGarden
    {
        const int Tiles = 8, Cells = 53, Span = Tiles * Cells;
        const float Step = .375f, Half = Span * Step / 2;
        static readonly Vector3 Up = Vector3.up;
        static readonly Vector3 Forward = Vector3.forward;
        static readonly Vector3 Right = Vector3.right;
        readonly Transform root;
        readonly Paint paint;
        readonly Scatter rng = new Scatter(7496);
        readonly float[] shade = new float[(Span + 1) * (Span + 1)];
        readonly Batch[] stone = new Batch[Tiles * Tiles];
        readonly Batch[] reef = new Batch[Tiles * Tiles];
        readonly Batch[] plants = new Batch[Tiles * Tiles];
        readonly Batch pearls = new Batch();
        public readonly List<Vector3> Springs = new List<Vector3>();

        public ReefGarden(Transform root, Paint paint)
        {
            this.root = root;
            this.paint = paint;
        }

        static Vector3 At(Point point, float up = 0) =>
            new Vector3(point.x, ReefView.Ground(point) + up, point.z);

        static Vector3 Seabed(Vector3 v, float up = 0) => At(new Point(v.x, v.z), up);

        static Vector3 Normal(Point p)
        {
            var x = new Point(.13f, 0);
            var z = new Point(0, .13f);
            return new Vector3(ReefView.Ground(p - x) - ReefView.Ground(p + x), .26f,
                ReefView.Ground(p - z) - ReefView.Ground(p + z)).normalized;
        }

        static Batch Cell(Batch[] group, Vector3 at)
        {
            int x = Clamp(FloorToInt(at.x / 17) + Tiles / 2, 0, Tiles - 1);
            int z = Clamp(FloorToInt(at.z / 17) + Tiles / 2, 0, Tiles - 1);
            return group[x + z * Tiles] ??= new Batch();
        }

        public void Build(GameState state)
        {
            Outcrops(state);
            Vistas();
            Gardens();
            Sand();

            var life = paint.Material("ReefLife");
            var current = paint.Material("ReefLife");
            current.SetFloat("_Motion", 1);
            var rock = paint.Material("ReefStone");
            void Draw(Batch[] group, Material material, string label, bool cast)
            {
                foreach (var batch in group)
                    if (batch != null && batch.Count > 0)
                        batch.Draw(paint, root, label, material, cast).gameObject.layer = Meadow.DetailLayer;
            }
            Draw(stone, rock, "Limestone", true);
            Draw(reef, life, "Coral gardens", true);
            Draw(plants, current, "Kelp and sea grass", false);
            var nacre = paint.Material("ReefLife");
            nacre.SetFloat("_Motion", 5);
            pearls.Draw(paint, root, "Pearls", nacre);
        }

        void Contact(Vector3 p, float radius, float opacity)
        {
            float cx = (p.x + Half) / Step, cy = (p.z + Half) / Step;
            float r = radius / Step;
            int left = Max(0, CeilToInt(cx - r)), right = Min(Span, FloorToInt(cx + r));
            int bottom = Max(0, CeilToInt(cy - r)), top = Min(Span, FloorToInt(cy + r));
            for (int y = bottom; y <= top; y++)
                for (int x = left; x <= right; x++)
                {
                    float dx = x - cx, dy = y - cy;
                    float strength = Max(0, 1 - (dx * dx + dy * dy) / (r * r));
                    int i = x + y * (Span + 1);
                    shade[i] = Max(shade[i], opacity * strength * strength);
                }
        }

        void Sand()
        {
            var sand = paint.Material("ReefSand");
            for (int z = 0; z < Tiles; z++)
                for (int x = 0; x < Tiles; x++)
                {
                    var tile = new Batch();
                    for (int row = 0; row <= Cells; row++)
                        for (int col = 0; col <= Cells; col++)
                        {
                            int gx = x * Cells + col, gz = z * Cells + row;
                            var p = new Point(gx * Step - Half, gz * Step - Half);
                            float edge = PerlinNoise(p.x * .49f + 63, p.z * .48f + 114);
                            float track = Reef.TrailDistance(p) + edge * 1.16f - .58f;
                            float shelf = Clamp01((p.Length - Forest.Radius + 3.5f) * .18f);
                            float pool = PerlinNoise(p.x * .18f + 53, p.z * .21f + 46);
                            var color = new Color(Clamp01(1 - track / 4.36f), pool, shelf,
                                1 - shade[gx + (Span + 1) * gz]);
                            int k = tile.Vertex(At(p), Normal(p), color);
                            if (row != 0 && col != 0 && p.LengthSquared < (Forest.Radius + 10.6f) * (Forest.Radius + 10.6f))
                                tile.Quad(k - Cells - 2, k - 1, k, k - Cells - 1);
                        }
                    if (tile.HasFaces) tile.Draw(paint, root, "Sand waves", sand, false);
                }
        }
    }
}
