using System;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    public sealed class Welcome
    {
        readonly Kit kit;
        public readonly VisualElement root;
        readonly VisualElement title, actions, selector, note, locked, sound, start;
        public readonly TextField field;
        readonly Label outfitLabel;
        readonly Stamp soundSymbol;
        readonly VisualElement photo;
        public Action Begin, Camera, ToggleSound, Keyboard, Preview, Browse, Create;
        public Outfit Selected { get; private set; }
        public bool HasFox { get; private set; }
        public bool HasCustom { get; private set; }
        public Outfit Wearable => Outfits.CanWear(Selected, HasFox, HasCustom) ? Selected : Outfit.Dragon;
        public float Spin { get; private set; }
        public bool Editing { get; private set; }
        public string PlayerName => string.IsNullOrWhiteSpace(field.value) ? Hebrew.DefaultName : field.value.Trim();

        public Welcome(Kit kit)
        {
            this.kit = kit;
            root = Make(kit.safe, "Welcome");
            Fill(root);
            var rotate = Make(root, "Spin costume");
            Pos(rotate, 0, 0, 558, 672);
            Turntable(rotate, delta => Spin += delta);

            title = Make(root, "Title");
            Pos(title, 0, 0, 510, 282);
            IconAt(title, Icon.Leaf, 383, 33, 77, C(0x78c733));
            var leaf = IconAt(title, Icon.Leaf, 325, 21, 56, C(0x3fa952));
            Tilt(leaf, -76);
            Title(Hebrew.Title, 254, 87, 128, C(0xfff7d8));
            Title(Hebrew.Island, 254, 186, 137, C(0xffbd2c));
            IconAt(title, Icon.Spark, 114, 184, 48, C(0xffed89));
            IconAt(title, Icon.Spark, 91, 157, 19, Color.white);
            IconAt(title, Icon.Spark, 417, 121, 46, C(0xfff5b5));
            IconAt(title, Icon.Spark, 428, 158, 18, C(0xfffff1));
            Tilt(title, -5);

            actions = Make(root, "Profile and start");
            Pos(actions, 0, 0, 442, 244);
            var input = Plate(actions, "Name", 196, 46, 326, 79, Pearl, 38, 4);
            Edge(input.Q<VisualElement>("Face"), 3, Ink);
            IconAt(input, Icon.Keys, 43, 40, 39, Teal);
            var keyboardHit = Make(input, "Hebrew keyboard");
            Pos(keyboardHit, 0, 2, 80, 75);
            kit.Tap(keyboardHit, () => Keyboard?.Invoke());
            field = kit.Entry(input, "Name input", Hebrew.Name, 14, 80, 8, 220, 62, 33);
            field.RegisterCallback<FocusInEvent>(_ => Editing = true);
            field.RegisterCallback<FocusOutEvent>(_ => Editing = false);
            field.RegisterCallback<KeyDownEvent>(e =>
            {
                if (e.keyCode == KeyCode.Return || e.keyCode == KeyCode.KeypadEnter)
                    field.Blur();
            });
            var camera = kit.Round(actions, "Photo", 408, 45, 78, Icon.Camera, Teal, () => Camera?.Invoke(), .63f);
            photo = Box(camera, 4, 4, 70, 70, Color.clear, 35, "Profile photo");
            start = kit.Button(actions, "Start", 237, 161, 398, 101, Hebrew.Start, Sun, () =>
            {
                field.Blur();
                Begin?.Invoke();
            }, 53, Icon.Play);
            kit.Button(actions, "Create", 237, 274, 353, 76, Hebrew.Create, C(0x8053cb),
                () => Create?.Invoke(), 34, Icon.Wand);
            note = Make(actions, "Locked note");
            Pos(note, 19, 317, 426, 50);
            var help = kit.Text(note, Hebrew.Locked, 213, 25, 421, 50, 25, Pearl);
            Outline(help, 2.5f, Ink);

            selector = Make(root, "Costumes");
            Pos(selector, 0, 0, 368, 75);
            var name = Plate(selector, "Costume", 184, 36, 221, 65, Cream, 32, 3);
            IconAt(name, Icon.Grid, 35, 32, 32, Teal);
            outfitLabel = kit.Text(name, Hebrew.Dragon, 130, 32, 164, 63, 30, Ink);
            kit.Tap(name, () => Browse?.Invoke());
            kit.Round(selector, "Previous", 36, 36, 66, Icon.Left, Teal, () => Swap(-1), .5f);
            kit.Round(selector, "Next", 332, 36, 66, Icon.Right, Teal, () => Swap(1), .5f);
            locked = Box(name, 47, -45, 126, 45, Ink, 22);
            IconAt(locked, Icon.Lock, 104, 22, 23, Cream);
            kit.Text(locked, Rules.FoxCost.ToString(), 63, 22, 50, 42, 27, Cream, true, false);
            IconAt(locked, Icon.Coin, 23, 21, 34);
            sound = kit.Round(root, "Audio", 64, 61, 68, Icon.Speaker, Teal, () => ToggleSound?.Invoke());
            soundSymbol = sound.Q<Stamp>();
            UpdateSelection();
        }

        void Title(string line, float x, float y, float size, Color face)
        {
            var shade = kit.Text(title, line, x, y + 10, 497, 174, size, Ink);
            Outline(shade, 10, Ink);
            var edge = kit.Text(title, line, x, y + 4, 497, 174, size, C(0xc87c2d));
            Outline(edge, 8, Ink);
            var top = kit.Text(title, line, x, y, 497, 174, size, face);
            Outline(top, 3, C(0x124254));
        }

        public void Layout(float width, float height)
        {
            float x = width * .731f;
            float y = height * .424f;
            Center(title, x + 9, y - 130, 510, 282);
            Center(actions, x - 13, y + 163, 442, 244);
            Center(selector, width * .262f, height * .899f, 368, 75);
            Pos(root.Q<VisualElement>("Spin costume"), 0, 0, width * .47f, height * .835f);
            Center(sound, 64, 61, 68, 68);
        }

        public void SetSound(bool on) => soundSymbol.Change(on ? Icon.Speaker : Icon.Mute);
        public void SetPhoto(Texture2D image)
        {
            if (image)
                photo.style.backgroundImage = image;
            Show(photo, image != null);
        }

        public void Profile(string value, Outfit outfit, bool hasFox, bool hasCustom = false)
        {
            field.SetValueWithoutNotify(value);
            Selected = outfit;
            HasFox = hasFox;
            HasCustom = hasCustom;
            Spin = 0;
            UpdateSelection();
        }

        void Swap(int direction) => Select(Outfits.Next(Selected, true, HasCustom, direction));

        public void Select(Outfit choice)
        {
            Selected = choice;
            Spin = 0;
            UpdateSelection();
            Preview?.Invoke();
        }

        void UpdateSelection()
        {
            bool preview = Selected == Outfit.Fox && !HasFox;
            Set(outfitLabel, Hebrew.OutfitName(Selected));
            Show(locked, preview);
            Show(note, preview);
            var button = start.Q<Label>();
            Set(button, preview ? Hebrew.PlayDragon : Hebrew.Start);
            button.style.fontSize = preview ? 32 : 53;
        }
    }
}
