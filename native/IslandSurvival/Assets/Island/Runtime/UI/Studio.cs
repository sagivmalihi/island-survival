using System;
using System.Collections.Generic;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    // Text and touch stay on this page. The app supplies a validated recipe
    // for the live turntable and decides when to keep one in the local album.
    public sealed class Studio
    {
        public readonly VisualElement root;
        public readonly TextField field;
        readonly Kit kit;
        readonly VisualElement sheet, carousel, pad, save, reroll, tools, draw, reverse;
        readonly SketchPad sketch;
        Design basis, restore;
        bool hasAlbum, painted, turnBack;
        float restoreSpin;
        public bool Drawing { get; private set; }
        public bool Editing => field.panel?.focusController?.focusedElement is VisualElement current && (current == field || field.Contains(current));
        public float JumpTick { get; private set; }
        readonly Label status, sentence, heading;
        readonly Label[] ideas = new Label[3];
        public Action<string, int> Describe;
        public Action<Design> Keep;
        public Action Back, Keyboard, ManageAlbum;
        readonly Action UpdateSentence;
        public Design Preview { get; private set; }
        public Design Original { get; private set; }
        public float Spin { get; private set; }
        int firstIdea, variant;
        static readonly Color Violet = C(0x7345c7);

        public Studio(Kit kit, int limit)
        {
            this.kit = kit;
            root = Make(kit.safe, "Studio");
            Fill(root);
            pad = Make(root, "Spin design");
            Turntable(pad, Turn);
            sheet = Plate(root, "Drawing board", 0, 0, 594, 676, Cream, 52, 6);
            var title = Plate(sheet, "Studio title", 288, 32, 354, 81, Violet, 43, 4);
            IconAt(title, Icon.Wand, 55, 39, 55, Pearl);
            var name = kit.Text(title, Hebrew.Create, 201, 39, 249, 71, 40, Pearl);
            Outline(name, 1.6f, C(0x34165b));
            kit.Round(sheet, "Close studio", 539, 45, 62, Icon.Close, Red, () => Back?.Invoke(), .48f);

            heading = kit.Text(sheet, Hebrew.Describe, 297, 118, 516, 52, 32, Ink);
            var input = Box(sheet, 29, 151, 536, 118, Pearl, 27);
            Edge(input, 3, C(0xb69bdd));
            // Keep native editing on a single horizontally scrolling line.
            // When the keyboard closes, show the whole description, wrapped.
            field = kit.Entry(input, "Description", Hebrew.Prompt, limit, 67, 8, 446, 94, 26);
            sentence = kit.Text(input, Hebrew.Prompt, 289, 55, 445, 100, 26, Ink);
            sentence.style.whiteSpace = WhiteSpace.Normal;
            sentence.style.overflow = Overflow.Hidden;
            sentence.style.unityTextAlign = TextAnchor.MiddleRight;
            // Use the same direction while typing and when reading the full
            // sentence. An English caret in an RTL field sits before the word.
            var writing = new VisualElement[] { field, field.Q("unity-text-input"), field.Q<TextElement>(), sentence };
            void Edit(bool active)
            {
                field.style.opacity = active ? 1 : 0;
                Show(sentence, !active);
            }
            void Sentence()
            {
                var text = field.value;
                bool empty = string.IsNullOrWhiteSpace(text);
                bool latin = false;
                foreach (char c in text)
                    if (char.IsLetter(c))
                    {
                        latin = c < 128;
                        break;
                    }
                Set(sentence, empty ? Original.Valid ? (painted ? Hebrew.MyDrawing : Hebrew.Saved) + Hebrew.OutfitName(Original.body) : Hebrew.Prompt : text);
                sentence.style.color = empty ? Original.Valid ? Violet : C(0x85759c) : Ink;
                sentence.style.fontSize = text.Length > 70 ? 21 : text.Length > 43 ? 24 : 26;
                foreach (var element in writing)
                {
                    if (element == null) continue;
                    element.languageDirection = latin ? LanguageDirection.LTR : LanguageDirection.RTL;
                    element.style.unityTextAlign = latin ? TextAnchor.MiddleLeft : TextAnchor.MiddleRight;
                }
            }
            UpdateSentence = Sentence;
            field.RegisterCallback<FocusInEvent>(_ => Edit(true));
            field.RegisterCallback<FocusOutEvent>(_ => Edit(false));
            Edit(false);
            field.RegisterCallback<KeyDownEvent>(e =>
            {
                if (e.keyCode != KeyCode.Return && e.keyCode != KeyCode.KeypadEnter) return;
                e.StopImmediatePropagation();
                field.Blur();
            }, TrickleDown.TrickleDown);
            field.RegisterValueChangedCallback(e =>
            {
                variant = 0;
                Describe?.Invoke(e.newValue, variant);
            });
            var keys = Make(input, "Prompt keyboard");
            Pos(keys, 1, 4, 65, 104);
            IconAt(keys, Icon.Keys, 34, 53, 44, Violet);
            kit.Tap(keys, () => Keyboard?.Invoke());

            status = kit.Text(sheet, "", 297, 299, 550, 45, 24, Teal);
            for (int i = 0; i < ideas.Length; i++)
            {
                var row = Box(sheet, 30, 329 + i * 64, 534, 56, C(0xeee4ff), 23);
                IconAt(row, Icon.Spark, 500, 28, 23, Violet);
                ideas[i] = kit.Text(row, "", 248, 27, 461, 55, 24, C(0x49366f));
                var label = ideas[i];
                row.name = "Idea " + i;
                kit.Tap(row, () => Propose(label.text));
            }

            var more = Make(sheet, "More ideas");
            Pos(more, 189, 517, 216, 57);
            kit.Text(more, Hebrew.More, 127, 28, 173, 54, 23, Teal);
            IconAt(more, Icon.Dice, 29, 28, 34, Teal);
            kit.Tap(more, () =>
            {
                firstIdea = (firstIdea + ideas.Length) % Hebrew.Ideas.Length;
                Examples();
            });
            save = kit.Button(sheet, "Use design", 387, 610, 329, 82, Hebrew.Choose, Sun,
                () => { if (Preview.Valid) Keep?.Invoke(Preview); }, 32, Icon.Check);
            reroll = kit.Button(sheet, "Variant", 117, 610, 174, 78, Hebrew.Other, Violet,
                () => Describe?.Invoke(field.value, ++variant), 25);
            carousel = Make(root, "My album");
            Pos(carousel, 0, 0, 531, 115);
            tools = Make(root, "Design tools");
            Pos(tools, 0, 0, 488, 83);
            draw = kit.Button(tools, "Draw antennae", 334, 41, 278, 70, Hebrew.Sketch, Violet, Draw, 28, Icon.Antennae);
            reverse = kit.Button(tools, "Turn design", 334, 41, 210, 70, Hebrew.Turn, Violet, () =>
            {
                turnBack = !turnBack;
                Spin = turnBack ? 164 : 13;
            }, 28, Icon.Right);
            Show(reverse, false);
            kit.Button(tools, "Try jump", 96, 41, 175, 70, Hebrew.TryJump, Teal, Jump, 26, Icon.Jump);
            sketch = new SketchPad(kit, root, (candidate, tails) =>
            {
                Preview = candidate;
                turnBack = tails;
                Spin = tails ? 164 : 13;
                if (tails) Jump();
            }, Finish);
            Show(root, false);
        }

        public void Turn(float delta) => Spin += delta;

        public void Jump()
        {
            field.Blur();
            JumpTick = .01f;
        }

        public bool Advance(float dt)
        {
            if (JumpTick <= 0) return false;
            JumpTick += Rules.Rate * dt;
            if (JumpTick < Rules.JumpTicks) return false;
            JumpTick = 0;
            return true;
        }

        void Draw()
        {
            field.Blur();
            Drawing = true;
            restore = Preview;
            restoreSpin = Spin;
            Show(sheet, false);
            Show(carousel, false);
            Show(draw, false);
            Show(reverse, true);
            sketch.Open(Preview.Valid ? Preview : basis);
        }

        public void CancelSketch() => sketch.Exit(false);

        void Finish(bool apply)
        {
            Drawing = false;
            Show(sheet, true);
            Show(carousel, hasAlbum);
            Show(draw, true);
            Show(reverse, false);
            JumpTick = 0;
            if (apply && Preview.Valid)
            {
                // Subsequent typed changes start from the drawing, just as
                // they do when the child selects a design from the album.
                var angle = Spin;
                Clear(Preview, true);
                Spin = angle;
            }
            else
            {
                Preview = restore;
                Spin = restoreSpin;
            }
        }

        void Examples()
        {
            for (int i = 0; i < ideas.Length; i++)
                Set(ideas[i], Hebrew.Ideas[(firstIdea + i) % Hebrew.Ideas.Length]);
        }

        public void Open(IReadOnlyList<Design> designs, IReadOnlyList<Texture2D> portraits, Design start)
        {
            Clear();
            Examples();
            RefreshAlbum(designs, portraits, start);
        }

        public void RefreshAlbum(IReadOnlyList<Design> designs, IReadOnlyList<Texture2D> portraits, Design start)
        {
            basis = start;
            hasAlbum = designs.Count > 0;
            carousel.Clear();
            Show(carousel, hasAlbum);
            if (!hasAlbum) return;
            var caption = kit.Text(carousel, Hebrew.Recent, 352, 6, 329, 44, 25, Pearl);
            Outline(caption, 2, Ink);
            kit.Button(carousel, "Delete from album", 99, 5, 154, 56, Hebrew.Erase, Red,
                () => { field.Blur(); ManageAlbum?.Invoke(); }, 24, Icon.Trash);
            for (int i = 0; i < designs.Count; i++)
            {
                var item = designs[i];
                float x = 265 + (designs.Count * .5f - .5f - i) * 86;
                var slot = Plate(carousel, "Saved " + i, x, 81, 74, 74,
                    C(item.coat == 0 ? 0x6543c5 : item.coat), 37, 3);
                var portrait = Box(slot, 5, 5, 64, 64, Color.clear, 32);
                portrait.style.backgroundImage = portraits[i];
                kit.Tap(slot, () => Clear(item));
            }
        }

        public void Clear(Design saved = default, bool fromPad = false)
        {
            field.Blur();
            painted = fromPad;
            JumpTick = 0;
            Original = saved;
            Set(heading, saved.Valid ? Hebrew.Change : Hebrew.Describe);
            field.textEdition.placeholder = saved.Valid ? Hebrew.ChangeHint : Hebrew.Prompt;
            field.SetValueWithoutNotify("");
            variant = 0;
            Present(saved, saved.Valid);
        }

        public void Propose(string description, bool fromKeyboard = false)
        {
            if (!fromKeyboard && Original.Valid)
                Clear();
            field.Blur();
            variant = 0;
            field.SetValueWithoutNotify(description);
            Describe?.Invoke(description, 0);
        }

        public void Present(Design d, bool named)
        {
            UpdateSentence();
            bool empty = string.IsNullOrWhiteSpace(field.value);
            if (Original.Valid && empty)
            {
                d = Original;
                named = true;
            }
            Preview = d;
            Spin = 0;
            Set(status, d.Valid && !named ? Hebrew.DefaultLook + Hebrew.OutfitName(d.body) :
                empty || d.Valid ? Hebrew.TryOne : Hebrew.NoMatch);
            status.style.color = !empty && !d.Valid ? C(0xb94343) : Teal;
            save.SetEnabled(d.Valid);
            reroll.SetEnabled(d.Valid && !empty);
        }

        public void Layout(float w, float h)
        {
            Pos(pad, 0, 0, w * .47f, h);
            Center(sheet, .736f * w, h * .495f, 594, 676);
            float fit = Mathf.Min((.51f * w - 15) / 594f, (h - 61) / 676f);
            Scale(sheet, Mathf.Min(1, fit));
            Center(sketch.sheet, .736f * w, h * .495f, 594, 676);
            Scale(sketch.sheet, Mathf.Min(1, fit));
            Center(tools, .253f * w, 62, 488, 83);
            Scale(tools, Mathf.Min(1, .47f * w / 488f));
            Center(carousel, .253f * w, h - 84, 531, 115);
            Scale(carousel, Mathf.Min(1, .47f * w / 531f));
        }
    }
}
