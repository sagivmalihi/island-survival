using System;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;
using Labyrinth = Island.Simulation.Maze;

namespace Island.UI
{
    // The play screen of the maze: the push button with its meter, the board and the scores.
    public sealed partial class Hud
    {
        const int Hunters = Labyrinth.Hunters;
        // The map, the push button, the score card with one row per hunter, and the name tags.
        const float GridSize = 190, Lift = 150, Card = 262, Row = 38, CardHeight = 8 + Hunters * Row + 40;
        const float TagWidth = 150, TagHeight = 34;
        // Seconds of play at the start of a round that show how to play.
        const float Teach = 8;
        static readonly Color Slate = C(0x5d7480), Panel = new Color(.043f, .139f, .193f, .82f);

        // The push button was tapped with a full meter.
        public Action Push;
        MazeChart grid;
        VisualElement gridPlate, glow, push, pushFace, pushBase, meterRing, card, mine;
        readonly VisualElement[] cardDots = new VisualElement[Hunters];
        int seat;
        Texture2D selfie;
        Stamp pushIcon;
        Action releasePush;
        readonly Label[] cardNames = new Label[Hunters], cardCounts = new Label[Hunters];
        readonly Stamp[] cardFaces = new Stamp[Hunters];
        readonly int[] cardScores = new int[Hunters];
        Label treasuresLeft;
        readonly Tag[] tags = new Tag[Hunters];
        readonly Vector2[] tagSpots = new Vector2[Hunters];
        // The map, the scores with pause, the pad, and the push and jump buttons. Tags stay off them.
        readonly Rect[] keepOut = new Rect[4];
        GameState hunted;
        bool mazing, ready, wasFull;
        int meterShown = -1, leftShown = -1;
        float pulse, helpClock;

        // Built with the island controls and hidden until a maze round.
        void MazeParts()
        {
            // Tags sit just above the orbit drag, under every control, with the person's on top.
            var under = hitArea;
            for (int i = Hunters - 1; i >= 0; i--)
            {
                tags[i] = new Tag(kit, root, i);
                tags[i].root.PlaceInFront(under);
                under = tags[i].root;
            }

            gridPlate = Plate(root, "Maze map", 0, 0, GridSize + 12, GridSize + 12, Deep, 18, 4);
            grid = new MazeChart(gridPlate, GridSize, false);
            Pos(grid.root, 6, 6, GridSize, GridSize);

            glow = Box(root, 0, 0, Lift, Lift, C(0xffd34d), Lift / 2, "Push glow");
            push = Plate(root, "Push", 0, 0, Lift, Lift, Slate, Lift / 2, 6);
            pushBase = push[1];
            pushFace = push.Q("Face");
            meterRing = Make(push, "Meter");
            Pos(meterRing, 0, 0, Lift, Lift);
            meterRing.generateVisualContent += DrawMeter;
            pushIcon = IconAt(push, Icon.Push, Lift / 2, Lift / 2, 80, Pearl);
            pushIcon.style.opacity = .62f;
            releasePush = Hit(push, () =>
            {
                if (!ready)
                    return;
                kit.Feedback?.Invoke();
                Push?.Invoke();
            });
            push.pickingMode = PickingMode.Ignore;

            card = Box(root, 0, 0, Card, CardHeight, Panel, 22, "Scores");
            // The person's own row is tinted so it is easy to find.
            mine = Box(card, 5, 9, Card - 10, Row - 2, new Color(0, .54f, .57f, .55f), (Row - 2) / 2, "Mine");
            for (int i = 0; i < Hunters; i++)
            {
                float y = 8 + Row * (i + .5f);
                var dot = cardDots[i] = Box(card, Card - 44, y - 15, 30, 30, Tone(i, 0), 15);
                Edge(dot, 2.5f, Cream);
                cardFaces[i] = IconAt(dot, i == 0 ? Icon.Person : Icon.Robot, 12.5f, 12.5f, 22, Cream);
                var name = kit.Text(card, "", 147, y, 126, 34, 22, Pearl);
                name.style.unityTextAlign = TextAnchor.MiddleRight;
                name.style.overflow = Overflow.Hidden;
                name.style.textOverflow = TextOverflow.Ellipsis;
                cardNames[i] = name;
                cardCounts[i] = kit.Text(card, "", 58, y, 44, 34, 26, Pearl, true, false);
                IconAt(card, Icon.Gem, 24, y, 24);
            }
            Box(card, 16, 8 + Hunters * Row + 1, Card - 32, 2, new Color(1, .96f, .85f, .25f), 1);
            treasuresLeft = kit.Text(card, "", Card / 2, 8 + Hunters * Row + 20, Card - 20, 34, 21, Pearl, false);

            foreach (var e in new[] { gridPlate, glow, push, card })
            {
                e.PlaceBehind(toast);
                Show(e, false);
            }
        }

