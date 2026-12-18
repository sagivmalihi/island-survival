using System.Collections.Generic;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using static UnityEngine.Vector3;

namespace Island.World
{
    public sealed partial class CityView
    {
        readonly Paint paint;
        readonly Transform root;
        readonly Material architecture, canopy, understory;
        readonly List<Occluder> occluders = new List<Occluder>();
        readonly MaterialPropertyBlock opacity = new MaterialPropertyBlock();
        Transform clock, orrery;

        // Alpha selects the surface in CityFacade. Opaque stone, glass, gilt
        // details and lamps can consequently share a draw for the whole building.
        const float Plaster = .89f, Metal = .75f, Glass = .61f, Lamp = .44f, Timber = .29f, Cloth = .15f;
        static readonly Color Limestone = C(0xe0cca2), Chalk = C(0xf9dfb4), Slate = C(0x625e56);
        static readonly Color Iron = C(0x344346, Metal), Brass = C(0xd39744, Metal), Gold = C(0xf1bf5c, Metal);
        static readonly Color Copper = C(0x438780, Metal), Teal = C(0x236162, Metal), Coal = C(0x222930, Metal);
        static readonly Color Oak = C(0x775037, Timber), Honey = C(0xffce70, Lamp), DarkGlass = C(0x244450, Glass);
        static readonly Color Rust = C(0x93452c, Metal), Cavity = C(0x211f26, .54f);

        public CityView(Transform parent, Paint paint, GameState state)
        {
            this.paint = paint;
            root = Group(parent, "The old tramway");
            architecture = paint.Material("CityFacade");
            canopy = paint.Material("Canopy");
            canopy.SetTexture("_Branches", Paint.Load<Texture2D>("BranchAtlas"));
            understory = paint.Material("Understory");
            Roads(state);
            Buildings();
            Station();
            Transit();
            Garden(state);
            Skyline();
        }

        static Vector3 At(Point p, float y = 0) => new Vector3(p.x, Ground(p) + y, p.z);
        static Vector3 Flat(Point p) => new Vector3(p.x, 0, p.z);
        static Vector3 Radial(float a) => new Vector3(Cos(a), 0, Sin(a));
        static Quaternion Turn(Vector3 axis, float degrees)
        {
            float a = Deg2Rad * .5f * degrees;
            var v = axis * Sin(a);
            return new Quaternion(v.x, v.y, v.z, Cos(a));
        }

        void Draw(Batch b, string name, TreeMesh growth = null, bool cast = true)
        {
            b.Draw(paint, root, name, architecture, cast);
            growth?.Draw(root, paint, "Climbing garden", canopy);
        }

        // When the camera backs into a building, its facade and its ivy recede
        // together. Shadows stay in place. The open station vault stays visible.
        sealed class Occluder
        {
            public Point at, extent;
            public Renderer wall, ivy;
            public float visible = 1;
        }

        void Building(Batch b, TreeMesh foliage, string name, Point center, float x, float z)
        {
            occluders.Add(new Occluder
            {
                at = center,
                extent = new Point(x, z),
                wall = b.Draw(paint, root, name, architecture).GetComponent<Renderer>(),
                ivy = foliage.Draw(root, paint, "Climbing garden", canopy).GetComponent<Renderer>()
            });
        }

        public void Tick(float time, Vector3 eye, Vector3 target)
        {
            var a = new Point(eye.x, eye.z);
            var v = new Point(target.x, target.z) - a;
            // A wall beyond the player's shoulder is a backdrop, not a blocker.
            v -= v.Unit * Min(.47f, v.Length * .14f);
            var n = v.Right.Unit;
            var middle = a + v * .5f;
            foreach (var o in occluders)
            {
                // Signed separating distances of the segment and the footprint.
                var d = o.at - middle;
                float lateral = Abs(n.Dot(d)) - Abs(n.x) * o.extent.x - Abs(n.z) * o.extent.z;
                float dx = Abs(d.x) - Abs(v.x) * .5f - o.extent.x;
                float dz = Abs(d.z) - Abs(v.z) * .5f - o.extent.z;
                float f = SmoothStep(0, 1, InverseLerp(.02f, .57f, Max(lateral, Max(dx, dz))));
                if (o.visible == f) continue;
                o.visible = f;
                opacity.SetColor("_Tint", new Color(1, 1, 1, f));
                o.wall.SetPropertyBlock(f == 1 ? null : opacity);
                o.ivy.SetPropertyBlock(f == 1 ? null : opacity);
            }
            if (clock) clock.localRotation = Turn(forward, time * -6);
            if (orrery) orrery.localRotation = Turn(up, time * 9);
            Fly(time);
        }

        // Local coordinates for a wall. Positive depth always projects out
        // toward the street, including on the back and sides of a block.
        readonly struct Front
        {
            public readonly Batch b;
            public readonly Vector3 origin, n, x;
            readonly Quaternion yaw;

            public Front(Batch mesh, Vector3 origin, Vector3 outward)
            {
                b = mesh;
                this.origin = origin;
                n = outward;
                x = Cross(up, n);
                yaw = Turn(up, Atan2(n.x, n.z) * Rad2Deg);
            }

            public Vector3 P(float u, float y, float depth = 0) => origin + x * u + up * y + n * depth;

            public void Box(float u, float y, float depth, float width, float height, float thick, Color color,
                float tilt = 0)
            {
                var rotation = tilt == 0 ? yaw : yaw * Turn(forward, tilt);
                b.Box(P(u, y, depth), new Vector3(width, height, thick), color, rotation);
            }

            public void Pane(float u, float y, float depth, float width, float height, Color color)
            {
                var p = P(u, y, depth);
                var a = x * (width * .5f);
                var h = up * (height * .5f);
                b.Face(p - a - h, p + a - h, p + a + h, p - a + h, color);
            }

            public void Disk(float u, float y, float z, float radius, Color color, int sides = 20)
            {
                var p = P(u, y, z);
                b.Rod(p - n * .06f, p, radius, radius, color, color, sides, true);
            }

            public void Triangle(Vector3 a, Vector3 d, Vector3 e, Color color)
            {
                b.Tri(b.Vertex(a, n, color), b.Vertex(d, n, color), b.Vertex(e, n, color));
            }
        }

        static void Bar(Batch b, Vector3 a, Vector3 d, float r, Color color, int sides = 6)
            => b.Rod(a, d, r, r, color, color, sides);

        static void Cable(Batch b, Vector3 a, Vector3 d, float slack, float thickness, Color color)
        {
            var last = a;
            for (int i = 1; i <= 10; i++)
            {
                float t = i * .1f;
                var next = a + (d - a) * t - up * (4 * slack * t * (1 - t));
                Bar(b, last, next, thickness, color, 4);
                last = next;
            }
        }
    }
}
