#if UNITY_EDITOR
using Island.Art;
using UnityEngine;
using static UnityEngine.Mathf;

namespace Island.World
{
    // One linear, premultiplied image for all crowns. Three tiles encode leaf luminance
    // and two slopes. The blossom tile has true colour, including the little gold centres.
    public sealed class BranchAtlas
    {
        const int Tile = 512;
        const int Size = Tile * 2;
        readonly Color32[] pixels = new Color32[Size * Size];
        readonly Scatter rng = new Scatter(478);
        int left, bottom;

        public static Texture2D Bake()
        {
            var atlas = new BranchAtlas();
            atlas.Spray(false);
            atlas.left = Tile;
            atlas.Spray(true);
            atlas.bottom = Tile;
            atlas.Palm();
            atlas.left = 0;
            atlas.Blossoms();
            var texture = new Texture2D(Size, Size, TextureFormat.RGBA32, true, true)
            {
                name = "BranchAtlas", wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Trilinear, anisoLevel = 2
            };
            texture.SetPixels32(atlas.pixels);
            texture.Apply(true, false);
            return texture;
        }

        // Draw a curved, tapered leaf, petal or stalk between two points in the tile.
        void Stroke(Vector2 root, Vector2 tip, float width, float value, float curve = 0,
            bool stalk = false, Color pigment = default)
        {
            Vector2 p = root * Tile;
            Vector2 q = tip * Tile;
            float halfWidth = Tile * width;
            float margin = halfWidth * (1 + Abs(curve)) + 1;
            int x0 = Max(2, FloorToInt(Min(p.x, q.x) - margin));
            int x1 = Min(Tile - 2, CeilToInt(Max(p.x, q.x) + margin));
            int y0 = Max(2, FloorToInt(Min(p.y, q.y) - margin));
            int y1 = Min(Tile - 2, CeilToInt(Max(p.y, q.y) + margin));
            Vector2 dir = (q - p).normalized;
            float length = (q - p).magnitude;
            if (length < .01f) return;
            for (int y = y0; y < y1; y++)
                for (int x = x0; x < x1; x++)
                {
                    float dx = x + .5f - p.x, dy = y + .5f - p.y;
                    float t = (dir.x * dx + dir.y * dy) / length;
                    if (t <= 0 || t >= 1) continue;
                    float arch = Sin(PI * t);
                    float v = (dx * dir.y - dy * dir.x) / halfWidth - curve * arch;
                    float edge = stalk ? 1 - t * .56f : Pow(arch, .68f) * (1.16f - .35f * t);
                    if (Abs(v) > edge) continue;
                    float fold = v / edge;
                    float vein = Max(0, 1 - Abs(v) * 19) * (1 - t);
                    float ribs = Pow(Max(0, Cos(55 * t - 8 * Abs(v))), 14) * .069f;
                    float glint = value * (.77f + .24f * t + .13f * fold + .39f * vein + ribs);
                    Color pigmentAtPixel;
                    if (pigment.a > 0)
                        pigmentAtPixel = new Color(pigment.r * glint, pigment.g * glint, pigment.b * glint);
                    else
                    {
                        float nx = .26f * fold + .09f * Sign(v), ny = .31f * (t - .56f);
                        pigmentAtPixel = new Color(glint, .5f + dir.y * nx + dir.x * ny,
                            .5f - dir.x * nx + dir.y * ny);
                    }
                    pixels[(y + bottom) * Size + left + x] = pigmentAtPixel;
                }
        }

        // An asymmetric scaffold keeps the spray readable even when the tip curls over.
        void Spray(bool fine)
        {
            var start = new Vector2(.5f, .02f);
            var end = new Vector2(.53f, .87f);
            Stroke(start, end, .011f, .52f, stalk: true);
            int count = fine ? 6 : 4;
            for (int side = -1; side <= 1; side += 2)
                for (int i = 0; i < count; i++)
                {
                    float t = (float)i / count;
                    var a = Vector2.Lerp(start, end, (.06f + .84f * t) + rng.Range(-.032f, .033f));
                    var b = a + new Vector2(side * (.24f - .13f * t + rng.Range(-.02f, .04f)),
                        rng.Range(.11f, .20f));
                    Stroke(a, b, .006f, .49f, stalk: true);
                    var axis = (b - a).normalized;
                    var across = new Vector2(axis.y, -axis.x);
                    int pairs = fine ? 4 : 2;
                    for (int j = 0; j < pairs; j++)
                        for (int k = -1; k <= 1; k += 2)
                        {
                            var leaf = Vector2.Lerp(a, b, (.22f + j + rng.Roll * .6f) / pairs);
                            float length = rng.Range(.135f, .212f) * (1 - .24f * t);
                            var dir = (rng.Range(.38f, .92f) * axis + k * across + Vector2.up * .19f).normalized;
                            var tip = Inside(leaf + dir * length);
                            Stroke(leaf, tip, length * (fine ? .153f : .284f),
                                rng.Range(.56f, 1.03f), rng.Range(-.52f, .55f));
                        }
                    Stroke(b - axis * .027f, Inside(b + axis * .14f),
                        fine ? .031f : .049f, rng.Range(.79f, 1.04f), -.31f);
                }
            Stroke(end - Vector2.up * .02f, new Vector2(.48f, .979f), .041f, .95f, .4f);
        }