        void MazeLayout(float w, float h)
        {
            Pos(gridPlate, 22, 20, GridSize + 12, GridSize + 12);
            Center(glow, w - 122, h - 126, Lift, Lift);
            Center(push, w - 122, h - 126, Lift, Lift);
            Pos(card, w - 100 - Card, 20, Card, CardHeight);
            keepOut[0] = new Rect(14, 12, GridSize + 28, GridSize + 32);
            keepOut[1] = new Rect(w - 108 - Card, 10, Card + 100, CardHeight + 22);
            keepOut[2] = new Rect(36, h - 256, 222, 222);
            keepOut[3] = new Rect(w - 204, h - 340, 164, 302);
            if (!mazing)
                return;
            // The toast sits between the map and the scores, smaller where that gap is narrow.
            float from = 22 + GridSize + 24, to = w - 112 - Card;
            Center(toast, (from + to) * .5f, 69, 500, 62);
            Scale(toast, Mathf.Clamp((to - from) / 500, .6f, 1));
        }

        // The slot this device plays: its row, its colour and its meter. One person plays today,
        // in slot 0.
        public int Seat
        {
            get => seat;
            set
            {
                seat = Mathf.Clamp(value, 0, Hunters - 1);
                grid.Seat = seat;
                mine.style.top = 9 + Row * seat;
                for (int i = 0; i < Hunters; i++)
                {
                    cardDots[i].style.backgroundColor = Tone(i, seat);
                    tags[i].Tone(Tone(i, seat));
                    tags[i].SetPhoto(i == seat ? selfie : null);
                }
            }
        }

        // Mine is teal. The others keep the colours of their slot order.
        internal static Color Tone(int slot, int seat) =>
            slot == seat ? Teal : IslandMap.RivalColor(slot < seat ? slot : slot - 1);

        // Switch the play screen between an island and a maze.
        public void Maze(bool on)
        {
            mazing = on;
            foreach (var e in new[] { attack, wardrobe, shop, status, mini.root })
                Show(e, !on);
            foreach (var e in new[] { gridPlate, push, card })
                Show(e, on);
            Show(glow, on && ready);
            // The island's Refresh brings these back frame by frame.
            Show(gear, false);
            foreach (var tile in slots)
                Show(tile, false);
            foreach (var e in new[] { respawning, behind, bearing, help, impact })
                Show(e, false);
            player.Hide();
            foreach (var rival in rivals)
                rival.Hide();
            foreach (var tag in tags)
                tag.Hide();
            lastInventory = -1;
            Scale(toast, 1);
            if (width > 0)
                Layout(width, height);
        }

