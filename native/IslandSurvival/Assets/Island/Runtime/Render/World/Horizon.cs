using Island.Art;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.World
{
    public sealed class Horizon
    {
        readonly Transform clouds;
        readonly Transform[] birds = new Transform[14];
        readonly Transform[] wings = new Transform[28];
        readonly Vector3[] centers = new Vector3[14];

        public Horizon(Transform parent, Paint paint)
        {
            var rng = new Scatter(708);
            var land = new Batch();
            var green = new Batch();
            var falls = new Batch();
            var white = new Batch();
            var sky = new Batch();

            // A ring of distant islets preserves a readable horizon from any point on the shore.
            for (int i = 0; i < 14; i++)
            {
                float angle = i * 360f / 14;
                var rotate = Quaternion.Euler(0, angle, 0);
                var forward = rotate * Vector3.forward;
                var right = rotate * Vector3.right;
                Vector3 at = forward * (i == 0 ? 48 : rng.Range(48, 71));
                float width = i == 0 ? 9.6f : rng.Range(4.8f, 11.3f);
                float peak = i == 0 ? 8.37f : rng.Range(2.6f, 12.4f);
                Color baseTint = Color.Lerp(C(0x756486), C(0x63879e), rng.Roll);
                for (int j = -3; j <= 3; j++)
                {
                    float radius = rng.Range(.18f, .39f) * width;
                    float h = (1 - Mathf.Abs(j) * .132f) * peak * rng.Range(.87f, 1.17f);
                    Vector3 foot = at + right * (j * width * .269f) + forward * rng.Range(-.65f, 1.24f);
                    Vector3 top = foot + Vector3.up * h;
                    land.Rod(foot + Vector3.down * 2, top, radius * 1.46f, radius * .85f, Dye(baseTint, .73f),
                        Dye(baseTint, 1.21f), 9, true, .17f);
                    green.Puff(top, new Vector3(radius * 1.02f, radius * .41f, radius),
                        Color.Lerp(C(0x188466), C(0x88bc4c), rng.Roll), 10, 4, .12f);
                    if (j % 2 == 0)
                    {
                        land.Rod(top, top + Vector3.up * 2.3f, .33f, .19f, C(0x834431), C(0x715138));
                        green.Puff(top + Vector3.up * 2.41f, new Vector3(2.25f, 1.37f, 2.11f),
                            C(i % 3 == 0 ? 0xff9877 : 0x58a559), 11, 6, .16f);
                    }
                }

                if (i % 3 == 0)
                {
                    var lip = at - forward * (width * .446f) + Vector3.up * peak * .9f;
                    land.Rod(lip - Vector3.up * (peak + 2) + forward * 1.19f, lip + forward * 1.15f, 2.31f, 1.4f,
                        baseTint, baseTint, 8, true);
                    for (int j = 0; j <= 22; j++)
                    {
                        float t = j / 22f;
                        Vector3 p = lip - forward * (.56f + 2.06f * t) - Vector3.up * (peak * t * t + .38f);
                        float span = width * (.136f + .027f * Mathf.Sin(t * 12.2f));
                        int a = falls.Vertex(p - right * span, -forward, new Color(0, 1 - t, 0));
                        falls.Vertex(p + right * span, -forward, new Color(1, 1 - t, 0));
                        if (j > 0)
                            falls.Quad(a - 2, a - 1, a + 1, a);
                    }
                    for (int j = 0; j < 19; j++)
                    {
                        Vector3 froth = lip - forward * 2.43f + rng.Circle(rng.Range(.14f, 1.43f));
                        froth.y = -.11f;
                        white.Puff(froth, Vector3.one * rng.Range(.37f, .86f), C(0xc6ffff), 8, 5);
                    }
                }

                Vector3 center = 72 * forward + Vector3.up * rng.Range(9, 21);
                for (int j = -5; j <= 5; j++)
                {
                    float n = rng.Range(1.7f, 4.5f) + (5 - Mathf.Abs(j)) * .47f;
                    Vector3 p = center + right * (j * 2.59f) + Vector3.up * (n * .63f);
                    sky.Puff(p, new Vector3(n * 1.32f, n, n), C(0xfffaf8), 11, 7, .055f);
                }
            }
            land.Draw(paint, parent, "Distant cliffs", paint.solid, false);
            green.Draw(paint, parent, "Island groves", paint.foliage, false);
            white.Draw(paint, parent, "Sea spray", paint.cloud, false);
            var cascade = paint.Track(new Material(Resources.Load<Shader>("Shaders/Falls")));
            falls.Draw(paint, parent, "Waterfalls", cascade, false);
            clouds = sky.Draw(paint, parent, "Trade winds", paint.cloud, false);

            var feather = new Batch();
            feather.Puff(Vector3.right * .221f, new Vector3(.248f, .023f, .083f), C(0xffedc7), 7, 3);
            var wing = feather.Bake(paint, "Wing");
            for (int i = 0; i < birds.Length; i++)
            {
                centers[i] = rng.Circle(rng.Range(14, 32)) + Vector3.up * rng.Range(5, 12);
                birds[i] = Group(parent, "Gull");
                for (int j = 0; j < 2; j++)
                    wings[i * 2 + j] = Place(birds[i], "Wing", wing, paint.cloud, false);
            }
        }

        public void Tick(float t)
        {
            clouds.localRotation = Quaternion.Euler(0, .49f * t, 0);
            for (int i = 0; i < birds.Length; i++)
            {
                float a = t * .29f + i * 2.3f;
                birds[i].localPosition = centers[i] + new Vector3(8 * Mathf.Cos(a), Mathf.Sin(2 * a), 8 * Mathf.Sin(a));
                birds[i].localRotation = Quaternion.Euler(0, -Mathf.Rad2Deg * a, 0);
                float beat = 13 + 27 * Mathf.Max(0, Mathf.Cos(a * 3)) * Mathf.Sin(t * 7 + i);
                wings[i * 2].localRotation = Quaternion.Euler(0, 0, beat);
                wings[i * 2 + 1].localRotation = Quaternion.Euler(0, 0, 180 - beat);
            }
        }
    }
}