        static Vector2 Inside(Vector2 at) => new Vector2(Clamp(at.x, .055f, .945f), Clamp(at.y, .08f, .957f));

        void Palm()
        {
            Stroke(new Vector2(.5f, .008f), new Vector2(.5f, .976f), .021f, .73f, stalk: true);
            for (int side = -1; side <= 1; side += 2)
                for (int j = 0; j < 31; j++)
                {
                    float t = j / 31f;
                    if (rng.Roll < .048f) continue;
                    float y = .068f + t * .828f + rng.Range(-.009f, .009f);
                    float reach = Pow(Sin((.06f + t * .88f) * PI), .57f) * rng.Range(.354f, .465f);
                    var root = new Vector2(.5f, y);
                    var end = new Vector2(.5f + side * reach, Min(.973f, y + rng.Range(.09f, .19f)));
                    Stroke(root, end, rng.Range(.015f, .032f), rng.Range(.64f, 1), side * 1.76f);
                    if (j % 6 == 0)
                        Stroke(root, end + new Vector2(0, -.043f), .019f, .76f, 1.64f * side);
                }
            Stroke(new Vector2(.5f, .882f), new Vector2(.53f, .982f), .027f, .98f, .06f);
            Stroke(new Vector2(.5f, .89f), new Vector2(.44f, .968f), .022f, .68f, .21f);
            Stroke(new Vector2(.5f, .86f), new Vector2(.615f, .961f), .016f, .71f, 1.25f);
        }

        void Blossoms()
        {
            // Flowers grow in close groups along fine dark stems. The shade on each
            // petal and the off-centre pistils break up the repeated five-point shape.
            var green = new Color(.063f, .21f, .046f);
            var stem = new Color(.22f, .088f, .044f);
            var axis = new Vector2(.5f, .02f);
            var tip = new Vector2(.536f, .88f);
            Stroke(axis, tip, .014f, .8f, stalk: true, pigment: stem);
            for (int j = 0; j < 10; j++)
            {
                int side = (j % 2 == 0 ? 1 : -1);
                float t = j * .089f;
                var a = Vector2.Lerp(axis, tip, t);
                var b = a + new Vector2((.31f - t * .16f) * side, rng.Range(.09f, .17f));
                Stroke(a, b, .007f, .87f, stalk: true, pigment: stem);
                for (int d = -1; d <= 1; d += 2)
                {
                    var from = Vector2.Lerp(a, b, .61f);
                    Stroke(from, Inside(b + new Vector2(.089f * side, .152f * d)),
                        .05f, rng.Range(.74f, 1.09f), d * .3f, pigment: green);
                }
            }
            for (int i = 0; i < 33; i++)
            {
                float angle = i * 2.4f;
                float d = Sqrt(1 - i / 33f);
                float r = rng.Range(.068f, .117f);
                var center = new Vector2(.5f + Cos(angle) * d * .37f, .545f + Sin(angle) * d * .377f);
                var pink = Color.Lerp(new Color(.84f, .068f, .109f), new Color(1, .49f, .35f), rng.Roll);
                float squeeze = rng.Range(.64f, 1);
                for (int j = 0; j < 5; j++)
                {
                    float a = .4f * PI * j + angle;
                    var petal = new Vector2(Cos(a), Sin(a) * squeeze);
                    Stroke(center, center + petal * r, r * .46f, rng.Range(.74f, 1.11f),
                        .39f, pigment: pink);
                }
                Stroke(center - Vector2.up * (.25f * r), center + Vector2.up * (.2f * r),
                    r * .218f, 1, pigment: new Color(.98f, .62f, .087f));
            }
        }
    }
}
#endif