        // The maze's own refresh, in place of Refresh.
        public void Hunt(GameState state, Vector3[] anchors, float dt)
        {
            var b = state?.maze;
            if (b?.tiles == null || b.meter == null || b.score == null || state.players == null)
                return;
            int count = Mathf.Min(Hunters, Mathf.Min(state.players.Length, b.score.Length));
            if (count == 0 || b.meter.Length == 0)
                return;
            grid.Refresh(state);
            // The last treasure ends the pushing too.
            bool full = b.meter[seat] >= Labyrinth.MeterFull && b.phase != Phase.Over;
            if (state != hunted)
            {
                // A round starts with a full meter. The glowing button says so without a toast.
                hunted = state;
                wasFull = full;
                helpClock = 0;
                leftShown = -1;
                for (int i = 0; i < Hunters; i++)
                    cardScores[i] = -1;
            }
            else if (full && !wasFull)
                Notify(Hebrew.MeterReady);
            wasFull = full;
            Meter(b.phase == Phase.Over ? 0 : b.meter[seat], dt);
            Scores(state, b, count);
            Tags(state, b, anchors, count);

            helpClock += dt;
            // A treasure that fell off with its tile has no beam and no place on the map.
            bool fallen = b.spare.loot != Loot.None && b.phase == Phase.Running;
            Show(help, helpClock < Teach || fallen);
            if (helpClock < Teach)
                Set(helpText, kit.TouchUsed ? Hebrew.MazeHelp : Hebrew.MazeKeys);
            else if (fallen)
                Set(helpText, Hebrew.SpareHolds);
            Show(toast, toastClock > 0);
            if (toastClock > 0)
            {
                toastClock -= dt;
                toast.style.opacity = Mathf.Clamp01(toastClock * 5);
            }
        }

        void Meter(int meter, float dt)
        {
            if (meter != meterShown)
            {
                meterShown = meter;
                meterRing.MarkDirtyRepaint();
            }
            bool full = meter >= Labyrinth.MeterFull;
            if (full != ready)
            {
                ready = full;
                if (!ready)
                    releasePush();
                push.pickingMode = ready ? PickingMode.Position : PickingMode.Ignore;
                pushFace.style.backgroundColor = ready ? Sun : Slate;
                pushBase.style.backgroundColor = Dye(ready ? Sun : Slate, .67f);
                pushIcon.style.opacity = ready ? 1 : .62f;
                Scale(pushIcon, 1);
            }
            Show(glow, ready);
            if (!ready)
                return;
            // A soft ring keeps leaving the button while a push is waiting.
            pulse = (pulse + dt * .8f) % 1;
            glow.style.opacity = .6f * (1 - pulse);
            Scale(glow, 1 + .3f * pulse);
            Scale(pushIcon, 1 + .05f * Mathf.Sin(pulse * Mathf.PI * 2));
        }

        void DrawMeter(MeshGenerationContext context)
        {
            var pen = context.painter2D;
            var middle = new Vector2(Lift / 2, Lift / 2);
            float radius = Lift / 2 - 16, share = Mathf.Clamp01(meterShown / (float)Labyrinth.MeterFull);
            pen.lineWidth = 10;
            pen.lineCap = LineCap.Round;
            pen.BeginPath();
            pen.Arc(middle, radius, 0, 360);
            pen.strokeColor = new Color(.04f, .12f, .17f, .5f);
            pen.Stroke();
            if (share <= 0)
                return;
            // The meter fills clockwise from the top.
            pen.BeginPath();
            pen.Arc(middle, radius, -90, -90 + 360 * share);
            pen.strokeColor = share >= 1 ? C(0xfff2a8) : C(0xffc93c);
            pen.Stroke();
        }

        void Scores(GameState state, MazeBoard b, int count)
        {
            for (int i = 0; i < count; i++)
            {
                var c = state.players[i];
                string title = c.name ?? "";
                cardFaces[i].Change(c.npc ? Icon.Robot : Icon.Person);
                if (cardNames[i].text != title)
                {
                    Set(cardNames[i], title);
                    cardNames[i].style.fontSize = title.Length > 9 ? 17 : title.Length > 7 ? 19 : 22;
                }
                if (b.score[i] == cardScores[i])
                    continue;
                cardScores[i] = b.score[i];
                Set(cardCounts[i], Hebrew.Number(b.score[i]));
            }
            if (b.left == leftShown)
                return;
            leftShown = b.left;
            Set(treasuresLeft, Hebrew.Left(b.left));
        }

