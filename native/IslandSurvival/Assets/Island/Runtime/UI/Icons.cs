using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;

namespace Island.UI
{
    public enum Icon
    {
        Coin, Heart, EmptyHeart, Star, Diamond, Left, Right, Play, Pause, Close,
        Camera, Shop, Fox, Shirt, Speaker, Mute, Person, Robot, Home, Check,
        Sword, Hammer, Lock, Spark, Keys, Target, Leaf, Jump, Sprint, Wand, Grid, Dice, Bow, Rifle, Bazooka, Antennae, Trash,
        // The maze: five treasures, the push, turning the spare, and the mark of a maze world.
        Gem, Crown, Ring, Goblet, Pearl, Push, Turn, Maze
    }

    // Vector art uses the same 100 by 100 view box for every target.
    public sealed class Stamp : VisualElement
    {
        public Icon kind;
        readonly Color ink;
        Painter2D pen;
        float scale;
        public Stamp(Icon kind, Color ink = default)
        {
            this.kind = kind;
            this.ink = ink == default ? Color.white : ink;
            pickingMode = PickingMode.Ignore;
            generateVisualContent += Draw;
        }

        public static Icon WeaponIcon(Gear gear) => gear switch
        {
            Gear.Sword => Icon.Sword,
            Gear.Hammer => Icon.Hammer,
            Gear.Bow => Icon.Bow,
            Gear.Wand => Icon.Wand,
            Gear.Rifle => Icon.Rifle,
            Gear.Bazooka => Icon.Bazooka,
            _ => throw new System.ArgumentOutOfRangeException(nameof(gear))
        };

        public static Icon LootIcon(Loot loot) => loot switch
        {
            Loot.Gem => Icon.Gem,
            Loot.Crown => Icon.Crown,
            Loot.Ring => Icon.Ring,
            Loot.Goblet => Icon.Goblet,
            Loot.Pearl => Icon.Pearl,
            _ => throw new System.ArgumentOutOfRangeException(nameof(loot))
        };

        public void Change(Icon icon)
        {
            if (kind == icon)
                return;
            kind = icon;
            MarkDirtyRepaint();
        }

