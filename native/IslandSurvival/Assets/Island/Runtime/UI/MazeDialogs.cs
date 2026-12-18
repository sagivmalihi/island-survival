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
        // The person chose where the spare goes and tapped the push button.
        public Action<Push> Shove;

        // The push view is the map on the full screen. The board sits on the right, where a
        // Hebrew reader looks first, inside a band with one arrow at each end of every row and
        // column. An arrow is as wide as a tile, the most a finger gets without overlapping.
        const float Pitch = 56, Board = Pitch * Maze.Side, Band = 60, Rim = 8, Frame = Board + 2 * (Rim + Band);
        const float PlanWidth = 1210, PlanHeight = 748, FrameLeft = PlanWidth - 26 - Frame, FrameTop = 26, Aside = 245;
        static readonly Color Sand = C(0xf6e2b0), Spent = C(0xb9afa2), Gold = C(0xffc144);

        // The page is rebuilt on every Display, so the choice lives here between frames.
        MazeChart chart;
        GameState planned;
        // The chosen arrow is side * Side + line, -1 before one is chosen. The spare's quarter
        // turns only ever grow, so its drawing always turns clockwise.
        int pick = -1, spin;
        float spun;
        bool sliding;
        readonly VisualElement[] arrows = new VisualElement[4 * Maze.Side];
        VisualElement arrowLayer, aside, stripe, turner, leave, pushButton;
        Label reach, clock, moving;
        Stamp gem;

        Push Chosen => new Push(pick / Maze.Side, pick % Maze.Side, spin & 3);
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


        void Plan(GameState state)
        {
            var board = state.maze;
            planned = state;
            pick = -1;
            spin = board.spare.turn & 3;
            spun = spin * 90;
            sliding = false;
            Wash(state.realm);
            panelWidth = PlanWidth;
            panelHeight = PlanHeight;
            window = Plate(root, "Dialog", width * .5f, height * .49f, PlanWidth, PlanHeight, C(0xffefd0), 51, 7);

            float tray = Board + 2 * Rim;
            var plate = Plate(window, "Board", FrameLeft + Frame * .5f, FrameTop + Frame * .5f, tray, tray, Deep, 18, 4);
            if (chart == null)
                chart = new MazeChart(plate, Board, true) { Seat = seat };
            else
                plate.Add(chart.root);
            Pos(chart.root, Rim, Rim, Board, Board);
            stripe = Box(plate, 0, 0, 0, 0, Color.clear, 10, "Chosen line");
            Edge(stripe, 5, Sun);
            arrowLayer = Make(window, "Arrows");
            Fill(arrowLayer);
            for (int i = 0; i < arrows.Length; i++)
                Arrow(board, i);
            leave = kit.Round(window, "Close", PlanWidth - 54, 47, 62, Icon.Close, Red, () => Back?.Invoke(), .48f);

            var plaque = Plate(window, "Plaque", Aside, 56, 410, 84, Teal, 42);
            Outline(kit.Text(plaque, Hebrew.PushTitle, 205, 40, 394, 77, 42, Pearl), 1.6f, Ink);
            aside = Make(window, "Spare panel");
            Fill(aside);
            var card = Box(aside, 35, 116, 420, 292, Pearl, 30, "Spare");
            kit.Text(card, Hebrew.SpareTile, 210, 36, 390, 46, 28, Ink);
            Spare(card, board.spare, state.realm, 296, 170, 172);
            kit.Round(card, "Turn", 108, 150, 104, Icon.Turn, Ocean, () =>
            {
                spin++;
                Replan();
            });
            kit.Text(card, Hebrew.TurnSpare, 108, 238, 170, 40, 26, Ink);
            var pill = Box(aside, 35, 428, 420, 70, Pearl, 35, "Reach");
            gem = IconAt(pill, Icon.Gem, 380, 35, 44, Gold);
            reach = kit.Text(pill, Hebrew.PickArrow, 186, 35, 330, 60, 27, Ink);
            clock = kit.Text(aside, "", Aside, 536, 420, 46, 29, Ink);
            pushButton = kit.Button(aside, "Push", Aside, 648, 400, 104, Hebrew.PushNow, Sun, () =>
            {
                if (pick >= 0)
                    Shove?.Invoke(Chosen);
            }, 46, Icon.Push);
            moving = kit.Text(window, Hebrew.MazeMoves, Aside, 390, 420, 72, 44, Teal);
            Show(moving, false);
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

        // One arrow outside an end of a row or column, pointing into the board.
        void Arrow(MazeBoard board, int index)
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
            // The one push that would undo the last stays grey and does nothing.
            if (Maze.Allowed(board, new Push(side, at, 0)))
                kit.Tap(hit, () => Choose(index));
            else
                hit.style.opacity = .45f;
            Paint(index);
        }

        void Paint(int index)
        {
            var hit = arrows[index];
            bool open = Maze.Allowed(planned.maze, new Push(index / Maze.Side, index % Maze.Side, 0));
            var color = index == pick ? Sun : open ? Teal : Spent;
            hit.Q("Face").style.backgroundColor = color;
            hit.Q("Drop").style.backgroundColor = Dye(color, .67f);
            Scale(hit.Q<Stamp>(), index == pick ? 1.3f : 1);
        }

        void Choose(int index)
        {
            int was = pick;
            pick = index;
            if (was >= 0)
                Paint(was);
            Paint(index);
            Replan();
        }

        // Picks an arrow and turns the spare the way taps would. The review journey uses it
        // to photograph a chosen push.
        public void Choose(Push push)
        {
            if (moving?.panel == null || sliding || planned.maze.phase != Phase.Planning || !Maze.Allowed(planned.maze, push))
                return;
            spin += (push.turn - spin) & 3;
            Choose(push.side * Maze.Side + push.line);
        }

        // The preview, the outline of the chosen line, what the push would reach and the countdown.
        void Replan()
        {
            bool chosen = pick >= 0;
            chart.Refresh(planned, chosen ? Chosen : (Push?)null);
            Show(stripe, chosen);
            if (chosen)
                Stripe(pick / Maze.Side, pick % Maze.Side);
            Set(reach, chosen ? Hebrew.Reach(chart.Reachable) : Hebrew.PickArrow);
            reach.style.color = !chosen ? Ink : chart.Reachable > 0 ? Teal : C(0x96613a);
            Show(gem, chosen);
            if (pushButton.enabledSelf != chosen)
            {
                pushButton.SetEnabled(chosen);
                pushButton.style.opacity = chosen ? 1 : .5f;
            }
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
            float from = Rim + (column ? at : Maze.Side - 1 - at) * Pitch - 3;
            if (column)
                Pos(stripe, from, Rim - 3, Pitch + 6, Board + 6);
            else
                Pos(stripe, Rim - 3, from, Board + 6, Pitch + 6);
        }

        // The spare is drawn unturned on a holder that turns, so each tap shows the tile turning.
        // The treasure sits on top and stays upright.
        void Spare(VisualElement parent, Tile tile, Realm realm, float x, float y, float size)
        {
            var holder = Make(parent, "Spare tile");
            Center(holder, x, y, size, size);
            Box(holder, -6, 1, size + 12, size + 12, Shade, 30);
            Box(holder, -6, -6, size + 12, size + 12, Cream, 30);
            turner = Box(holder, 0, 0, size, size, RealmColor(realm), 24, "Turning");
            float wall = size * Maze.Wall / Maze.Tile, lane = size - 2 * wall;
            Box(turner, wall, wall, lane, lane, Sand);
            // Each open side is a stub of path from the middle to the border.
            float[] left = { wall, size - wall - 1, wall, 0 }, top = { 0, wall, size - wall - 1, wall };
            tile.turn = 0;
            for (int side = 0; side < 4; side++)
                if (Maze.Opens(tile, side))
                    Box(turner, left[side], top[side], side % 2 == 0 ? lane : wall + 1, side % 2 == 0 ? wall + 1 : lane, Sand);
            Tilt(turner, spun);
            if (tile.loot != Loot.None)
                IconAt(holder, Treasure(tile.loot), size * .5f, size * .5f, lane * .9f, Gold);
        }

        // Called every frame while the push view is open: the countdown and the slide.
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
                Show(arrowLayer, false);
                Show(aside, false);
                Show(leave, false);
                Show(moving, true);
                Show(stripe, true);
                Stripe(board.side, board.line);
            }
            if (sliding)
            {
                chart.Refresh(state);
                return;
            }
            spun = Mathf.MoveTowards(spun, spin * 90, dt * 720);
            Tilt(turner, spun);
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