        void Tags(GameState state, MazeBoard b, Vector3[] anchors, int count)
        {
            var me = state.players[seat];
            int shown = 0;
            for (int i = 0; i < Hunters; i++)
            {
                if (i >= count || anchors == null || i >= anchors.Length || width <= 0 || height <= 0)
                {
                    tags[i].Hide();
                    continue;
                }
                var c = state.players[i];
                var a = anchors[i];
                bool on = a.z > 0 && a.x > 0 && a.x < 1 && a.y > 0 && a.y < 1;
                // Farther hunters get smaller tags, so the near ones stay readable.
                float size = i == seat ? 1 : Mathf.Lerp(1, .72f, Mathf.InverseLerp(6, 30, (c.position - me.position).Length));
                var spot = new Vector2(Mathf.Clamp(a.x * width, TagWidth / 2 + 6, width - TagWidth / 2 - 6),
                    (1 - a.y) * height - TagHeight / 2 - 8);
                if (on)
                {
                    // In a crowd, lift the next tag above its neighbour.
                    for (int pass = 0; pass < shown; pass++)
                    {
                        float next = spot.y;
                        for (int j = 0; j < shown; j++)
                            if (Mathf.Abs(tagSpots[j].x - spot.x) < TagWidth && Mathf.Abs(tagSpots[j].y - spot.y) < TagHeight + 4)
                                next = Mathf.Min(next, tagSpots[j].y - TagHeight - 6);
                        if (next >= spot.y)
                            break;
                        spot.y = next;
                    }
                    on = spot.y > TagHeight && !Covers(spot, size);
                }
                if (on)
                    tagSpots[shown++] = spot;
                tags[i].Place(c, b.score[i], spot, size, on);
            }
        }

        bool Covers(Vector2 spot, float size)
        {
            var area = new Rect(spot.x - TagWidth * size / 2, spot.y - TagHeight * size / 2, TagWidth * size, TagHeight * size);
            foreach (var r in keepOut)
                if (r.Overlaps(area))
                    return true;
            return false;
        }

        // A small name tag over a hunter in the world: the colour, the name and the treasures.
        sealed class Tag
        {
            public readonly VisualElement root;
            readonly VisualElement portrait, dot;
            readonly Stamp face;
            readonly Label name, count;
            string title;
            int score = -1;

            public Tag(Kit kit, VisualElement parent, int slot)
            {
                root = Box(parent, 0, 0, TagWidth, TagHeight, new Color(.043f, .139f, .193f, .86f), TagHeight / 2,
                    "Hunter tag " + slot);
                dot = Box(root, TagWidth - 32, 3, 28, 28, Hud.Tone(slot, 0), 14);
                Edge(dot, 2.5f, Cream);
                face = IconAt(dot, slot == 0 ? Icon.Person : Icon.Robot, 11.5f, 11.5f, 19, Cream);
                portrait = Box(dot, 0, 0, 23, 23, Color.clear, 11.5f);
                Show(portrait, false);
                name = kit.Text(root, "", TagWidth / 2 - 1, TagHeight / 2, TagWidth - 74, TagHeight, 18, Pearl);
                name.style.overflow = Overflow.Hidden;
                name.style.textOverflow = TextOverflow.Ellipsis;
                var bubble = Box(root, 4, 4, 26, 26, C(0xffc21a), 13);
                count = kit.Text(bubble, "", 13, 13, 30, 26, 17, Deep, true, false);
                Show(root, false);
            }

            public void Tone(Color tone) => dot.style.backgroundColor = tone;

            public void SetPhoto(Texture2D photo)
            {
                if (photo)
                    portrait.style.backgroundImage = photo;
                Show(portrait, photo != null);
            }

            public void Hide() => Show(root, false);

            public void Place(Character c, int points, Vector2 spot, float size, bool on)
            {
                Show(root, on);
                if (!on)
                    return;
                face.Change(c.npc ? Icon.Robot : Icon.Person);
                if (title != c.name)
                {
                    title = c.name;
                    Set(name, title ?? "");
                    name.style.fontSize = title == null || title.Length <= 6 ? 18 : title.Length <= 9 ? 16 : 14;
                }
                if (points != score)
                {
                    score = points;
                    Set(count, Hebrew.Number(points));
                }
                Scale(root, size);
                root.style.translate = new Translate(spot.x - TagWidth / 2, spot.y - TagHeight / 2, 0);
            }
        }
    }
}
