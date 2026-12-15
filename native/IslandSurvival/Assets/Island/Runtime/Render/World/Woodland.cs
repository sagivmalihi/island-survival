using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;
using static UnityEngine.Mathf;

namespace Island.World
{
    public static class Woodland
    {
        static readonly Color[] CrownColors = {
            C(0x65ad35), C(0x9abd2b), C(0x4cad51), C(0x429b63), C(0x78b231), C(0x65b945)
        };

        public static void Build(Transform parent, Paint paint, GameState state, TreeCover cover)
        {
            var random = new Scatter(6575);
            var rocks = new Batch();
            foreach (var o in state.obstacles)
            {
                if (o.kind == ObstacleKind.Rail)
                    continue;
                var baseAt = At(o.at, -.08f);
                if (o.kind == ObstacleKind.Stone)
                {
                    Boulder(rocks, random, baseAt, o.radius, true);
                    continue;
                }
                Tree(parent, paint, random, baseAt, o.radius, o.kind == ObstacleKind.Blossom, cover);
            }
            rocks.Draw(paint, parent, "Mossy boulders", paint.solid);
        }

        public static void Boulder(Batch b, Scatter rng, Vector3 at, float size, bool moss)
        {
            float h = rng.Range(.62f, 1.06f);
            var sc = new Vector3(1, h, rng.Range(.78f, 1.18f)) * size;
            var tint = Color.Lerp(C(0x786e72), C(0xb5ab92), rng.Roll);
            b.Puff(at + Vector3.up * (size * .14f), sc, tint, 8, 5, .15f, -.23f);
            if (moss)
            {
                b.Puff(at + Vector3.up * (size * h * .83f), Vector3.Scale(sc, new Vector3(.767f, .37f, .755f)),
                    C(0x88ab31), 9, 4, .12f);
                Leaves.Spray(b, rng, at + Vector3.up * (size * h * 1.14f), .36f * size, C(0x95c541), 6);
            }
        }

