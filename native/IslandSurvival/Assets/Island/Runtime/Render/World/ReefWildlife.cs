using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;

namespace Island.World
{
    sealed partial class ReefWildlife
    {
        readonly struct Circuit
        {
            public readonly Transform body;
            public readonly Vector3 center;
            public readonly float span, depth, speed, phase;
            public readonly bool school;

            public Circuit(Transform body, Vector3 center, float span, float depth, float speed, float phase, bool school)
            {
                this.body = body;
                this.center = center;
                this.span = span;
                this.depth = depth;
                this.speed = speed;
                this.phase = phase;
                this.school = school;
            }
        }

        readonly List<Circuit> circuits = new List<Circuit>();
        static readonly Vector3 Up = Vector3.up;
        static readonly Vector3 Across = Vector3.right;
        static readonly Vector3 Forward = Vector3.forward;
        static readonly Quaternion FishHeading = Quaternion.Euler(0, -90, 0);

        public ReefWildlife(Transform root, Paint paint)
        {
            var rng = new Scatter(5082);
            Material Skin(int motion)
            {
                var skin = paint.Material("ReefLife");
                skin.SetFloat("_Motion", motion);
                return skin;
            }

            var ray = Ray().Bake(paint, "Blue-spotted ray");
            var turtle = Turtle().Bake(paint, "Hawksbill");
            var glider = Skin(3);
            var swimmer = Skin(4);
            var shoal = Skin(2);
            void Cruising(bool shell, Vector3 center, float width, float depth, float speed, float phase, float scale)
            {
                var body = Place(root, shell ? "Sea turtle" : "Eagle ray", shell ? turtle : ray, shell ? swimmer : glider);
                body.localScale = Vector3.one * scale;
                circuits.Add(new Circuit(body, center, width, depth, speed, phase, false));
            }
            Cruising(true, new Vector3(.94f, 2.74f, -17.94f), 1.35f, 1.28f, .374f, .21f, .75f);
            Cruising(true, new Vector3(-9.5f, 2.53f, 5.93f), 2.8f, 1.59f, -.312f, 2, .93f);
            Cruising(true, new Vector3(10.9f, 2.7f, 15.6f), 3.75f, 2.58f, .246f, 1.18f, .85f);
            Cruising(false, new Vector3(-2.17f, 3.42f, -4.69f), 3.89f, 2.41f, -.33f, .64f, .87f);
            Cruising(false, new Vector3(-16.5f, 4.24f, -11), 6.14f, 4.77f, .218f, 1.14f, 1.15f);
            Cruising(false, new Vector3(17.7f, 4.11f, -5.6f), 5.68f, 3.32f, -.253f, 4.18f, 1.12f);
            Cruising(false, new Vector3(1, 4.47f, 20.4f), 5.35f, 3.27f, -.19f, .12f, 1.04f);

            // The whole school moves as one mesh. Each fish has its own
            // swimming phase and a flexible tail in the current shader.
            void School(float x, float y, float z, float radius, float scale, int type, int count, float phase)
            {
                var fish = new Batch();
                for (int i = 0; i < count; i++)
                {
                    float dx = (i % 3 - 1) * 1.3f + rng.Range(-.26f, .26f);
                    float dy = (i / 3 - .47f) * .92f + rng.Range(-.32f, .32f);
                    float dz = (i % 2 == 0 ? -1 : 1) * rng.Range(.38f, 1.13f);
                    Fish(fish, new Vector3(dx, dy, dz) * scale, scale * rng.Range(.72f, 1.18f), type);
                }
                var body = fish.Draw(paint, root, "Reef fish", shoal, false);
                float sign = type % 2 == 0 ? 1 : -1;
                circuits.Add(new Circuit(body, new Vector3(x, y, z), radius, radius * .71f,
                    sign * rng.Range(.63f, .96f) / radius, phase, true));
            }
            School(-1.78f, 1.74f, -19.51f, .93f, .535f, 0, 5, .09f);
            School(1.54f, 1.55f, -14.23f, 1.04f, .54f, 3, 6, 2.61f);
            School(-.94f, 2.7f, -8.8f, 2.17f, .42f, 2, 9, -.42f);
            School(2.34f, 1.88f, .64f, 1.79f, .64f, 1, 5, 1.14f);
            School(-6.4f, 2.25f, 5.83f, 1.56f, .46f, 3, 7, .25f);
            School(-12.3f, 1.94f, 14, 1.91f, .64f, 0, 5, 2.2f);
            School(-20.76f, 2.36f, 9.93f, 2.05f, .64f, 1, 7, -.38f);
            School(-20.8f, 2.04f, -3.1f, 2.3f, .59f, 2, 9, .48f);
            School(-11.4f, 2.14f, -16.8f, 3.2f, .74f, 3, 7, 1.15f);
            School(-.94f, 1.83f, 20.7f, 2.04f, .54f, 1, 8, .61f);
            School(9.6f, 2.07f, 9.8f, 2.32f, .57f, 2, 8, 1.1f);
            School(18, 2.49f, 10.9f, 2.21f, .48f, 0, 8, .47f);
            School(22, 1.87f, 1.2f, 1.26f, .61f, 3, 5, 1.38f);
            School(16.7f, 2.01f, -12.4f, 2.46f, .54f, 2, 9, 2.6f);
            School(8.82f, 1.66f, -20.4f, 2.66f, .65f, 1, 7, .61f);
            School(1.63f, 1.94f, -27.9f, 3.14f, .44f, 3, 7, .34f);
            for (int i = 0; i < 38; i++)
            {
                float angle = i * Batch.Tau / 38;
                float radius = (i % 2 == 0 ? 39 : 56) + 1.8f * Sin(i);
                var center = new Vector3(Cos(angle), 0, Sin(angle)) * radius;
                School(center.x, rng.Range(1.76f, 2.89f), center.z, rng.Range(1.58f, 3.29f),
                    rng.Range(.44f, .72f), i % 4, 6 + i % 4, angle);
                if (i % 3 == 0)
                    Cruising(i % 2 == 0, center + Up * (i % 2 == 0 ? 2.93f : 4.34f),
                        3.14f, 2.73f, .269f, angle, rng.Range(.91f, 1.14f));
            }
        }

