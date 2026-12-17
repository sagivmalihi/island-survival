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
        readonly VisualElement finds, ink;
        readonly Stamp player;
        readonly VisualElement[] rivals = new VisualElement[Rules.Rivals];
        // Large map only. Short leaders let a group share a location without
        // obscuring the player arrow, the loot or another rival's number.
        readonly Vector2[] labels = new Vector2[Rules.Rivals];
        readonly Vector2[] loot = new Vector2[Weapons.Count];
        int lootCount;
        readonly VisualElement[] tools = new VisualElement[Weapons.Count - 1];
        readonly Stamp[] symbols = new Stamp[Weapons.Count - 1];
        static readonly int[] Colors = { 0x8144bc, 0xb53d50, 0x2360ad, 0x087446, 0xb35313, 0xa63189 };
        internal static Color RivalColor(int index) => C(Colors[index]);
        readonly bool large;
        GameState current;
        int lastTick = -1;
        public Action<Point> Pick;

        public IslandMap(VisualElement parent, Texture2D chart, float size, bool large, Kit kit = null)
        {
            this.large = large;
            radius = size / 2;
            root = Plate(parent, large ? "Map" : "Minimap", radius, radius, size, size, C(0x39b9d9), radius, 5);
            ink = Box(root, 5, 5, size - 10, size - 10, Color.clear, radius);
            ink.style.backgroundImage = chart;
            ink.style.overflow = Overflow.Hidden;
            finds = Make(root, "Pickups");
            Fill(finds);
            finds.generateVisualContent += Draw;
            if (large)
                for (int i = 0; i < tools.Length; i++)
                {
                    var marker = Box(root, -17, -17, 34, 34, Pearl, 17);
                    Edge(marker, 2.5f, C(0x7b4ab8));
                    symbols[i] = IconAt(marker, Icon.Hammer, 14.5f, 14.5f, 28);
                    tools[i] = marker;
                    Show(marker, false);
                }
            for (int i = 0; i < rivals.Length; i++)
            {
                int r = large ? 14 : 8;
                var marker = Box(root, -r, -r, r * 2, r * 2, RivalColor(i), r);
                Edge(marker, large ? 2 : 1.5f, Cream);
                if (large && kit != null)
                    kit.Text(marker, Hebrew.Number(i + 1), 12, 11.5f, 24, 26, 18, Pearl);
                else IconAt(marker, Icon.Robot, r - 1.5f, r - 1.5f, r * 1.9f);
                marker.name = "Rival pin " + i;
                rivals[i] = marker;
            }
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

        public void SetChart(Texture2D chart)
        {
            current = null;
            lastTick = -1;
            ink.style.backgroundImage = chart;
            finds.MarkDirtyRepaint();
        }

        public Vector2 Pixel(Point p) =>
            new Vector2(radius + p.x * (radius - 5) / Extent, radius - p.z * (radius - 5) / Extent);
        public Point Unproject(Vector2 p) =>
            new Point((p.x - radius) * Extent / (radius - 5), (radius - p.y) * Extent / (radius - 5));

        public void Refresh(GameState state)
        {
            if (large || current != state || lastTick != state.tick / 4)
            {
                lastTick = state.tick / 4;
                current = state;
                if (large)
                {
                    int count = 0;
                    lootCount = 0;
                    foreach (var item in state.pickups)
                    {
                        if (!item.active || item.kind == PickupKind.Coin) continue;
                        var p = Pixel(item.at);
                        if (lootCount < loot.Length) loot[lootCount++] = p;
                        var gear = Weapons.For(item.kind);
                        if (gear == Gear.Sword || count == tools.Length) continue;
                        symbols[count].Change(Stamp.WeaponIcon(gear));
                        tools[count].style.translate = new Translate(p.x, p.y, 0);
                        Show(tools[count++], true);
                    }
                    for (; count < tools.Length; count++) Show(tools[count], false);
                }
                finds.MarkDirtyRepaint();
            }
            var me = state.players[0];
            Vector2 a = Pixel(me.position);
            // Move markers as transforms without laying out the whole map on every tick.
            player.style.translate = new Translate(a.x, a.y, 0);
            Tilt(player, Mathf.Rad2Deg * Mathf.Atan2(me.facing.x, me.facing.z));
            for (int i = 0; i < rivals.Length; i++)
            {
                var other = state.players[i + 1];
                Vector2 b = Pixel(other.position);
                if (large && other.Alive) labels[i] = b = FreeLabel(b, a, i);
                rivals[i].style.translate = new Translate(b.x, b.y, 0);
                Show(rivals[i], other.Alive);
            }
        }

        Vector2 FreeLabel(Vector2 point, Vector2 me, int index)
        {
            var middle = new Vector2(radius, radius);
            float limit = radius - 19;
            // Sample an outward spiral with a hard bound even if every rival
            // occupies the same point at the edge of the map.
            for (int step = 0; step < 320; step++)
            {
                float angle = step * 2.399963f + index;
                var p = point + 5.6f * Mathf.Sqrt(step) * new Vector2(Mathf.Cos(angle), Mathf.Sin(angle));
                if ((p - middle).sqrMagnitude > limit * limit || (p - me).sqrMagnitude < 34 * 34) continue;
                bool fits = true;
                for (int j = 0; fits && j < lootCount; j++)
                    fits = (p - loot[j]).sqrMagnitude >= 32 * 32;
                for (int j = 0; fits && j < index; j++)
                    if (current.players[j + 1].Alive)
                        fits = (p - labels[j]).sqrMagnitude >= 30 * 30;
                if (fits) return p;
            }
            return point;
        }

        void Draw(MeshGenerationContext ctx)
        {
            if (current == null)
                return;
            var pen = ctx.painter2D;
            foreach (var item in current.pickups)
            {
                if (!item.active || (!large && item.kind == PickupKind.Coin) ||
                    (large && Weapons.For(item.kind) != Gear.Sword))
                    continue;
                Vector2 p = Pixel(item.at);
                float r = item.kind == PickupKind.Coin ? 4.2f : large ? 10 : 5.4f;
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
                    PickupKind.Coin => C(0xffc416),
                    _ => C(0x794ad1)
                };
                pen.Fill();
                pen.strokeColor = item.kind == PickupKind.Coin ? C(0xbd6813) : Color.white;
                pen.lineWidth = large ? 2.6f : 1.75f;
                pen.Stroke();
            }
            if (!large) return;
            for (int i = 0; i < labels.Length; i++)
            {
                var rival = current.players[i + 1];
                if (!rival.Alive) continue;
                Vector2 origin = Pixel(rival.position);
                if ((origin - labels[i]).sqrMagnitude < 15 * 15) continue;
                pen.BeginPath();
                pen.MoveTo(origin);
                pen.LineTo(labels[i]);
                pen.strokeColor = Pearl;
                pen.lineWidth = 5;
                pen.Stroke();
                pen.strokeColor = RivalColor(i);
                pen.lineWidth = 2.5f;
                pen.Stroke();
                pen.BeginPath();
                pen.Arc(origin, 4, 0, 360);
                pen.ClosePath();
                pen.fillColor = RivalColor(i);
                pen.Fill();
                pen.strokeColor = Pearl;
                pen.lineWidth = 1.6f;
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
                    float n = Mathf.PerlinNoise(8 + p.x * .24f, 51 + p.z * .24f);
                    if (state.realm != Realm.Forest)
                    {
                        float trail = Worlds.TrailDistance(state.realm, p);
                        bool reef = state.realm == Realm.Reef;
                        Color fill = reef ? Color.Lerp(C(0x0d88ae), C(0x65e8cf), n)
                            : Color.Lerp(C(0x438567), C(0x99b45e), n);
                        if (reef)
                        {
                            float coast = Mathf.SmoothStep(0, 1, Mathf.InverseLerp(3.2f, .8f, trail + .65f * n));
                            fill = Color.Lerp(fill, Color.Lerp(C(0xe7c58c), C(0xfff5ca), n), coast);
                        }
                        else if (trail < 2.46f)
                        {
                            fill = trail > 2 ? C(0xc4aa91) : Color.Lerp(C(0xffe6b5), C(0xe5bc91), n);
                            if (trail < .10f && (x + y) % 13 < 7)
                                fill = Pearl;
                        }
                        if (r > Forest.Radius)
                            fill = Color.Lerp(fill, reef ? C(0x1354a0) : C(0x405663), Mathf.Clamp01(r - Forest.Radius));
                        pixels[y * size + x] = fill;
                        continue;
                    }
                    float shore = Mathf.Min(Forest.Radius - r, Forest.StreamDistance(p) - 2.11f);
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
            // Streets and roofs use the plan's block boundaries, not the
            // overlapping circles that make each building solid in play.
            if (state.realm == Realm.City)
            {
                void RectAt(Point p, float hx, float hz, int color)
                {
                    int cx = (int)(size / 2 + p.x * scale), cy = (int)(size / 2 + p.z * scale);
                    int w = (int)(hx * scale), h = (int)(hz * scale);
                    for (int j = cy - h; j <= cy + h; j++)
                        for (int i = cx - w; i <= cx + w; i++)
                            if (i >= 0 && j >= 0 && i < size && j < size)
                                pixels[i + j * size] = C(color);
                }
                void Roof(Point p, float w, float h, int color)
                {
                    RectAt(p + new Point(.16f, -.29f), w + .12f, h + .16f, 0x424755);
                    RectAt(p, w, h, 0xffdfa3);
                    RectAt(p, w - .21f, h - .21f, color);
                    RectAt(p + new Point(0, h * .58f), w - .23f, h * .17f, 0xf4bb7f);
                }
                int block = 0;
                foreach (var b in City.Blocks)
                    Roof(b.at, b.half, b.half, ++block % 3 == 0 ? 0x847389 : 0x966850);
                Roof(City.Tram, 1, 3.03f, 0xc14336);
                Roof(City.Van, .89f, 2, 0x568698);
                Roof(City.Cab, 1.9f, .84f, 0xce932e);
            }
            foreach (var o in state.obstacles)
            {
                if (o.kind == ObstacleKind.Rail || o.kind == ObstacleKind.Building)
                    continue;
                bool stone = o.kind == ObstacleKind.Stone;
                bool pink = o.kind == ObstacleKind.Blossom;
                int x = (int)(size / 2 + o.at.x * scale);
                int y = (int)(size / 2 + o.at.z * scale);
                if (state.realm == Realm.Reef)
                {
                    bool coral = o.kind == ObstacleKind.Coral;
                    int radius = (int)(scale * o.radius * (stone ? 1.24f : 1.46f));
                    Disc(x + 1, y - 3, radius + 2, C(0x075776));
                    Disc(x, y, radius, C(coral ? 0xb64072 : stone ? 0x446695 : 0x6444ac));
                    for (int k = 0; k < 5; k++)
                    {
                        int dx = (int)(Mathf.Cos(k * 1.26f) * radius * .64f);
                        int dy = (int)(Mathf.Sin(k * 1.26f) * radius * .64f);
                        Disc(x + dx, y + dy, (int)(radius * .45f), C(coral ? 0xf96771 : stone ? 0x749aa1 : 0xa575c5));
                    }
                    Disc(x, y, radius / 2, C(coral ? 0xffde82 : 0xe8bbef));
                    continue;
                }
                if (o.kind == ObstacleKind.Pillar)
                {
                    int radius = Mathf.Max(3, (int)(scale * o.radius));
                    Disc(x, y, radius + 2, C(0x49324c));
                    Disc(x, y, radius, C(radius > 9 ? 0x39c7de : 0x9b665c));
                    continue;
                }
                int r = (int)(scale * o.radius * (stone ? 1.28f : state.realm == Realm.City ? 1.87f : 2.88f));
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
