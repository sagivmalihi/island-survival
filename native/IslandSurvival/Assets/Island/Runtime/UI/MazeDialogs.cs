using System;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    // The maze screens: the push view and the scores at the end of a round.
    public sealed partial class Dialogs
    {
        // A maze world was picked in the world picker.
        public Action<Realm> Hunt;
        // The person pushed a line: let go of it past half way, or tapped its arrow.
        public Action<Push> Shove;

        // The push view is the map on the full screen. The board sits on the right, where a
        // Hebrew reader looks first, inside a band with one arrow at each end of every row and
        // column. An arrow is as wide as a tile, the most a finger gets without overlapping.
        const float Pitch = 56, Board = Pitch * Maze.Side, Band = 60, Rim = 8, Frame = Board + 2 * (Rim + Band);
        const float PlanWidth = 1210, PlanHeight = 748, FrameLeft = PlanWidth - 26 - Frame, FrameTop = 26, Aside = 245;
        // A finger has to travel this far before it drags a line, so a tap stays a tap.
        const float Slop = 9;
        static readonly Color Spent = C(0xb9afa2), Gold = C(0xffc144);

        // The page is rebuilt on every Display, so the choice lives here between frames.
        MazeChart chart;
        GameState planned;
        // The spare's quarter turns only ever grow, so its drawing always turns clockwise.
        int spin;
        float spun;
        // The line that is moving, as side * Side + line with the side the spare comes in from,
        // and how far it has gone, in tiles. -1 when the board is still.
        int line = -1, cleared = -1;
        float slid, nudge, sentFor;
        // One finger at a time: where it went down, and the arrow or the tile under it there.
        int finger = -1, held = -1, grabbed = -1, hover = -1;
        Vector2 pressed;
        bool dragging, upright, sent, sliding;
        readonly VisualElement[] arrows = new VisualElement[4 * Maze.Side];
        VisualElement arrowLayer, aside, card, stripe, turner, spare, flyer, leave, touch;
        // What the person plans with. It goes away once the push is made.
        VisualElement[] tools;
        Label reach, clock, moving;

        int seat;
        // The slot this device plays, for the lit paths and for "you won".
        public int Seat
        {
            get => seat;
            set
            {
                seat = value;
                if (chart != null) chart.Seat = value;
            }
        }

        // How far the line under the finger has gone, in tiles.
        public float Slid => line >= 0 ? slid : 0;

        Push Line(int index) => new Push(index / Maze.Side, index % Maze.Side, spin & 3);
        bool Open(int index) => Maze.Allowed(planned.maze, Line(index));

        void Plan(GameState state)
        {
            var board = state.maze;
            planned = state;
            line = cleared = held = grabbed = hover = finger = -1;
            slid = nudge = 0;
            spin = board.spare.turn & 3;
            spun = spin * 90;
            sliding = sent = dragging = false;
            Wash(state.realm);
            panelWidth = PlanWidth;
            panelHeight = PlanHeight;
            window = Plate(root, "Dialog", width * .5f, height * .49f, PlanWidth, PlanHeight, C(0xffefd0), 51, 7);

            float tray = Board + 2 * Rim;
            var plate = Plate(window, "Board", FrameLeft + Frame * .5f, FrameTop + Frame * .5f, tray, tray, Deep, 18, 4);
            arrowLayer = Make(window, "Arrows");
            Fill(arrowLayer);
            for (int i = 0; i < arrows.Length; i++)
                Arrow(i);
            // The map goes over the arrows: a tile that leaves the board passes above them.
            var table = Make(window, "Table");
            Pos(table, FrameLeft + Band + Rim, FrameTop + Band + Rim, Board, Board);
            if (chart == null)
                chart = new MazeChart(table, Board, true) { Seat = seat };
            else
                table.Add(chart.root);
            stripe = Box(table, 0, 0, 0, 0, Color.clear, 12, "Moving line");
            Edge(stripe, 4, Sun);
            Show(stripe, false);
            Touch();
            leave = kit.Round(window, "Close", PlanWidth - 54, 47, 62, Icon.Close, Red, () => Back?.Invoke(), .48f);

            var plaque = Plate(window, "Plaque", Aside, 56, 410, 84, Teal, 42);
            Outline(kit.Text(plaque, Hebrew.PushTitle, 205, 40, 394, 77, 42, Pearl), 1.6f, Ink);
            aside = Make(window, "Spare panel");
            Fill(aside);
            card = Box(aside, 35, 116, 420, 292, Pearl, 30, "Spare");
            kit.Text(card, Hebrew.SpareTile, 210, 36, 390, 46, 28, Ink);
            Spare(board.spare, state.realm);
            var turn = kit.Round(card, "Turn", 108, 150, 104, Icon.Turn, Ocean, () => spin++);
            var turning = kit.Text(card, Hebrew.TurnSpare, 108, 238, 170, 40, 26, Ink);
            var pill = Box(aside, 35, 428, 420, 70, Pearl, 35, "Reach");
            IconAt(pill, Icon.Gem, 380, 35, 44, Gold);
            reach = kit.Text(pill, "", 186, 35, 330, 60, 27, Ink);
            clock = kit.Text(aside, "", Aside, 536, 420, 46, 29, Ink);
            var how = Box(aside, 35, 588, 420, 124, Teal, 34, "How");
            IconAt(how, Icon.Push, 362, 62, 76, Pearl);
            kit.Text(how, Hebrew.PushHow, 164, 42, 300, 50, 29, Pearl);
            kit.Text(how, Hebrew.PushTap, 164, 84, 300, 44, 25, Cream, false);
            tools = new[] { turn, turning, pill, clock, how, leave };
            moving = kit.Text(window, Hebrew.MazeMoves, Aside, 520, 420, 72, 44, Teal);
            Show(moving, false);
            flyer = null;
            chart.Taken = false;
            Replan();
        }

        // The landscape is rebuilt behind the push view while the tiles slide, so the view hides
        // it completely, out past the safe area, in the light of the world: forest sun, reef
        // water, city dusk.
        void Wash(Realm realm)
        {
            var (top, bottom) = realm switch
            {
                Realm.Reef => (C(0x5fd0e0), C(0x0b3f6b)),
                Realm.City => (C(0xffc983), C(0xa4532f)),
                _ => (C(0x8fcf7a), C(0x24573a))
            };
            var wash = Make(root, "Maze backdrop");
            wash.style.left = wash.style.top = wash.style.right = wash.style.bottom = -200;
            wash.generateVisualContent += context =>
            {
                var r = wash.contentRect;
                var mesh = context.Allocate(4, 6);
                mesh.SetAllVertices(new[]
                {
                    new Vertex { position = new Vector3(r.xMin, r.yMax, Vertex.nearZ), tint = bottom },
                    new Vertex { position = new Vector3(r.xMin, r.yMin, Vertex.nearZ), tint = top },
                    new Vertex { position = new Vector3(r.xMax, r.yMin, Vertex.nearZ), tint = top },
                    new Vertex { position = new Vector3(r.xMax, r.yMax, Vertex.nearZ), tint = bottom }
                });
                mesh.SetAllIndices(new ushort[] { 0, 1, 2, 2, 3, 0 });
            };
        }

        // One arrow outside an end of a row or column, pointing into the board. It only shows
        // where a push starts: the fingers are read by one layer over the whole board.
        void Arrow(int index)
        {
            int side = index / Maze.Side, at = index % Maze.Side;
            // North and south arrows stand over a column, east and west ones beside a row.
            bool column = (side & 1) == 0;
            float along = Band + Rim + ((column ? at : Maze.Side - 1 - at) + .5f) * Pitch;
            float across = side == Maze.North || side == Maze.West ? Band * .5f : Frame - Band * .5f;
            float w = column ? Pitch : Band, h = column ? Band : Pitch;
            var hit = Make(arrowLayer, "Arrow " + side + " " + at);
            Center(hit, FrameLeft + (column ? along : across), FrameTop + (column ? across : along), w, h);
            Box(hit, 4, 6, w - 8, h - 8, Teal, 14, "Drop");
            Edge(Box(hit, 4, 2, w - 8, h - 8, Teal, 14, "Face"), 3, Cream);
            // The triangle points east unturned: west arrows keep it, north, east and south turn it
            // one, two and three quarters.
            Tilt(IconAt(hit, Icon.Play, w * .5f, h * .5f - 2, 28, Pearl), (side + 1) % 4 * 90);
            arrows[index] = hit;
            Paint(index);
        }

        void Paint(int index)
        {
            var hit = arrows[index];
            // The one push that would undo the last stays grey and does nothing.
            bool open = Open(index), lit = index == hover || index == held;
            var color = !open ? Spent : lit ? Sun : Teal;
            hit.Q("Face").style.backgroundColor = color;
            hit.Q("Drop").style.backgroundColor = Dye(color, .67f);
            Scale(hit.Q<Stamp>(), open && lit ? 1.3f : 1);
            // The arrows at the two ends of a moving line make room for the tiles that pass there.
            bool away = line >= 0 && index % Maze.Side == line % Maze.Side && (index / Maze.Side & 1) == (line / Maze.Side & 1);
            hit.style.opacity = away ? 0 : open ? 1 : .45f;
        }

        // The whole board is one place to touch. A finger on a tile drags its row or its
        // column, whichever way it sets off. A finger on an arrow pushes that line.
        void Touch()
        {
            touch = Make(window, "Push board");
            Pos(touch, FrameLeft, FrameTop, Frame, Frame);
            touch.pickingMode = PickingMode.Position;
            void Release()
            {
                if (finger == -1)
                    return;
                int id = finger, was = held;
                finger = held = grabbed = -1;
                dragging = false;
                if (touch.HasPointerCapture(id))
                    touch.ReleasePointer(id);
                if (was >= 0)
                    Paint(was);
            }
            touch.RegisterCallback<PointerDownEvent>(e =>
            {
                if (finger != -1 || e.button != 0 || sliding || sent)
                    return;
                finger = e.pointerId;
                touch.CapturePointer(finger);
                pressed = e.localPosition;
                held = ArrowAt(pressed);
                grabbed = held < 0 ? TileAt(pressed) : -1;
                Hover(-1);
                if (held >= 0)
                    Paint(held);
                e.StopPropagation();
            });
            touch.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (e.pointerId != finger)
                {
                    // Only a mouse can point without pressing.
                    if (finger == -1 && e.pointerType == UnityEngine.UIElements.PointerType.mouse)
                        Hover(ArrowAt(e.localPosition));
                    return;
                }
                Drag((Vector2)e.localPosition - pressed);
            });
            touch.RegisterCallback<PointerUpEvent>(e =>
            {
                if (e.pointerId != finger)
                    return;
                bool tap = !dragging && held >= 0 && ArrowAt(e.localPosition) == held;
                int arrow = held;
                Release();
                e.StopPropagation();
                if (tap && Open(arrow))
                    Send(arrow);
                else if (!tap && line >= 0 && slid >= MazeChart.Commit && Open(line))
                    Send(line);
            });
            touch.RegisterCallback<PointerLeaveEvent>(_ => Hover(-1));
            touch.RegisterCallback<PointerCancelEvent>(e => { if (e.pointerId == finger) Release(); });
            touch.RegisterCallback<PointerCaptureOutEvent>(e => { if (e.pointerId == finger) Release(); });
            touch.RegisterCallback<DetachFromPanelEvent>(_ => Release());
        }

        void Hover(int index)
        {
            if (hover == index)
                return;
            int was = hover;
            hover = index;
            if (was >= 0) Paint(was);
            if (index >= 0) Paint(index);
        }

        // The arrow in the band around the board under this point, or -1.
        static int ArrowAt(Vector2 p)
        {
            float x = p.x - Band - Rim, y = p.y - Band - Rim;
            bool inX = x >= 0 && x < Board, inY = y >= 0 && y < Board;
            if (inX == inY || p.x < 0 || p.y < 0 || p.x >= Frame || p.y >= Frame)
                return -1;
            if (inX)
                return (y < 0 ? Maze.North : Maze.South) * Maze.Side + (int)(x / Pitch);
            return (x < 0 ? Maze.West : Maze.East) * Maze.Side + Maze.Side - 1 - (int)(y / Pitch);
        }

        // The tile under this point, or -1. Row 0 is at the bottom.
        static int TileAt(Vector2 p)
        {
            float x = p.x - Band - Rim, y = p.y - Band - Rim;
            if (x < 0 || y < 0 || x >= Board || y >= Board)
                return -1;
            return Maze.Index((int)(x / Pitch), Maze.Side - 1 - (int)(y / Pitch));
        }

        // The way tiles move on screen when the spare comes in from this side.
        static Vector2 Inward(int side) => side switch
        {
            Maze.North => new Vector2(0, 1),
            Maze.East => new Vector2(-1, 0),
            Maze.South => new Vector2(0, -1),
            _ => new Vector2(1, 0)
        };

        void Drag(Vector2 by)
        {
            if (!dragging)
            {
                if (held >= 0 ? Vector2.Dot(by, Inward(held / Maze.Side)) < Slop : grabbed < 0 || by.magnitude < Slop)
                    return;
                dragging = true;
                // The first move picks the row or the column. It stays picked until the finger lifts.
                upright = Mathf.Abs(by.y) > Mathf.Abs(by.x);
            }
            int side, at;
            if (held >= 0)
            {
                side = held / Maze.Side;
                at = held % Maze.Side;
            }
            else if (upright)
            {
                side = by.y > 0 ? Maze.North : Maze.South;
                at = grabbed % Maze.Side;
            }
            else
            {
                side = by.x > 0 ? Maze.West : Maze.East;
                at = grabbed / Maze.Side;
            }
            int index = side * Maze.Side + at;
            float to = Mathf.Clamp01(Vector2.Dot(by, Inward(side)) / Pitch);
            // The push that would undo the last one gives a little and no more.
            Move(index, Open(index) ? to : Mathf.Min(to, .1f));
        }

        void Move(int index, float to)
        {
            int was = line;
            line = index;
            slid = to;
            if (was == index)
                return;
            Clear(was);
            Clear(index);
        }

        // Repaint the two arrows at the ends of a line.
        void Clear(int index)
        {
            if (index < 0)
                return;
            Paint(index);
            Paint((index / Maze.Side ^ 2) * Maze.Side + index % Maze.Side);
        }

        void Send(int index)
        {
            Move(index, slid);
            sent = true;
            sentFor = 0;
            chart.Carry(slid);
            kit.Feedback?.Invoke();
            Shove?.Invoke(Line(index));
        }

        // Makes a push without a finger, for the review journey and the checks. False when the
        // view cannot take one now.
        public bool Send(Push push)
        {
            if (moving?.panel == null || sliding || sent || planned.maze.phase != Phase.Planning || !Maze.Allowed(planned.maze, push))
                return false;
            spin += (push.turn - spin) & 3;
            spun = spin * 90;
            Send(push.side * Maze.Side + push.line);
            return true;
        }

        // The board as it stands or part way through a push, what the hunter can reach on it,
        // and the countdown.
        void Replan()
        {
            bool active = line >= 0;
            chart.Refresh(planned, active ? Line(line) : (Push?)null, slid);
            Show(stripe, active);
            if (active)
                Stripe(line / Maze.Side, line % Maze.Side);
            // The spare is at the edge of the board while a line moves, so its card goes pale.
            spare.style.opacity = active ? .3f : 1;
            Set(reach, Hebrew.Reach(chart.Reachable));
            reach.style.color = chart.Reachable > 0 ? Teal : C(0x96613a);
            var board = planned.maze;
            Show(clock, board.planLimit > 0);
            if (board.planLimit <= 0)
                return;
            int seconds = Mathf.CeilToInt(board.planTicks / (float)Rules.Rate);
            Set(clock, Hebrew.TimeLeft(seconds));
            clock.style.color = seconds <= 3 ? Red : Ink;
        }

        // Outlines the row or column a push moves. Row 0 is at the bottom.
        void Stripe(int side, int at)
        {
            bool column = (side & 1) == 0;
            float from = (column ? at : Maze.Side - 1 - at) * Pitch - 3;
            if (column)
                Pos(stripe, from, -3, Pitch + 6, Board + 6);
            else
                Pos(stripe, -3, from, Board + 6, Pitch + 6);
        }

        const float SpareX = 296, SpareY = 170, SpareSize = 172;

        // The spare looks as it will on the map. It is drawn unturned on a holder that turns,
        // so each tap shows the tile turning. A treasure on it stays upright.
        void Spare(Tile tile, Realm realm)
        {
            spare = Make(card, "Spare tile");
            Center(spare, SpareX, SpareY, SpareSize, SpareSize);
            Box(spare, -6, 1, SpareSize + 12, SpareSize + 12, Shade, 30);
            Box(spare, -6, -6, SpareSize + 12, SpareSize + 12, Cream, 30);
            turner = Lone(spare, tile, realm, SpareSize, false);
            Tilt(turner, spun);
            Prize(spare, tile.loot, SpareSize);
            // A tap on the tile turns it, like the button beside it.
            kit.Tap(spare, () => spin++);
        }

        // One tile drawn by the map's own pen: unturned for a holder that turns it, or as it lies.
        VisualElement Lone(VisualElement parent, Tile tile, Realm realm, float size, bool turned)
        {
            var e = Make(parent, "Tile");
            Pos(e, 0, 0, size, size);
            if (!turned)
                tile.turn = 0;
            e.generateVisualContent += context => chart.Draw(context.painter2D, tile, realm, size);
            return e;
        }

        static void Prize(VisualElement parent, Loot loot, float size)
        {
            if (loot == Loot.None)
                return;
            Box(parent, size * .16f, size * .16f, size * .68f, size * .68f, new Color(.07f, .22f, .32f, .82f), size * .34f, "Medallion");
            IconAt(parent, Treasure(loot), size * .5f, size * .5f, size * .56f);
        }

        // The spare has gone into the board. The tile that fell off the far end rides out with
        // its line, then flies to the card and is the next spare.
        void Fall(GameState state)
        {
            var fallen = state.maze.spare;
            spare.RemoveFromHierarchy();
            spun = (fallen.turn & 3) * 90;
            Spare(fallen, state.realm);
            spare.pickingMode = PickingMode.Ignore;
            spare.style.opacity = 0;
            flyer = Make(window, "Falling tile");
            Pos(flyer, -Pitch / 2, -Pitch / 2, Pitch, Pitch);
            flyer.usageHints = UsageHints.DynamicTransform;
            Lone(flyer, fallen, state.realm, Pitch, true);
            Prize(flyer, fallen.loot, Pitch);
            Show(flyer, false);
        }

        void Fly(MazeBoard board)
        {
            // Out with its line first. The last part of the slide is the flight.
            const float lift = .6f;
            float p = chart.Progress;
            if (p < lift)
                return;
            chart.Taken = true;
            float u = Mathf.SmoothStep(0, 1, (p - lift) / (1 - lift));
            int exit = Maze.Exit(new Push(board.side, board.line, 0));
            var from = new Vector2(FrameLeft + Band + Rim + (exit % Maze.Side + .5f) * Pitch,
                FrameTop + Band + Rim + Board - (exit / Maze.Side + .5f) * Pitch) + Inward(board.side) * (p * Pitch);
            var at = Vector2.Lerp(from, new Vector2(35 + SpareX, 116 + SpareY), u);
            flyer.style.translate = new Translate(at.x, at.y, 0);
            Scale(flyer, Mathf.Lerp(1, SpareSize / Pitch, u));
            Show(flyer, p < 1);
            spare.style.opacity = p < 1 ? 0 : 1;
        }

        // Called every frame while the push view is open: the countdown, the finger and the slide.
        public void Planning(GameState state, float dt)
        {
            if (moving == null)
                return;
            planned = state;
            var board = state.maze;
            // Once the push is made the view stays on the slide until the game closes it.
            if (board.phase == Phase.Sliding && !sliding)
            {
                sliding = true;
                foreach (var e in tools)
                    Show(e, false);
                Show(moving, true);
                touch.pickingMode = PickingMode.Ignore;
                Move(board.side * Maze.Side + board.line, slid);
                Show(stripe, true);
                Stripe(board.side, board.line);
                Fall(state);
            }
            if (sliding)
            {
                chart.Refresh(state);
                Fly(board);
                return;
            }
            spun = Mathf.MoveTowards(spun, spin * 90, dt * 720);
            Tilt(turner, spun);
            if (sent)
            {
                // The rules take the push on their next tick. If they do not, the board is free again.
                sentFor += dt;
                if (sentFor > .6f)
                    sent = false;
            }
            else if (!dragging)
            {
                // An arrow under a finger or the mouse shows what it would do: its line starts
                // to go, with the spare behind it, and comes back.
                int at = finger >= 0 ? held : hover;
                if (at >= 0 && Open(at))
                {
                    if (line != at)
                        nudge = 0;
                    nudge += dt;
                    float beat = Mathf.Repeat(nudge, 1.5f) / .8f;
                    float swing = beat < 1 ? Mathf.Sin(Mathf.PI * beat) : 0;
                    Move(at, .34f * swing * swing);
                }
                else if (line >= 0)
                {
                    // Let go short of half way, the line springs back.
                    slid = Mathf.MoveTowards(slid, 0, dt * 5);
                    if (slid <= 0)
                        Move(-1, 0);
                }
            }
            Replan();
        }

        void Finish(GameState state)
        {
            var board = state.maze;
            int count = state.players.Length, best = 0, leaders = 0, leader = 0;
            var order = new int[count];
            for (int i = 0; i < count; i++)
            {
                order[i] = i;
                best = Mathf.Max(best, board.score[i]);
            }
            for (int i = 0; i < count; i++)
                if (board.score[i] == best && leaders++ == 0)
                    leader = i;
            // Highest first. A hunter only moves past a lower score, so ties keep slot order.
            for (int i = 1; i < count; i++)
                for (int j = i; j > 0 && board.score[order[j]] > board.score[order[j - 1]]; j--)
                    (order[j], order[j - 1]) = (order[j - 1], order[j]);
            Window(leaders > 1 ? Hebrew.Tie : leader == seat ? Hebrew.YouWon : Hebrew.Winner(state.players[leader].name),
                640, 680, false);
            for (int k = 0; k < count; k++)
            {
                int slot = order[k];
                float y = 108 + k * 84;
                if (slot == seat)
                    Box(window, 41, y - 5, 558, 84, Sun, 31, "Your ring");
                var row = Box(window, 46, y, 548, 74, Pearl, 26, "Hunter " + slot);
                var dot = Box(row, 486, 12, 50, 50, Hud.Tone(slot, seat), 25);
                if (slot == seat)
                    IconAt(dot, Icon.Person, 25, 25, 34, Pearl);
                else
                    kit.Text(dot, Hebrew.Number(slot < seat ? slot + 1 : slot), 25, 24, 47, 44, 25, Pearl);
                var name = kit.Text(row, state.players[slot].name, 366, 37, 214, 52, 30, Ink);
                name.style.unityTextAlign = TextAnchor.MiddleRight;
                kit.Text(row, board.score[slot].ToString(), 216, 37, 72, 58, 42, Ink, true, false);
                IconAt(row, Icon.Gem, 154, 37, 46, Gold);
                if (board.score[slot] == best)
                    IconAt(row, Icon.Crown, 62, 36, 58, Gold);
            }
            kit.Button(window, "Again", 320, 514, 394, 84, Hebrew.Again, Sun, () => Again?.Invoke(), 36, Icon.Play);
            kit.Button(window, "Home", 320, 610, 394, 66, Hebrew.Bye, Teal, () => Navigate?.Invoke(Page.Home), 28);
        }

        static Icon Treasure(Loot loot) => loot switch
        {
            Loot.Crown => Icon.Crown,
            Loot.Ring => Icon.Ring,
            Loot.Goblet => Icon.Goblet,
            Loot.Pearl => Icon.Pearl,
            _ => Icon.Gem
        };

        // Each world's colour, on its picker cards and on the walls of the spare tile.
        static Color RealmColor(Realm realm) => realm switch
        {
            Realm.Reef => C(0x017ba4),
            Realm.City => C(0xb65e36),
            _ => C(0x388453)
        };
    }
}