        public void Swim(float time, Vector3 eye, Vector3 target)
        {
            var ray = target - eye;
            float level = ReefView.Ground(new Point(target.x, target.z));
            float avoid = Clamp01(2.05f - (target.y - level));
            foreach (var c in circuits)
            {
                bool near = (eye - c.center).sqrMagnitude < 59 * 59;
                if (c.body.gameObject.activeSelf != near) c.body.gameObject.SetActive(near);
                if (!near) continue;
                float t = time * c.speed + c.phase;
                float x = Sin(t), z = Cos(t);
                var at = c.center + new Vector3(c.span * x, .22f * Sin(t * 2), c.depth * z);
                var velocity = new Vector3(c.span * z, .44f * Cos(t * 2), -c.depth * x) * c.speed;
                // Drift over the player when a circuit meets their path.
                var nearest = eye + ray * Clamp01(Vector3.Dot(ray, at - eye) / Max(.01f, ray.sqrMagnitude));
                float turn = SmoothStep(1, 0, InverseLerp(.36f, 2.26f, (at - nearest).magnitude));
                float nearEye = SmoothStep(1, 0, InverseLerp(.94f, 2.38f, (at - eye).magnitude));
                at.y += Max(turn * avoid * 1.52f, nearEye * 1.96f);
                var heading = Quaternion.LookRotation(velocity, Up);
                if (c.school)
                    heading *= FishHeading;
                else
                    heading *= Quaternion.AngleAxis(-9 * Sin(2 * t), Forward);
                c.body.SetPositionAndRotation(at, heading);
            }
        }

        // The iris and pupil are a single domed surface. Bury the whole
        // outside ring into the cheek to avoid a seam during the tail beat.
        static void Eye(Batch b, Vector3 eye, float size, int side, Color ink)
        {
            const int sides = 9;
            var n = Forward * side;
            int start = b.Count;
            for (int ring = 0; ring < 3; ring++)
            {
                float width = ring == 0 ? .068f : ring == 1 ? .055f : .044f;
                float depth = ring == 0 ? -.037f : ring == 1 ? .027f : .031f;
                var color = ring == 2 ? ink : C(0xffefb6);
                for (int i = 0; i < sides; i++)
                {
                    float a = Batch.Tau * i / sides;
                    var radial = Cos(a) * Across + Sin(a) * side * Up;
                    var p = eye + size * (width * radial + depth * n);
                    b.Vertex(p, (radial + n * (.138f + ring * .72f)).normalized, Tip(color, 0));
                    if (ring == 0)
                        continue;
                    int first = start + (ring - 1) * sides;
                    int left = first + i, right = first + (i + 1) % sides;
                    b.Quad(left, right, right + sides, left + sides);
                }
            }
            int peak = b.Vertex(eye + n * (.048f * size), n, Tip(ink, 0));
            for (int i = 0; i < sides; i++)
                b.Tri(peak, peak - sides + i, peak - sides + (i + 1) % sides);
            b.Puff(eye + size * (n * .041f + Up * .016f + Across * .009f),
                Vector3.one * (.012f * size), Tip(Color.white, 0), 5, 2);
        }

