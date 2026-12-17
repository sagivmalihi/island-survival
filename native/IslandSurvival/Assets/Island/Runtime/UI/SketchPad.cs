using System;
using System.Collections.Generic;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    // Only the first finger owns the stroke. A second can spin the 3D model
    // or preview a jump without interrupting the line.
    internal sealed class SketchPad
    {
        public readonly VisualElement sheet;
        readonly VisualElement canvas, erase, undo;
        readonly VisualElement[] counts = new VisualElement[Sketch.MaxTails + 1];
        readonly VisualElement[] lights = new VisualElement[3];
        readonly List<Point> stroke = new List<Point>(256);
        readonly List<Design> history = new List<Design>();
        readonly Action<Design, bool> preview;
        readonly Action<bool> finish;
        Design draft, before;
        const float X = 270, Y = 195, Root = 32, Wide = 211, Tall = 171;
        static readonly Color Purple = C(0x7345c7), Paper = C(0x26305c), Lilac = C(0xefe7ff);
        int pointer = -1, side;

        public SketchPad(Kit kit, VisualElement parent, Action<Design, bool> preview, Action<bool> finish)
        {
            this.preview = preview;
            this.finish = finish;
            sheet = Plate(parent, "Sketch", 0, 0, 594, 676, Cream, 52, 6);
            var title = Plate(sheet, "Sketch title", 290, 32, 354, 81, Purple, 43, 4);
            IconAt(title, Icon.Antennae, 52, 40, 52, Pearl);
            var name = kit.Text(title, Hebrew.Sketch, 203, 39, 254, 71, 35, Pearl);
            Outline(name, 1.6f, C(0x34165b));
            kit.Round(sheet, "Cancel sketch", 539, 45, 62, Icon.Close, Red, () => Exit(false), .48f);
            kit.Text(sheet, Hebrew.StrokeHint, 297, 103, 552, 48, 26, Ink);
            canvas = Box(sheet, 27, 132, 540, 224, Paper, 28, "Ink");
            canvas.pickingMode = PickingMode.Position;
            canvas.generateVisualContent += Paint;
            canvas.RegisterCallback<PointerDownEvent>(e =>
            {
                if (pointer >= 0 || e.button != 0) return;
                pointer = e.pointerId;
                canvas.CapturePointer(pointer);
                stroke.Clear();
                stroke.Add(default);
                side = e.localPosition.x < X ? -1 : 1;
                before = draft;
                Append(e.localPosition);
            });
            canvas.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (e.pointerId == pointer) Append(e.localPosition);
            });
            canvas.RegisterCallback<PointerUpEvent>(e =>
            {
                if (e.pointerId != pointer) return;
                Append(e.localPosition);
                Stop(true);
            });
            canvas.RegisterCallback<PointerCancelEvent>(e => { if (e.pointerId == pointer) Stop(false); });
            canvas.RegisterCallback<PointerCaptureOutEvent>(e => { if (e.pointerId == pointer) Stop(false); });

            undo = kit.Button(sheet, "Undo stroke", 114, 396, 166, 58, Hebrew.Undo, Teal, Undo, 24);
            erase = kit.Button(sheet, "Erase stroke", 297, 396, 165, 58, Hebrew.ClearInk, Red, () => ChangeLine(null), 24);
            kit.Button(sheet, "Curl example", 480, 396, 166, 58, Hebrew.Example, Purple,
                () => ChangeLine(Sketch.Curl), 24, Icon.Spark);

            kit.Text(sheet, Hebrew.Tails, 496, 465, 139, 55, 26, Ink);
            for (int i = 0; i < counts.Length; i++)
            {
                int number = i;
                counts[i] = Choice(kit, "Tails " + number, 59 + 65 * i, 465, 57, Hebrew.Number(i), () =>
                {
                    Stop(false);
                    var d = draft;
                    d.tailCount = number;
                    if (number == 0) d.tailLight = TailLight.Off;
                    else if (draft.tailCount == 0) d.tailLight = TailLight.All;
                    Update(d, true);
                });
            }

            kit.Text(sheet, Hebrew.JumpLight, 497, 534, 155, 59, 22, Ink);
            string[] labels = { Hebrew.Unlit, Hebrew.Middle, Hebrew.All };
            for (int i = 0; i < lights.Length; i++)
            {
                int mode = i;
                lights[i] = Choice(kit, "Lights " + i, 91 + 131 * i, 534, 124, labels[i], () =>
                {
                    Stop(false);
                    var d = draft;
                    d.tailLight = (TailLight)mode;
                    if (mode != 0 && d.tailCount == 0) d.tailCount = 3;
                    Update(d, true);
                });
            }

            kit.Button(sheet, "Apply sketch", 297, 617, 384, 75, Hebrew.ApplySketch, Sun,
                () => Exit(true), 31, Icon.Check);
            Show(sheet, false);
        }

        VisualElement Choice(Kit kit, string name, float x, float y, float w, string label, Action press)
        {
            var pad = Box(sheet, x - w * .5f, y - 28, w, 56, Lilac, 28, name);
            kit.Text(pad, label, w * .5f, 27, w - 4, 54, w > 80 ? 22 : 27, Ink);
            kit.Tap(pad, press);
            return pad;
        }

        void Refresh(bool tails)
        {
            static void Pick(VisualElement e, bool active)
            {
                e.style.backgroundColor = active ? Purple : Lilac;
                e.Q<Label>().style.color = active ? Pearl : Ink;
            }
            for (int i = 0; i < counts.Length; i++) Pick(counts[i], i == draft.tailCount);
            for (int i = 0; i < lights.Length; i++) Pick(lights[i], i == (int)draft.tailLight);
            erase.SetEnabled(draft.HasAntennae);
            undo.SetEnabled(history.Count > 0);
            canvas.MarkDirtyRepaint();
            preview(draft, tails);
        }

        public void Open(Design design)
        {
            draft = design;
            history.Clear();
            Show(sheet, true);
            Refresh(false);
        }

        public void Exit(bool apply)
        {
            Stop(apply);
            history.Clear();
            Show(sheet, false);
            finish(apply);
        }

        void AddUndo(Design prior)
        {
            if (history.Count == 20) history.RemoveAt(0);
            history.Add(prior);
        }

        void Undo()
        {
            Stop(false);
            if (history.Count == 0) return;
            var d = history[history.Count - 1];
            history.RemoveAt(history.Count - 1);
            bool rear = d.tailCount != draft.tailCount || d.tailLight != draft.tailLight;
            draft = d;
            Refresh(rear);
        }

        void ChangeLine(string line)
        {
            Stop(false);
            var d = draft;
            d.antennae = line;
            Update(d, false);
        }

        void Update(Design d, bool tails)
        {
            if (!d.Equals(draft)) AddUndo(draft);
            draft = d;
            Refresh(tails);
        }

        void Append(Vector2 local)
        {
            var p = new Point(Mathf.Clamp01(((local.x - X) * side - Root) / Wide),
                Mathf.Clamp01((Y - local.y) / Tall));
            if ((p - stroke[stroke.Count - 1]).LengthSquared < .00024f) return;
            if (stroke.Count == 256)
            {
                // Thin a very long stroke rather than losing its final curl.
                for (int i = 1; i <= 127; i++) stroke[i] = stroke[i * 2];
                stroke.RemoveRange(128, 128);
            }
            stroke.Add(p);
            string line = Sketch.Trace(stroke);
            if (line == null || draft.antennae == line) return;
            draft.antennae = line;
            canvas.MarkDirtyRepaint();
            preview(draft, false);
        }

        void Stop(bool keep)
        {
            if (pointer < 0) return;
            int id = pointer;
            pointer = -1;
            if (canvas.HasPointerCapture(id)) canvas.ReleasePointer(id);
            if (keep && !draft.Equals(before)) AddUndo(before);
            if (!keep) draft = before;
            stroke.Clear();
            Refresh(false);
        }

        void Paint(MeshGenerationContext ctx)
        {
            var pen = ctx.painter2D;
            pen.lineCap = LineCap.Round;
            pen.lineJoin = LineJoin.Round;
            void Dot(float x, float y, float r, Color tint)
            {
                pen.fillColor = tint;
                pen.BeginPath();
                pen.Arc(new Vector2(x, y), r, 0, 360);
                pen.ClosePath();
                pen.Fill();
            }
            var faint = C(0x59648e);
            for (int i = -8; i <= 8; i++)
                for (int j = 1; j <= 6; j++) Dot(X + i * 29, Y - j * 29, 1.65f, faint);
            for (int sign = -1; sign <= 1; sign += 2)
            {
                float x = X + sign * Root;
                Vector2 At(int i)
                {
                    Point p = Sketch.Read(draft.HasAntennae ? draft.antennae : Sketch.Curl, i);
                    return new Vector2(x + sign * p.x * Wide, Y - p.z * Tall);
                }
                if (draft.HasAntennae)
                {
                    var ink = sign > 0 ? C(0xffcc64) : C(0x79f5df);
                    pen.strokeColor = ink;
                    pen.lineWidth = 7;
                    pen.BeginPath();
                    pen.MoveTo(At(0));
                    for (int i = 1; i <= Sketch.Samples; i++) pen.LineTo(At(i));
                    pen.Stroke();
                    Vector2 tip = At(Sketch.Samples);
                    Dot(tip.x, tip.y, 15, ink);
                    Dot(tip.x - 3, tip.y - 4, 6, Pearl);
                }
                else
                {
                    for (int i = 1; i <= Sketch.Samples; i++)
                    {
                        var p = At(i);
                        Dot(p.x, p.y, i == Sketch.Samples ? 9 : 3.6f, C(0xa5aed9));
                    }
                }
                Dot(x, Y, 21, C(0x83565f));
                Dot(x, Y, 14, C(0xffc32d));
                Dot(x, Y, 6, Cream);
            }
        }
    }
}
