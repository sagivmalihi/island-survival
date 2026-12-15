using System;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    // The same projection draws every marker and decodes map taps. North is positive z.
    public sealed class IslandMap
    {
        const float Extent = Forest.Radius + 3.35f;
        readonly float radius;
        public readonly VisualElement root;
        readonly VisualElement finds;
        readonly Stamp player, rival;
        readonly bool large;
        GameState current;
        int lastTick = -1;
        public Action<Point> Pick;

        public IslandMap(VisualElement parent, Texture2D chart, float size, bool large)
        {
            this.large = large;
            radius = size / 2;
            root = Plate(parent, large ? "Map" : "Minimap", radius, radius, size, size, C(0x39b9d9), radius, 5);
            var ink = Box(root, 5, 5, size - 10, size - 10, Color.clear, radius);
            ink.style.backgroundImage = chart;
            ink.style.overflow = Overflow.Hidden;
            finds = Make(root, "Pickups");
            Fill(finds);
            finds.generateVisualContent += Draw;
            rival = IconAt(root, Icon.Robot, 0, 0, large ? 41 : 24);
            player = IconAt(root, Icon.Target, 0, 0, large ? 43 : 31);
            if (!large)
                return;
            root.pickingMode = PickingMode.Position;
            int finger = -1;
            root.RegisterCallback<PointerDownEvent>(e =>
            {
                if (finger != -1 || e.button != 0)
                    return;
                finger = e.pointerId;
                root.CapturePointer(finger);
                e.StopPropagation();
            });
            void Release(int id)
            {
                if (id != finger || finger < 0)
                    return;
                finger = -1;
                if (root.HasPointerCapture(id))
                    root.ReleasePointer(id);
            }
            root.RegisterCallback<PointerCancelEvent>(e => Release(e.pointerId));
            root.RegisterCallback<PointerCaptureOutEvent>(e => Release(e.pointerId));
            root.RegisterCallback<DetachFromPanelEvent>(_ => Release(finger));
            root.RegisterCallback<PointerUpEvent>(e =>
            {
                if (finger != e.pointerId)
                    return;
                Release(e.pointerId);
                Point where = Unproject(e.localPosition);
                if (where.Length <= Forest.Radius + 1.75f)
                    Pick?.Invoke(where);
                e.StopPropagation();
            });
        }

        public Vector2 Pixel(Point p) =>
            new Vector2(radius + p.x * (radius - 5) / Extent, radius - p.z * (radius - 5) / Extent);
        public Point Unproject(Vector2 p) =>
            new Point((p.x - radius) * Extent / (radius - 5), (radius - p.y) * Extent / (radius - 5));

        public void Refresh(GameState state)
        {
            if (current != state || lastTick != state.tick / 4)
            {
                lastTick = state.tick / 4;
                current = state;
                finds.MarkDirtyRepaint();
            }
            var me = state.players[0];
            var other = state.players[1];
            Vector2 a = Pixel(me.position);
            Vector2 b = Pixel(other.position);
            // Move markers as transforms without laying out the whole map on every tick.
            player.style.translate = new Translate(a.x, a.y, 0);
            Tilt(player, Mathf.Rad2Deg * Mathf.Atan2(me.facing.x, me.facing.z));
            rival.style.translate = new Translate(b.x, b.y, 0);
            Show(rival, other.Alive);
        }

        void Draw(MeshGenerationContext ctx)
        {
            if (current == null)
                return;
            var pen = ctx.painter2D;
            foreach (var item in current.pickups)
            {
                if (!item.active || (!large && item.kind == PickupKind.Coin))
                    continue;
                Vector2 p = Pixel(item.at);
                float r = item.kind == PickupKind.Coin ? 5.8f : large ? 12 : 6.8f;
                pen.BeginPath();
                if (item.kind == PickupKind.Teleport)
                {
                    pen.MoveTo(p + Vector2.up * r * 1.3f);
                    pen.LineTo(p + Vector2.right * r);
                    pen.LineTo(p + Vector2.down * r * 1.3f);
                    pen.LineTo(p + Vector2.left * r);
                }
                else
                    pen.Arc(p, r, 0, 360);
                pen.ClosePath();
                pen.fillColor = item.kind switch
                {
                    PickupKind.Teleport => C(0x02b9ff),
                    PickupKind.Hammer => C(0x794ad1),
                    _ => C(0xffc416)
                };
                pen.Fill();
                pen.strokeColor = item.kind == PickupKind.Coin ? C(0xbd6813) : Color.white;
                pen.lineWidth = large ? 2.6f : 1.75f;
                pen.Stroke();
            }
        }

        // Paint once, reuse in both map sizes. Trees use the actual simulation circles.
        public static Texture2D Chart(GameState state)
        {
            const int size = 448;
            var pixels = new Color32[size * size];
            float scale = size / (Extent * 2);
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                {
                    Point p = new Point((x - size / 2) / scale, (y - size / 2) / scale);
                    float r = p.Length;
                    float stream = Forest.StreamDistance(p);
                    float shore = Mathf.Min(Forest.Radius - r, stream - 2.11f);
                    float n = Mathf.PerlinNoise(8 + p.x * .24f, 51 + p.z * .24f);
                    Color c = Color.Lerp(C(0x449e4d), C(0xbbd246), n);
                    if (Forest.TrailDistance(p) < 1.56f)
                        c = Color.Lerp(C(0xeec576), C(0xffedaf), n);
                    if (shore < .84f)
                        c = C(0xf7d17c);
                    if (shore < 0)
                        c = Color.Lerp(C(0x7dfff4), C(0x1789ce), Mathf.Clamp01(-.31f * shore + .16f * n));
                    if (Mathf.Abs(shore + .19f) < .12f)
                        c = C(0xe2fff5);
                    if (Forest.OnBridge(p))
                        c = Mathf.Abs(p.x) > 1.8f || y % 5 == 0 ? C(0x91472f) : C(0xce8743);
                    pixels[y * size + x] = c;
                }
            void Disc(int cx, int cy, int r, Color color)
            {
                for (int j = -r; j <= r; j++)
                    for (int i = -r; i <= r; i++)
                    {
                        if (i * i + j * j > r * r || cx + i < 0 || cy + j < 0 || cx + i >= size || cy + j >= size)
                            continue;
                        pixels[(cy + j) * size + cx + i] = color;
                    }
            }
            foreach (var o in state.obstacles)
            {
                if (o.kind == ObstacleKind.Rail)
                    continue;
                bool stone = o.kind == ObstacleKind.Stone;
                bool pink = o.kind == ObstacleKind.Blossom;
                int x = (int)(size / 2 + o.at.x * scale);
                int y = (int)(size / 2 + o.at.z * scale);
                int r = (int)(scale * o.radius * (stone ? 1.28f : 2.88f));
                Disc(x - 1, y - 3, r + 1, C(0x29643c));
                Disc(x, y, r, stone ? C(0x716560) : pink ? C(0xcf556e) : C(0x226f3c));
                Disc(x - r / 4, y + r / 7, (int)(r * .74f), stone ? C(0xb3abb3) : pink ? C(0xff8487) : C(0x55a735));
                Disc(x + r / 4, y + r / 3, (int)(r * .56f), stone ? C(0xd8d4d2) : pink ? C(0xffb79a) : C(0x90ca30));
            }
            var texture = new Texture2D(size, size, TextureFormat.RGBA32, true) { name = "Island map", wrapMode = TextureWrapMode.Clamp };
            texture.SetPixels32(pixels);
            texture.Apply(true, true);
            return texture;
        }
    }
}