        Vector2 P(float x, float y) => new Vector2(x * scale, y * scale);
        void Begin(float x, float y) { pen.BeginPath(); pen.MoveTo(P(x, y)); }
        void Line(float x, float y) => pen.LineTo(P(x, y));
        void Curve(float x, float y, float a, float b, float x2, float y2) =>
            pen.BezierCurveTo(P(x, y), P(a, b), P(x2, y2));
        void Fill(Color color)
        {
            pen.ClosePath();
            pen.fillColor = color;
            pen.Fill();
        }
        void Stroke(Color color, float width)
        {
            pen.strokeColor = color;
            pen.lineWidth = width * scale;
            pen.Stroke();
        }
        void Disc(float x, float y, float r, Color color)
        {
            pen.BeginPath();
            pen.Arc(P(x, y), r * scale, 0, 360);
            Fill(color);
        }
        void Block(float x, float y, float width, float height, float radius, Color color)
        {
            float a = x + width, b = y + height;
            Begin(x + radius, y);
            Line(a - radius, y);
            pen.ArcTo(P(a, y), P(a, b), radius * scale);
            Line(a, b - radius);
            pen.ArcTo(P(a, b), P(x, b), radius * scale);
            Line(x + radius, b);
            pen.ArcTo(P(x, b), P(x, y), radius * scale);
            Line(x, y + radius);
            pen.ArcTo(P(x, y), P(a, y), radius * scale);
            Fill(color);
        }
        void Shine(float x, float y, float r, Color color)
        {
            Begin(x, y - r);
            float a = r * .25f, b = r * .45f;
            Curve(x + a, y - b, x + b, y - a, x + r, y);
            Curve(x + b, y + a, x + a, y + b, x, y + r);
            Curve(x - a, y + b, x - b, y + a, x - r, y);
            Curve(x - b, y - a, x - a, y - b, x, y - r);
            Fill(color);
        }
        void Heart(float offset, Color fill, float edge)
        {
            Begin(50, 24 + offset);
            Curve(31, -1 + offset, 5, 14 + offset, 7, 37 + offset);
            Curve(8, 58 + offset, 34, 77 + offset, 50, 88 + offset);
            Curve(66, 77 + offset, 92, 58 + offset, 93, 37 + offset);
            Curve(95, 14 + offset, 69, -1 + offset, 50, 24 + offset);
            Fill(fill);
            if (edge > 0)
                Stroke(C(0xfff8cb), edge);
        }
        void Draw(MeshGenerationContext context)
        {
            scale = contentRect.width / 100;
            if (scale <= 0)
                return;
            pen = context.painter2D;
            pen.lineCap = LineCap.Round;
            pen.lineJoin = LineJoin.Round;
            Color cream = C(0xfff4cb), navy = C(0x123852), gold = C(0xffbc24);
            switch (kind)
            {
                // The five treasures match their models and differ by outline and colour,
                // so each one still reads on the small map.
                case Icon.Gem:
                    Begin(26, 14); Line(74, 14); Line(95, 39); Line(50, 93); Line(5, 39); Fill(C(0xb3134f));
                    Stroke(cream, 6);
                    Begin(26, 14); Line(36, 39); Line(5, 39); Fill(C(0xffa3c4));
                    Begin(26, 14); Line(74, 14); Line(64, 39); Line(36, 39); Fill(C(0xff7aa8));
                    Begin(74, 14); Line(95, 39); Line(64, 39); Fill(C(0xff4f8d));
                    Begin(5, 39); Line(36, 39); Line(50, 93); Fill(C(0xff4f8d));
                    Begin(36, 39); Line(64, 39); Line(50, 93); Fill(C(0xe0286a));
                    Shine(28, 26, 9, Color.white);
                    break;
                case Icon.Crown:
                    Begin(13, 86); Line(7, 26); Line(18, 52); Line(28, 20); Line(39, 46); Line(50, 10);
                    Line(61, 46); Line(72, 20); Line(82, 52); Line(93, 26); Line(87, 86);
                    Fill(gold);
                    Stroke(C(0x9c5a07), 4);
                    Block(12, 64, 76, 22, 6, C(0xf08c12));
                    Begin(17, 63); Line(83, 63); Stroke(C(0xfff0a0), 3);
                    for (int i = 0; i < 5; i++)
                        Disc(7 + 21.5f * i, i == 2 ? 9 : i % 2 == 0 ? 24 : 18, 6, i % 2 == 0 ? C(0xff3f7f) : C(0x33c6ff));
                    Disc(29, 75, 6, C(0xff3f7f));
                    Disc(50, 75, 7, C(0x33c6ff));
                    Disc(71, 75, 6, C(0x64e08a));
                    break;
                case Icon.Ring:
                    pen.BeginPath(); pen.Arc(P(50, 64), 27 * scale, 0, 360); Stroke(C(0x9c5a07), 17);
                    pen.BeginPath(); pen.Arc(P(50, 64), 27 * scale, 0, 360); Stroke(gold, 10);
                    pen.BeginPath(); pen.Arc(P(50, 64), 27 * scale, 200, 285); Stroke(C(0xfff0a0), 3.5f);
                    Block(38, 31, 24, 10, 3, C(0xe98a0c));
                    Begin(38, 7); Line(62, 7); Line(74, 20); Line(50, 40); Line(26, 20); Fill(C(0x1763c9));
                    Stroke(cream, 5);
                    Begin(38, 7); Line(62, 7); Line(74, 20); Line(26, 20); Fill(C(0x7fd0ff));
                    Begin(26, 20); Line(74, 20); Line(50, 40); Fill(C(0x1f8dff));
                    Shine(39, 13, 5, Color.white);
                    break;
                case Icon.Goblet:
                    Block(44, 54, 12, 30, 4, C(0xe98a0c));
                    Disc(50, 68, 7, gold);
                    Begin(22, 94); Curve(24, 78, 76, 78, 78, 94); Fill(gold);
                    Stroke(C(0x9c5a07), 4);
                    Begin(14, 13); Line(86, 13); Curve(86, 46, 70, 60, 50, 60); Curve(30, 60, 14, 46, 14, 13);
                    Fill(gold);
                    Stroke(C(0x9c5a07), 4);
                    Block(10, 8, 80, 11, 5, C(0xfff0a0));
                    Disc(31, 33, 5, C(0x33c6ff));
                    Disc(50, 38, 6, C(0xff3f7f));
                    Disc(69, 33, 5, C(0x33c6ff));
                    Begin(23, 24); Curve(23, 36, 29, 46, 37, 52); Stroke(C(0xfff0a0), 4);
                    break;
                case Icon.Pearl:
                    Begin(50, 96); Line(6, 70); Curve(2, 34, 98, 34, 94, 70); Fill(C(0x925bd6));
                    Stroke(C(0x5b2f97), 4);
                    for (int i = 0; i < 5; i++)
                    {
                        Begin(50, 92);
                        Line(14 + 18 * i, i == 2 ? 44 : i % 4 == 0 ? 60 : 48);
                        Stroke(C(0xc79af0), 4);
                    }
                    Disc(51, 48, 25, C(0xc9b3de));
                    Disc(49, 46, 23, C(0xfff3fa));
                    Disc(41, 38, 7, Color.white);
                    break;
                // The push: a bold arrow shoving a row of three tiles.
                case Icon.Push:
                    for (int i = 0; i < 3; i++)
                        Block(37 + 21 * i, 40, 19, 19, 4, ink);
                    Begin(4, 50); Line(18, 50); Stroke(ink, 13);
                    Begin(13, 33); Line(31, 50); Line(13, 67); Fill(ink);
                    Stroke(ink, 6);
                    break;
                case Icon.Turn:
                    pen.BeginPath(); pen.Arc(P(50, 54), 31 * scale, -100, 175); Stroke(ink, 13);
                    Begin(5, 58); Line(33, 56); Line(18, 35); Fill(ink);
                    Stroke(ink, 5);
                    break;
                case Icon.Maze:
                    Begin(30, 10); Line(90, 10); Line(90, 70); Stroke(ink, 9);
                    Begin(10, 10); Line(10, 90); Line(90, 90); Stroke(ink, 9);
                    Begin(30, 10); Line(30, 50); Stroke(ink, 9);
                    Begin(10, 70); Line(50, 70); Line(50, 50); Stroke(ink, 9);
                    Begin(50, 30); Line(70, 30); Line(70, 90); Stroke(ink, 9);
                    break;
                case Icon.Trash:
                    Block(35, 6, 30, 18, 7, ink);
                    Block(10, 19, 80, 11, 5, ink);
                    Begin(21, 40); Line(26, 87); Line(74, 87); Line(79, 40); Stroke(ink, 9);
                    Begin(40, 46); Line(42, 71); Stroke(ink, 7);
                    Begin(60, 46); Line(58, 71); Stroke(ink, 7);
                    break;
                case Icon.Grid:
                    for (int i = 0; i < 4; i++)
                        Block(8 + 46 * (i % 2), 8 + 46 * (i / 2), 38, 38, 10, ink);
                    break;
                case Icon.Dice:
                    Block(7, 7, 86, 86, 20, ink);
                    for (int i = 0; i < 4; i++)
                        Disc(28 + 44 * (i % 2), 28 + 44 * (i / 2), 8, navy);
                    Disc(50, 50, 8, navy);
                    break;
                case Icon.Bow:
                    Begin(9, 24); Line(24, 76); Line(76, 91); Stroke(navy, 3);
                    Begin(9, 24); Curve(52, 17, 83, 48, 76, 91); Stroke(C(0x83442e), 13);
                    Begin(9, 22); Curve(52, 15, 85, 48, 78, 91); Stroke(gold, 7);
                    Begin(14, 86); Line(84, 16); Stroke(navy, 7);
                    Begin(13, 84); Line(84, 14); Stroke(C(0x6be9ea), 3);
                    Begin(61, 14); Line(94, 6); Line(86, 39); Line(76, 24); Fill(C(0xdc4962));
                    Begin(9, 72); Line(26, 89); Stroke(C(0xee6733), 7);
                    break;
                case Icon.Rifle:
                    Block(52, 33, 42, 17, 5, navy);
                    Block(82, 29, 13, 25, 5, C(0xff792b));
                    Block(18, 29, 50, 29, 7, C(0x0e989f));
                    Block(13, 41, 26, 34, 8, C(0x184668));
                    Block(7, 68, 33, 12, 5, C(0xf36641));
                    Block(46, 55, 14, 17, 4, gold);
                    Block(28, 15, 29, 11, 4, navy);
                    Block(45, 12, 14, 17, 4, C(0x70def0));
                    Begin(24, 36); Line(61, 36); Stroke(C(0x83ffdd), 5);
                    Disc(54, 46, 6, cream);
                    break;
                case Icon.Bazooka:
                    Begin(23, 24); Line(23, 76); Stroke(navy, 17);
                    Block(13, 30, 71, 36, 10, C(0x884bc3));
                    Block(14, 35, 68, 10, 5, C(0xd296fc));
                    Block(13, 23, 15, 53, 5, C(0x614187));
                    Block(69, 23, 19, 51, 6, gold);
                    Block(84, 29, 9, 39, 4, navy);
                    Block(43, 62, 17, 24, 5, C(0x342e67));
                    Shine(48, 48, 15, cream);
                    break;
                case Icon.Antennae:
                    Begin(40, 78); Curve(38, 19, 10, 16, 12, 35); Stroke(ink, 7);
                    Begin(60, 78); Curve(62, 19, 90, 16, 88, 35); Stroke(ink, 7);
                    Disc(12, 35, 10, gold); Disc(88, 35, 10, gold);
                    Begin(22, 86); Curve(27, 68, 73, 68, 78, 86); Stroke(ink, 8);
                    break;
                case Icon.Wand:
                    Begin(10, 90); Line(61, 39); Stroke(C(0x3c2469), 16);
                    Begin(10, 88); Line(61, 37); Stroke(cream, 12);
                    Begin(15, 83); Line(38, 60); Stroke(C(0x49deee), 12);
                    Shine(66, 30, 32, gold);
                    Shine(66, 30, 21, C(0xfff6ab));
                    Shine(21, 25, 13, ink);
                    Shine(77, 74, 11, ink);
                    break;
                case Icon.Coin:
                    Disc(50, 54, 46, C(0x934113));
                    Disc(50, 49, 46, C(0xfff2ae));
                    Disc(50, 49, 42, C(0xe9820c));
                    Disc(50, 47, 38, C(0xffc216));
                    Disc(50, 48, 32, C(0xf69b0b));
                    Shine(50, 52, 34, C(0xc87100));
                    Shine(50, 47, 34, C(0xffee80));
                    Begin(19, 32);
                    Curve(22, 25, 28, 18, 36, 16);
                    Stroke(Color.white, 5);
                    break;
                case Icon.Heart:
                case Icon.EmptyHeart:
                    Heart(6, C(0x6a2a27), 0);
                    Heart(0, kind == Icon.Heart ? C(0xed292a) : C(0x765e5a), 5);
                    if (kind == Icon.EmptyHeart)
                        break;
                    Begin(14, 37);
                    Curve(16, 14, 34, 12, 50, 30);
                    Curve(61, 18, 83, 15, 86, 36);
                    Curve(71, 62, 38, 57, 14, 37);
                    Fill(C(0xff5748));
                    Begin(21, 34);
                    Curve(21, 29, 25, 24, 31, 24);
                    Stroke(C(0xffeadf), 6);
                    break;
                case Icon.Star:
                    Shine(50, 56, 46, C(0xc46116));
                    Shine(50, 49, 46, ink);
                    break;
                case Icon.Spark:
                    Shine(50, 50, 50, ink);
                    break;
                case Icon.Diamond:
                    Begin(50, 2);
                    Line(85, 47);
                    Line(50, 98);
                    Line(15, 47);
                    Fill(C(0x2166df));
                    Stroke(Color.white, 5);
                    Begin(50, 2);
                    Line(50, 49);
                    Line(15, 47);
                    Fill(C(0xbaffff));
                    Begin(50, 2);
                    Line(85, 47);
                    Line(50, 49);
                    Fill(C(0x39ecff));
                    Begin(50, 49);
                    Line(50, 98);
                    Line(15, 47);
                    Fill(C(0x1098fc));
                    break;
                case Icon.Pause:
                    Block(19, 13, 22, 74, 9, ink);
                    Block(59, 13, 22, 74, 9, ink);
                    break;
                case Icon.Jump:
                    Block(17, 81, 66, 11, 5, gold);
                    Begin(50, 62);
                    Line(50, 16);
                    Stroke(ink, 17);
                    Begin(18, 45);
                    Line(50, 13);
                    Line(82, 45);
                    Stroke(ink, 16);
                    break;
                case Icon.Sprint:
                    for (int i = 0; i < 2; i++)
                    {
                        Begin(18, 43 + 36 * i);
                        Line(50, 17 + 36 * i);
                        Line(82, 43 + 36 * i);
                        Stroke(ink, 16);
                    }
                    break;
                case Icon.Close:
                    Begin(22, 22);
                    Line(78, 78);
                    Stroke(ink, 15);
                    Begin(78, 22);
                    Line(22, 78);
                    Stroke(ink, 15);
                    break;
                case Icon.Left:
                case Icon.Right:
                    float d = kind == Icon.Left ? 1 : -1;
                    Begin(50 + 15 * d, 18);
                    Line(50 - 16 * d, 50);
                    Line(50 + 15 * d, 82);
                    Stroke(ink, 17);
                    break;
                case Icon.Play:
                    Begin(22, 16);
                    Curve(22, 8, 29, 6, 37, 11);
                    Line(85, 42);
                    Curve(93, 47, 93, 53, 85, 58);
                    Line(37, 89);
                    Curve(29, 94, 22, 92, 22, 84);
                    Fill(ink);
                    break;
                case Icon.Speaker:
                case Icon.Mute:
                    Begin(7, 35);
                    Line(25, 35);
                    Line(50, 14);
                    Line(50, 86);
                    Line(25, 65);
                    Line(7, 65);
                    Fill(ink);
                    Stroke(ink, 6);
                    if (kind == Icon.Mute)
                    {
                        Begin(66, 35);
                        Line(91, 65);
                        Stroke(ink, 9);
                        Begin(91, 35);
                        Line(66, 65);
                        Stroke(ink, 9);
                    }
                    else
                    {
                        Begin(67, 34);
                        Curve(76, 42, 76, 58, 67, 66);
                        Stroke(ink, 8);
                        Begin(79, 19);
                        Curve(98, 34, 98, 66, 79, 81);
                        Stroke(ink, 8);
                    }
                    break;
                case Icon.Camera:
                    Block(5, 26, 90, 60, 12, ink);
                    Block(28, 14, 42, 23, 8, ink);
                    Disc(50, 56, 23, navy);
                    Disc(50, 56, 15, C(0x49d6dd));
                    Disc(44, 49, 5, Color.white);
                    Disc(81, 39, 5, navy);
                    break;
                case Icon.Shop:
                    Block(12, 32, 76, 58, 7, cream);
                    Block(22, 53, 23, 38, 4, C(0x8d4434));
                    Block(53, 54, 24, 21, 4, C(0x43c4dc));
                    Block(48, 74, 32, 7, 3, C(0xd48938));
                    for (int i = 0; i < 5; i++)
                    {
                        float x = 6 + i * 17.6f, y = 15 + i * 14;
                        Begin(y, 14);
                        Line(y + 14, 14);
                        Line(x + 17.6f, 38);
                        Curve(x + 17, 50, x + 1, 50, x, 38);
                        Fill(i % 2 == 0 ? C(0xf85032) : C(0xffdb64));
                    }
                    Block(12, 9, 76, 8, 4, C(0xffb833));
                    break;
                case Icon.Shirt:
                    Begin(35, 12);
                    Curve(36, 31, 64, 31, 65, 12);
                    Line(93, 26);
                    Line(83, 48);
                    Line(73, 43);
                    Line(73, 88);
                    Line(27, 88);
                    Line(27, 43);
                    Line(17, 48);
                    Line(7, 26);
                    Fill(ink);
                    Shine(50, 54, 19, gold);
                    break;
                case Icon.Robot:
                    Begin(50, 16);
                    Line(50, 35);
                    Stroke(cream, 6);
                    Disc(50, 14, 8, gold);
                    Block(2, 46, 96, 22, 8, C(0x69d4df));
                    Block(10, 26, 80, 62, 17, cream);
                    Block(17, 35, 66, 40, 12, navy);
                    Disc(35, 54, 7, C(0x7bfdf0));
                    Disc(65, 54, 7, C(0x7bfdf0));
                    break;
                case Icon.Person:
                    Disc(50, 33, 23, ink);
                    Begin(13, 86);
                    Curve(15, 46, 85, 46, 87, 86);
                    Fill(ink);
                    break;
                case Icon.Home:
                    Block(19, 39, 62, 50, 6, ink);
                    Begin(9, 48);
                    Line(50, 12);
                    Line(91, 48);
                    Stroke(ink, 13);
                    Block(40, 58, 20, 32, 3, navy);
                    break;
                case Icon.Check:
                    Begin(12, 49);
                    Line(39, 76);
                    Line(86, 22);
                    Stroke(ink, 15);
                    break;
                case Icon.Hammer:
                    Begin(23, 83);
                    Line(62, 32);
                    Stroke(C(0x934226), 16);
                    Begin(21, 81);
                    Line(60, 30);
                    Stroke(C(0xf7b04e), 9);
                    Begin(36, 7);
                    Line(92, 48);
                    Line(73, 73);
                    Line(17, 32);
                    Fill(C(0x8765d7));
                    Stroke(C(0x522b8d), 4);
                    Begin(46, 16);
                    Line(28, 39);
                    Stroke(gold, 8);
                    Begin(82, 43);
                    Line(65, 66);
                    Stroke(gold, 8);
                    break;
                case Icon.Sword:
                    Begin(17, 83);
                    Line(50, 50);
                    Stroke(C(0x965431), 13);
                    Begin(33, 57);
                    Line(74, 12);
                    Line(92, 8);
                    Line(88, 29);
                    Line(45, 69);
                    Fill(C(0xb6f6ff));
                    Stroke(C(0x4895ba), 4);
                    Begin(21, 47);
                    Line(54, 80);
                    Stroke(gold, 10);
                    break;
                case Icon.Fox:
                    Begin(9, 14);
                    Line(40, 31);
                    Line(60, 31);
                    Line(91, 14);
                    Line(87, 62);
                    Line(50, 94);
                    Line(13, 62);
                    Fill(C(0xf47727));
                    Begin(10, 48);
                    Line(50, 71);
                    Line(90, 48);
                    Line(87, 67);
                    Line(50, 94);
                    Line(13, 67);
                    Fill(cream);
                    Disc(33, 52, 5, navy);
                    Disc(67, 52, 5, navy);
                    Disc(50, 70, 7, navy);
                    break;
                case Icon.Lock:
                    Begin(28, 44);
                    Line(28, 32);
                    Curve(28, 2, 72, 2, 72, 32);
                    Line(72, 44);
                    Stroke(ink, 11);
                    Block(14, 40, 72, 51, 10, ink);
                    Disc(50, 60, 8, cream);
                    Block(46, 60, 8, 18, 3, cream);
                    break;
                case Icon.Keys:
                    Block(4, 15, 92, 70, 9, ink);
                    for (int i = 0; i < 5; i++)
                        for (int j = 0; j < 2; j++)
                            Block(13 + i * 16, 26 + j * 17, 11, 10, 2, cream);
                    Block(24, 62, 52, 11, 3, cream);
                    break;
                case Icon.Target:
                    Begin(50, 4);
                    Line(88, 91);
                    Line(50, 74);
                    Line(12, 91);
                    Fill(ink);
                    Stroke(navy, 6);
                    break;
                case Icon.Leaf:
                    Begin(8, 91);
                    Curve(14, 45, 24, 16, 94, 9);
                    Curve(95, 74, 55, 85, 8, 91);
                    Fill(ink);
                    Begin(10, 90);
                    Curve(34, 60, 52, 48, 70, 37);
                    Stroke(C(0xe3ee62), 6);
                    break;
            }
            pen = null;
        }
    }
}
