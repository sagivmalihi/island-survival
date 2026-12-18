using System;
using System.Collections.Generic;
using System.Globalization;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    public enum Page { Home, Play, Map, Shop, Pause, Confirm, Keyboard, Photo, End, Worlds, Cast, Studio, PromptKeys, Loading, Album,
        // The maze: the push view, and the scores when the last treasure is found.
        Plan, Finish }

    public sealed partial class Dialogs
    {
        readonly Kit kit;
        readonly VisualElement root, curtain;
        readonly IslandMap map;
        VisualElement window;
        float width = 1280, height = 800, panelWidth, panelHeight;
        public Action<Page> Navigate;
        public Action Back, Again, Mute;
        public Action<Point> Warp;
        public Action<Item> Purchase;
        public Action<string> SetName, SetPrompt;
        public Action<Realm> Travel;
        public Action<Outfit> Dress;
        public Action<Design> DeleteDesign;
        public Action Photo, Forget;
        Label photoStatus;
        VisualElement feed, shutter;
        Stamp speaker;
        public string Draft { get; private set; }
        public IslandMap Map => map;

        public Dialogs(Kit kit, Texture2D chart)
        {
            this.kit = kit;
            curtain = kit.Backdrop("Curtain", new Color(.035f, .12f, .19f, .51f));
            root = Make(kit.safe, "Dialogs");
            Fill(root);
            root.pickingMode = PickingMode.Position;
            map = new IslandMap(root, chart, 538, true, kit);
            map.Pick = p => Warp?.Invoke(p);
            map.root.RemoveFromHierarchy();
            Show(root, false);
        }

        public void Layout(float w, float h)
        {
            width = w;
            height = h;
            if (window != null)
            {
                Center(window, width * .5f, height * .49f, panelWidth, panelHeight);
                float fit = Mathf.Min((width - 32) / panelWidth, (height - 40) / panelHeight);
                Scale(window, Mathf.Clamp01(fit));
            }
        }

        public void Display(Page page, GameState state, string draft, bool sound, bool photo,
            IReadOnlyList<Design> designs, Texture2D[] portraits)
        {
            // A dismissed keyboard must not retain the last description.
            Draft = string.Empty;
            window = null;
            feed = null;
            shutter = null;
            speaker = null;
            photoStatus = null;
            if (map.root.parent != null)
                map.root.RemoveFromHierarchy();
            root.Clear();
            bool visible = page != Page.Play && page != Page.Home && page != Page.Studio;
            Show(curtain, visible);
            Show(root, visible);
            switch (page)
            {
                case Page.Cast:
                    Gallery(state.players[0]);
                    break;
                case Page.Album:
                    DeleteGallery(designs, portraits);
                    break;
                case Page.Worlds:
                    Worlds();
                    break;
                case Page.Loading:
                    Loading();
                    break;
                case Page.PromptKeys:
                    NamePad(draft, true);
                    break;
                case Page.Shop:
                    Store(state.players[0]);
                    break;
                case Page.Map:
                    BigMap(state);
                    break;
                case Page.Pause:
                    Pause(sound, state);
                    break;
                case Page.Confirm:
                    Confirm(state);
                    break;
                case Page.End:
                    End(state.players[0]);
                    break;
                case Page.Keyboard:
                    NamePad(draft);
                    break;
                case Page.Photo:
                    Portrait(photo);
                    break;
                case Page.Plan:
                    Plan(state);
                    break;
                case Page.Finish:
                    Finish(state);
                    break;
            }
            Layout(width, height);
        }

        void Window(string title, float w, float h, bool close = true)
        {
            panelWidth = w;
            panelHeight = h;
            window = Plate(root, "Dialog", width * .5f, height * .49f, w, h, C(0xffefd0), 51, 7);
            var plaque = Plate(window, "Plaque", w * .5f, 47, Mathf.Min(w - 190, 420), 84, Teal, 42);
            float l = Mathf.Min(w - 190, 420);
            var heading = kit.Text(plaque, title, l * .5f, 40, l - 16, 77, title.Length > 12 ? 32 : 42, Pearl);
            Outline(heading, 1.6f, Ink);
            if (close)
                kit.Round(window, "Close", w - 54, 47, 62, Icon.Close, Red, () => Back?.Invoke(), .48f);
        }

        void Pause(bool sound, GameState state)
        {
            Window(Hebrew.Pause, 585, 550);
            var audio = kit.Round(window, "Sound", 53, 48, 63, Icon.Speaker, Ocean, () => Mute?.Invoke());
            speaker = audio.Q<Stamp>();
            SetSound(sound);
            // Nobody fights in a maze, so its tips are about treasures and pushing.
            if (state.mode == Mode.Maze)
            {
                kit.Text(window, kit.TouchUsed ? Hebrew.MazeHow : Hebrew.MazeKeys, 292, 147, 558, 50, 26, Ink);
                kit.Text(window, Hebrew.MazePush, 292, 194, 555, 48, 26, Ink);
                kit.Text(window, Hebrew.MazeLight, 292, 241, 555, 48, 25, Ink, false);
            }
            else
            {
                kit.Text(window, kit.TouchUsed ? Hebrew.TouchRun : Hebrew.Keys, 292, 147, 558, 50, kit.TouchUsed ? 25 : 28, Ink);
                kit.Text(window, kit.TouchUsed ? Hebrew.Hold : Hebrew.Fight, 292, 194, 555, 48, 26, Ink);
                kit.Text(window, kit.TouchUsed ? Hebrew.Aim : Hebrew.MouseLook, 292, 241, 555, 48, 26, Ink, false);
            }
            kit.Button(window, "Resume", 292, 338, 398, 82, Hebrew.Resume, Sun, () => Back?.Invoke(), 39, Icon.Play);
            kit.Button(window, "Leave", 292, 447, 398, 76, Hebrew.Home, Teal, () => Navigate?.Invoke(Page.Confirm), 31, Icon.Home);
        }

        public void SetSound(bool sound) => speaker?.Change(sound ? Icon.Speaker : Icon.Mute);

        void Confirm(GameState state)
        {
            Window(Hebrew.Confirm, 640, 379);
            kit.Text(window, state.mode == Mode.Maze ? Hebrew.MazeReset : Hebrew.Reset, 320, 176, 594, 57, 29, Ink);
            kit.Button(window, "Stay", 463, 277, 246, 74, Hebrew.Resume, Teal, () => Navigate?.Invoke(Page.Play), 33);
            kit.Button(window, "Home", 178, 277, 246, 74, Hebrew.Home, Red, () => Navigate?.Invoke(Page.Home), 31);
        }

        void End(Character c)
        {
            Window(Hebrew.End, 604, 536, false);
            IconAt(window, Icon.Coin, 424, 165, 68);
            IconAt(window, Icon.Star, 180, 165, 65, C(0xffc144));
            kit.Text(window, c.coins.ToString(), 424, 229, 201, 63, 48, Ink, true, false);
            kit.Text(window, c.knockouts.ToString(), 180, 229, 201, 63, 48, Ink, true, false);
            kit.Text(window, Hebrew.Coins, 424, 275, 228, 43, 25, Ink, false);
            kit.Text(window, Hebrew.Wins, 180, 275, 228, 43, 25, Ink, false);
            kit.Button(window, "Again", 302, 361, 394, 84, Hebrew.Again, Sun, () => Again?.Invoke(), 36, Icon.Play);
            kit.Button(window, "Home", 302, 460, 394, 66, Hebrew.Bye, Teal, () => Navigate?.Invoke(Page.Home), 28);
        }

        void BigMap(GameState state)
        {
            Window(state.realm == Realm.Forest ? Hebrew.Map : Hebrew.WorldName(state.realm), 958, 749);
            window.Add(map.root);
            Center(map.root, 309, 382, 538, 538);
            map.Refresh(state);
            kit.Text(window, Hebrew.Rivals, 763, 138, 303, 55, 28, Ink);
            for (int i = 0; i < Rules.Rivals; i++)
            {
                var rival = state.players[i + 1];
                var row = Box(window, 615, 174 + i * 80, 302, 70, Pearl, 25, "Rival " + i);
                var tint = IslandMap.RivalColor(i);
                var circle = Box(row, 239, 10, 50, 50, tint, 25);
                kit.Text(circle, Hebrew.Number(i + 1), 25, 24, 47, 44, 25, Pearl);
                kit.Text(row, rival.name, 147, 23, 159, 39, 25, Ink);
                IconAt(row, Stamp.WeaponIcon(rival.gear), 36, 35, 51);
                if (rival.Alive)
                {
                    Box(row, 79, 46, 139, 11, C(0xe1dcd6), 6);
                    float bar = 139f * rival.hp / Rules.FullHp;
                    Box(row, 218 - bar, 46, bar, 11, tint, 6);
                }
                else
                {
                    kit.Text(row, Hebrew.Returning, 147, 48, 183, 31, 18, Teal);
                    row.style.opacity = .66f;
                }
            }
            var me = state.players[0];
            string text = !me.hasTeleport ? Hebrew.MapHelp : me.teleportCooldown > 0 ?
                Hebrew.Delay(Mathf.CeilToInt(me.teleportCooldown / (float)Rules.Rate)) : Hebrew.Teleport;
            IconAt(window, Icon.Diamond, 778, 700, 45);
            kit.Text(window, text, 460, 700, 567, 58, 29, Ink);
        }

        void Store(Character c)
        {
            Window(Hebrew.Shop, 1032, 654);
            IconAt(window, Icon.Coin, 60, 51, 54);
            kit.Text(window, c.coins.ToString(), 135, 51, 98, 55, 35, Ink, true, false);
            for (int i = 0; i < Weapons.Count; i++)
            {
                var gear = (Gear)i;
                Row(c, Weapons.Get(gear).item, Stamp.WeaponIcon(gear), Hebrew.WeaponName(gear), i);
            }
            Row(c, Item.Fox, Icon.Fox, Hebrew.Fox, 6);
            Row(c, Item.Life, Icon.Heart, Hebrew.Life, 7);
        }

        void Row(Character c, Item item, Icon icon, string title, int index)
        {
            int cost = Rules.Cost(item);
            bool owned = !Rules.Available(c, item);
            bool enabled = !owned && c.coins >= cost;
            var row = Box(window, index % 2 == 0 ? 526 : 31, 112 + index / 2 * 131, 475, 118, Pearl, 29);
            IconAt(row, icon, 418, 58, 81);
            var label = kit.Text(row, title, 268, enabled || owned ? 57 : 40, 195, 53, 31, Ink);
            label.style.unityTextAlign = TextAnchor.MiddleRight;
            if (owned)
            {
                string text = item == Item.Life ? Hebrew.Full : Hebrew.Owned;
                IconAt(row, Icon.Check, 37, 59, 39, Teal);
                kit.Text(row, text, 109, 58, 116, 63, 25, Teal);
                return;
            }
            if (!enabled)
            {
                var info = kit.Text(row, Hebrew.Missing(cost - c.coins), 267, 81, 194, 36, 21, C(0x96613a), false);
                info.style.unityTextAlign = TextAnchor.MiddleRight;
            }
            var buy = Plate(row, "Buy " + item, 91, 57, 148, 70, enabled ? Teal : C(0x768e8f), 35, 3);
            IconAt(buy, Icon.Coin, 39, 34, 52);
            kit.Text(buy, cost.ToString(), 98, 34, 78, 60, 34, Pearl, true, false);
            if (enabled) kit.Tap(buy, () => Purchase?.Invoke(item));
        }

        void NamePad(string value, bool prompt = false)
        {
            Draft = value;
            Window(prompt ? Hebrew.Create : Hebrew.Name, 940, 681);
            var input = Box(window, 87, 109, 766, 73, Pearl, 27);
            Edge(input, 3, C(0xe8c389));
            var text = kit.Text(input, Draft, 383, 32, 709, 65, prompt ? 24 : 35, Ink);
            if (prompt)
            {
                text.style.whiteSpace = WhiteSpace.Normal;
                text.style.overflow = Overflow.Hidden;
            }
            void Add(string key)
            {
                if (Draft.Length + key.Length <= (prompt ? 100 : 14))
                    Draft += key;
                Set(text, Draft);
            }
            void Remove()
            {
                if (Draft.Length == 0)
                    return;
                int[] boundaries = StringInfo.ParseCombiningCharacters(Draft);
                Draft = Draft.Substring(0, boundaries[boundaries.Length - 1]);
                Set(text, Draft);
            }
            for (int row = 0; row < Hebrew.KeysLayout.Length; row++)
            {
                string letters = Hebrew.KeysLayout[row];
                for (int j = 0; j < letters.Length; j++)
                {
                    string ch = letters[j].ToString();
                    float x = 470 + 76 * (j - (letters.Length - 1) * .5f);
                    var key = Plate(window, "Key " + row + "-" + j, x, 241 + row * 83, 67, 66, Pearl, 18, 2);
                    kit.Text(key, ch, 33, 32, 64, 59, 33, Ink, true, false);
                    kit.Tap(key, () => Add(ch));
                }
            }
            kit.Button(window, "Erase", 178, 600, 202, 70, Hebrew.Erase, Red, Remove, 28);
            kit.Button(window, "Space", 456, 600, 306, 70, Hebrew.Space, Ocean, () => Add(" "), 29);
            kit.Button(window, "Done", 748, 600, 229, 72, Hebrew.Done, Teal, () => (prompt ? SetPrompt : SetName)?.Invoke(Draft), 32, Icon.Check);
        }

        void Portrait(bool existing)
        {
            Window(Hebrew.Camera, 710, 671);
            feed = Box(window, 178, 116, 354, 354, Deep, 177, "Local preview");
            Edge(feed, 6, Pearl);
            feed.style.overflow = Overflow.Hidden;
            photoStatus = kit.Text(feed, Hebrew.Opening, 172, 172, 336, 108, 24, Pearl);
            kit.Text(window, Hebrew.Privacy, 355, 506, 640, 44, 26, Ink);
            shutter = kit.Button(window, "Shutter", existing ? 478 : 355, 586, 279, 77, Hebrew.Take, Sun, () => Photo?.Invoke(), 32, Icon.Camera);
            shutter.SetEnabled(false);
            if (existing)
                kit.Button(window, "Remove", 189, 586, 212, 73, Hebrew.Remove, Red, () => Forget?.Invoke(), 28);
        }

        public void Preview(Texture2D preview, string message)
        {
            if (feed == null)
                return;
            if (preview)
                feed.style.backgroundImage = preview;
            else
                feed.style.backgroundImage = StyleKeyword.None;
            if (shutter.enabledSelf != (preview != null))
                shutter.SetEnabled(preview != null);
            Set(photoStatus, message);
        }
    }
}