        static void Fish(Batch b, Vector3 center, float size, int type)
        {
            var main = type == 0 ? C(0xff711a) : type == 1 ? C(0x23c9c9) : type == 2 ? C(0xffce1e) : C(0x295cf4);
            var fins = type == 0 ? C(0xf1401a) : type == 1 ? C(0xff8c37) : C(0xffda39);
            var ink = C(0x142445);
            float h = type == 2 ? .285f : type == 1 ? .159f : .216f;
            int root = b.Count;
            const int segments = 12, sides = 10;

            for (int j = 0; j <= segments; j++)
            {
                float t = j / (float)segments;
                float radius = .113f + .89f * Sin(PI * Pow(t, 1.34f));
                float x = -.368f + t * .807f;
                for (int i = 0; i < sides; i++)
                {
                    float a = i * Batch.Tau / sides;
                    float y = Cos(a), z = Sin(a);
                    var v = new Vector3(x, y * radius * h, z * radius * .103f);
                    var n = new Vector3((t - .54f) * 1.46f, y * .68f, z).normalized;
                    var color = Color.Lerp(main, C(0xe8ffdd), .54f * Clamp01(-y));
                    if (type == 0 && (j == 2 || j == 5 || j == 6 || j == 9))
                        color = C(0xfff6dd);
                    if (type == 1 && (i == 2 || i == 8))
                        color = C(0x1875c4);
                    if (type == 2 && (j == 9 || j == 10 || (j == 4 && y > .08f)))
                        color = ink;
                    if (type == 3 && (j == 3 || ((i == 2 || i == 8) && j < 9)))
                        color = C(0x10205e);
                    int k = b.Vertex(center + v * size, n, Tip(color, .38f * size * Clamp01(1 - t * 1.42f)));
                    if (j > 0)
                    {
                        int left = k - sides, right = left - i + (i + 1) % sides;
                        b.Quad(left, right, right + sides, k);
                    }
                }
            }
            for (int i = 2; i < sides; i++)
            {
                int front = root + segments * sides;
                b.Tri(root, root + i, root + i - 1);
                b.Tri(front, front + i - 1, front + i);
            }

            for (int side = -1; side <= 1; side += 2)
            {
                var n = Forward * side;
                var eye = center + size * new Vector3(.251f, h * .27f, side * .068f);
                Eye(b, eye, size, side, ink);

                int a = b.Vertex(center + size * new Vector3(.139f, .012f, .103f * side), n, Tip(main, 0));
                b.Vertex(center + size * new Vector3(-.105f, -.086f, .221f * side), n, Tip(fins, .39f * size));
                b.Vertex(center + size * new Vector3(-.028f, -.084f, .08f * side), n, Tip(fins, 0));
                b.Tri(a, side > 0 ? a + 1 : a + 2, side > 0 ? a + 2 : a + 1);

                var lip = Color.Lerp(fins, C(0xffefb9), .54f);
                int tail = b.Vertex(center - .31f * size * Across, Forward, Tip(main, .35f * size));
                b.Vertex(center + size * new Vector3(-.451f, side * .136f, 0), Forward, Tip(fins, .69f * size));
                b.Vertex(center + size * new Vector3(-.578f, side * .19f, 0), Forward, Tip(lip, .92f * size));
                b.Vertex(center + size * new Vector3(-.534f, side * .076f, 0), Forward, Tip(fins, .86f * size));
                b.Vertex(center - .486f * size * Across, Forward, Tip(Dye(fins, .8f), .82f * size));
                int dorsal = b.Vertex(center, Forward, Tip(main, .16f * size));
                b.Vertex(center + size * new Vector3(.209f, side * .69f * h, 0), Forward, Tip(main, 0));
                b.Vertex(center + size * new Vector3(.066f, side * 1.14f * h, 0), Forward, Tip(fins, .12f * size));
                b.Vertex(center + size * new Vector3(-.143f, side * 1.27f * h, 0), Forward, Tip(lip, .24f * size));
                b.Vertex(center + size * new Vector3(-.274f, side * .43f * h, 0), Forward, Tip(fins, .31f * size));
                for (int i = 1; i < 4; i++)
                {
                    int left = side == 1 ? i : i + 1, right = side == 1 ? i + 1 : i;
                    b.Tri(tail, tail + left, tail + right);
                    b.Tri(dorsal, dorsal + left, dorsal + right);
                }
            }
        }
    }
}