        static void Tree(Transform parent, Paint paint, Scatter rng, Vector3 at, float radius, bool blossom, TreeCover cover)
        {
            var trunk = new Batch();
            var leaves = new Batch();
            var radiusScale = Mathf.Clamp(radius / .7f, .78f, 2.45f);
            float height = rng.Range(4.8f, 6.2f) * Pow(radiusScale, .82f);
            bool gateway = at.z < -12 && Abs(at.x) < 6.3f;
            if (gateway)
                height = 5.65f;
            var lean = rng.Circle(radius * .51f);
            if (gateway)
                lean = new Vector3(-Sign(at.x) * .4f, 0, 0);
            var fork = at + lean + Vector3.up * (height * .52f);
            Color bark = Color.Lerp(C(0x794331), C(0x995332), rng.Roll);
            Color leaf = blossom ? C(0xef727c) : CrownColors[rng.Index(CrownColors.Length)];
            Color light = blossom ? C(0xffbca0) : Color.Lerp(leaf, C(0xd9e845), .6f);
            var middle = at + lean * .3f + Vector3.up * height * .19f;
            trunk.Rod(at - Vector3.up * .31f, middle, radius * 1.28f, radius * .795f, Dye(bark, .62f), bark, 17, false, .091f);
            trunk.Rod(middle, fork, radius * .795f, radius * .687f, bark, Dye(bark, 1.14f), 17, true, .091f);
            trunk.Rod(fork, at + Vector3.up * height, radius * .688f, .16f * radius, bark, Dye(bark, 1.17f), 13);
            for (int k = 0; k < 8; k++)
            {
                var dir = rng.Circle(1);
                Vector3 baseEnd = at + dir * radius * rng.Range(1.33f, 2.12f);
                var knuckle = at + dir * radius * .98f + Vector3.up * radius * .31f;
                trunk.Rod(middle - Vector3.up * (.03f * height), knuckle, radius * .43f, radius * .32f, bark, Dye(bark, .77f));
                trunk.Rod(knuckle, baseEnd, radius * .32f, .025f, Dye(bark, .82f), Dye(bark, .69f));
                Leaves.Spray(leaves, rng, at + dir * radius * 1.15f + Vector3.up * .052f,
                    radius * rng.Range(.46f, 1.05f), C(0x569d39), 6, 1.12f);
            }

            int limbs = blossom ? 7 : 5;
            float rotate = rng.Roll * Batch.Tau;
            for (int branch = 0; branch < limbs; branch++)
            {
                float angle = branch * Batch.Tau / limbs + rotate + rng.Range(-.18f, .18f);
                Vector3 d = new Vector3(Sin(angle), 0, Cos(angle));
                float length = height * rng.Range(.287f, .484f);
                var elbow = fork + d * (length * .66f) + Vector3.up * (height * rng.Range(.02f, .155f));
                var end = fork + d * length + Vector3.up * (height * rng.Range(.194f, .438f));
                var start = fork + Vector3.down * rng.Range(0, .43f);
                trunk.Rod(start, elbow, radius * .443f, radius * .279f, Dye(bark, .85f), bark, 10);
                trunk.Puff(elbow, Vector3.one * radius * .284f, bark, 7, 4);
                trunk.Rod(elbow, end, radius * .28f, .055f, bark, Dye(bark, 1.18f), 9);
                var split = (elbow + end) * .5f + rng.Circle(length * .35f) + Vector3.up * .58f;
                trunk.Rod(elbow, split, radius * .165f, .025f, bark, bark, 7);
                float span = height * rng.Range(.237f, .327f);
                Clump(leaves, rng, end, span, Color.Lerp(leaf, light, rng.Range(-.2f, .53f)), blossom);
                Clump(leaves, rng, split, span * .65f, Dye(leaf, .87f), blossom);
                if (branch % 2 == 0)
                {
                    Vector3 p = end + d * (span * .31f) - Vector3.up * .21f;
                    int count = 7 + rng.Index(6);
                    for (int j = 0; j < count; j++)
                    {
                        Vector3 q = p + Vector3.down * .154f + d * .036f;
                        leaves.Rod(p, q, .016f, .012f, C(0x517b24), C(0x6a9629), 4);
                        Vector3 dir = (j % 2 == 0 ? 1 : -1) * new Vector3(-d.z, 0, d.x);
                        Leaves.Blade(leaves, p, (dir - Vector3.up) * .21f, d * .09f, Color.Lerp(C(0x408836), C(0xbdd939), j / (float)count), .037f);
                        p = q;
                    }
                }
            }
            Clump(leaves, rng, at + lean * .42f + Vector3.up * height, height * .397f, light, blossom);
            if (gateway)
            {
                // A leafy arch over the approach, well above the follow camera.
                Vector3 d = -Sign(at.x) * Vector3.right;
                Vector3 elbow = fork + d * 1.72f + Vector3.up * .36f;
                Vector3 end = fork + d * 3.47f + Vector3.up * 1.86f;
                trunk.Rod(fork, elbow, .39f, .26f, bark, bark, 11);
                trunk.Rod(elbow, end, .271f, .118f, bark, bark, 11);
                Clump(leaves, rng, end, 1.68f, leaf, false);
                Leaves.Spray(leaves, rng, end - Vector3.up * .82f, .81f, C(0x81a629), 13, .43f);
            }
            var wood = trunk.Draw(paint, parent, "Chestnut", paint.solid);
            var crown = leaves.Draw(paint, parent, blossom ? "Coral blossoms" : "Leaf canopy", paint.foliage);
            cover.Register(at, radius, wood, crown);
        }

        static void Clump(Batch b, Scatter rng, Vector3 center, float size, Color color, bool blossom)
        {
            var axis = new Vector3(1, .715f, .96f) * size;
            b.Puff(center, axis, Tip(color, .46f), 11, 7, .126f, -.12f);
            // Small, overlapping lobes break up the silhouette. The lowest are cooler.
            for (int j = 0; j < 8; j++)
            {
                var dir = rng.Circle(.75f) + Vector3.up * rng.Range(-.44f, .44f);
                float scale = rng.Range(.255f, .53f);
                var pos = center + Vector3.Scale(axis, dir);
                var tint = Dye(color, rng.Range(.86f, 1.11f) + .24f * dir.y);
                b.Puff(pos, axis * scale, Tip(tint, .74f), 7, 4, .123f, -.17f);
                if (j % 2 == 0)
                    Leaves.Spray(b, rng, pos + dir * (scale * size * .63f),
                    size * .266f, tint, 5, .48f);
            }
            for (int i = 0; i < 25; i++)
            {
                float y = rng.Range(-.83f, .94f);
                var dir = rng.Circle(Sqrt(1 - y * y)) + Vector3.up * y;
                var root = center + Vector3.Scale(axis, dir) * .92f;
                var tilt = dir + Vector3.down * .52f;
                var across = Vector3.Cross(dir, Vector3.up).normalized;
                var tint = Color.Lerp(color, blossom ? C(0xffdec8) : C(0xe0ed4f), rng.Range(.04f, .41f));
                Leaves.Blade(b, root, tilt * size * rng.Range(.17f, .32f), across * (size * .086f), tint, size * .052f);
            }
        }
    }
}
