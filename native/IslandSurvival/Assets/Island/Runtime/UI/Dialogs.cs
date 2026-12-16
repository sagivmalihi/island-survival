using System;
using System.Globalization;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    public enum Page { Home, Play, Map, Shop, Pause, Confirm, Keyboard, Photo, End, Worlds, Cast, Studio, PromptKeys, Loading }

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
            map = new IslandMap(root, chart, 538, true);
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

        public void Display(Page page, GameState state, string draft, bool sound, bool photo)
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
                    Pause(sound);
                    break;
                case Page.Confirm:
                    Confirm();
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

        void Pause(bool sound)
        {
            Window(Hebrew.Pause, 585, 550);
            var audio = kit.Round(window, "Sound", 53, 48, 63, Icon.Speaker, Ocean, () => Mute?.Invoke());
            speaker = audio.Q<Stamp>();
            SetSound(sound);
            kit.Text(window, kit.TouchUsed ? Hebrew.TouchRun : Hebrew.Keys, 292, 147, 558, 50, kit.TouchUsed ? 25 : 28, Ink);
            kit.Text(window, kit.TouchUsed ? Hebrew.Hold : Hebrew.Fight, 292, 194, 555, 48, 26, Ink);
            kit.Text(window, kit.TouchUsed ? Hebrew.Aim : Hebrew.MouseLook, 292, 241, 555, 48, 26, Ink, false);
            kit.Button(window, "Resume", 292, 338, 398, 82, Hebrew.Resume, Sun, () => Back?.Invoke(), 39, Icon.Play);
            kit.Button(window, "Leave", 292, 447, 398, 76, Hebrew.Home, Teal, () => Navigate?.Invoke(Page.Confirm), 31, Icon.Home);
        }

        public void SetSound(bool sound) => speaker?.Change(sound ? Icon.Speaker : Icon.Mute);

        void Confirm()
        {
            Window(Hebrew.Confirm, 640, 379);
            kit.Text(window, Hebrew.Reset, 320, 176, 594, 57, 29, Ink);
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
            Window(state.realm == Realm.Forest ? Hebrew.Map : Hebrew.WorldName(state.realm), 724, 749);
            window.Add(map.root);
            Center(map.root, 362, 382, 538, 538);
            map.Refresh(state);
            var me = state.players[0];
            string text = !me.hasTeleport ? Hebrew.MapHelp : me.teleportCooldown > 0 ?
                Hebrew.Delay(Mathf.CeilToInt(me.teleportCooldown / (float)Rules.Rate)) : Hebrew.Teleport;
            IconAt(window, Icon.Diamond, 649, 700, 45);
            kit.Text(window, text, 352, 700, 550, 58, 29, Ink);
        }

        void Store(Character c)
        {
            Window(Hebrew.Shop, 760, 573);
            IconAt(window, Icon.Coin, 53, 51, 54);
            kit.Text(window, c.coins.ToString(), 125, 51, 90, 55, 35, Ink, true, false);
            Row(c, Item.Hammer, Icon.Hammer, Hebrew.Hammer, 185);
            Row(c, Item.Fox, Icon.Fox, Hebrew.Fox, 321);
            Row(c, Item.Life, Icon.Heart, Hebrew.Life, 457);
        }

        void Row(Character c, Item item, Icon icon, string title, float y)
        {
            int cost = Rules.Cost(item);
            bool owned = !Rules.Available(c, item);
            bool enabled = !owned && c.coins >= cost;
            var row = Box(window, 42, y - 57, 676, 116, Pearl, 32);
            IconAt(row, icon, 604, 57, 87);
            var label = kit.Text(row, title, 396, owned || enabled ? 55 : 38, 292, 55, 34, Ink);
            label.style.unityTextAlign = TextAnchor.MiddleRight;
            if (owned)
            {
                string text = item == Item.Life ? Hebrew.Full : Hebrew.Owned;
                IconAt(row, Icon.Check, 64, 57, 45, Teal);
                kit.Text(row, text, 151, 55, 152, 63, 27, Teal);
                return;
            }
            if (!enabled)
            {
                var info = kit.Text(row, Hebrew.Missing(cost - c.coins), 397, 79, 290, 36, 23, C(0x96613a), false);
                info.style.unityTextAlign = TextAnchor.MiddleRight;
            }
            var buy = Plate(row, "Buy " + item, 132, 54, 208, 75, enabled ? Teal : C(0x819794), 37, 3);
            IconAt(buy, Icon.Coin, 57, 36, 58);
            kit.Text(buy, cost.ToString(), 136, 36, 111, 61, 38, Pearl, true, false);
            if (enabled)
                kit.Tap(buy, () => Purchase?.Invoke(item));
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
