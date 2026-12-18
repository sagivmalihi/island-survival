using System.Collections.Generic;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    public sealed partial class Dialogs
    {
        // Two groups of three: the islands where you fight, then the treasure mazes. Each row
        // opens with a ribbon on the right, where Hebrew reading begins, and the forest is the
        // first card after it.
        void Worlds()
        {
            const float w = 1226, card = 334, tall = 300, gap = 16, ribbon = 124, edge = 26;
            Window(Hebrew.PickWorld, w, 748);
            void Group(string title, Icon mark, Color accent, float y, bool maze)
            {
                var tag = Plate(window, maze ? "Mazes" : "Islands", w - edge - ribbon * .5f, y, ribbon, tall, accent, 30, 4);
                IconAt(tag, mark, ribbon * .5f, tall * .36f, 66, Pearl);
                var label = kit.Text(tag, title, ribbon * .5f, tall * .68f, ribbon - 14, 92, title.Length > 6 ? 28 : 34, Pearl);
                label.style.whiteSpace = WhiteSpace.Normal;
                Outline(label, 1.4f, Dye(accent, .6f));
                for (int i = 0; i < 3; i++)
                    Card((Realm)i, w - edge - ribbon - gap - card * .5f - i * (card + gap), y, maze, accent);
            }
            void Card(Realm realm, float x, float y, bool maze, Color accent)
            {
                var color = RealmColor(realm);
                var plate = Plate(window, (maze ? "Maze " : "World ") + realm, x, y, card, tall, color, 36, 4);
                if (maze)
                    Edge(plate.Q("Face"), 5, accent);
                var picture = Box(plate, 8, 8, card - 16, tall - 74, color, 30);
                // The maze pictures are made later. Until then a maze shows its island.
                var art = maze ? Resources.Load<Texture2D>("UI/Worlds/Maze" + realm) : null;
                if (!art)
                    art = Resources.Load<Texture2D>("UI/Worlds/" + realm);
                picture.style.backgroundImage = art;
                picture.style.backgroundSize = new BackgroundSize(BackgroundSizeType.Cover);
                var band = Box(plate, 6, tall - 82, card - 12, 74, color, 30);
                var title = kit.Text(band, maze ? Hebrew.MazeName(realm) : Hebrew.WorldName(realm), 179, 37, 234, 66, 34, Pearl);
                Outline(title, 1.7f, Ink);
                IconAt(band, Icon.Play, 38, 38, 32, Cream);
                if (maze)
                {
                    var badge = Box(plate, card - 78, 18, 60, 60, accent, 30, "Maze badge");
                    Edge(badge, 3, Cream);
                    IconAt(badge, Icon.Maze, 27, 27, 40, Pearl);
                }
                if (!kit.TouchUsed)
                {
                    var key = Box(plate, 22, 22, 44, 44, Ink, 15);
                    kit.Text(key, ((int)realm + (maze ? 4 : 1)).ToString(), 22, 21, 42, 41, 27, Cream, true, false);
                }
                kit.Tap(plate, () => (maze ? Hunt : Travel)?.Invoke(realm));
            }
            Group(Hebrew.Islands, Icon.Sword, Teal, 254, false);
            Group(Hebrew.Mazes, Icon.Maze, C(0x8053cb), 572, true);
        }

        void Loading()
        {
            panelWidth = 460;
            panelHeight = 112;
            window = Plate(root, "Travel", 0, 0, panelWidth, panelHeight, Teal, 56);
            var title = kit.Text(window, Hebrew.Loading, 253, 54, 352, 91, 41, Pearl);
            Outline(title, 1.5f, Ink);
            IconAt(window, Icon.Spark, 71, 51, 47, C(0xffde5e));
        }

        void Gallery(Character player)
        {
            Window(Hebrew.Cast, 1220, 667);
            for (int i = 0; i < (int)Outfit.Custom; i++)
            {
                var outfit = (Outfit)i;
                float x = 1100 - i % 6 * 196;
                float y = 221 + i / 6 * 222;
                bool locked = outfit == Outfit.Fox && !player.hasFox;
                var card = Plate(window, "Cast " + outfit, x, y, 186, 202, locked ? C(0x8a7685) : Teal, 29, 3);
                var picture = Box(card, 5, 5, 176, 146, C(0x82dad6), 27);
                picture.style.backgroundImage = Resources.Load<Texture2D>("UI/Cast/" + outfit);
                picture.style.backgroundSize = new BackgroundSize(BackgroundSizeType.Cover);
                kit.Text(card, Hebrew.OutfitName(outfit), 93, 172, 180, 54, 28, Cream);
                if (locked)
                {
                    var tag = Box(card, 5, 4, 85, 44, Ink, 21);
                    IconAt(tag, Icon.Lock, 21, 20, 25, Cream);
                    kit.Text(tag, Rules.FoxCost.ToString(), 56, 22, 49, 44, 24, Cream);
                }
                kit.Tap(card, () => Dress?.Invoke(outfit));
            }
            kit.Button(window, "New design", player.design.Valid ? 967 : 610, 599, 342, 73,
                Hebrew.Create, C(0x8053cb), () => Navigate?.Invoke(Page.Studio), 32, Icon.Wand);
            if (player.design.Valid)
            {
                kit.Button(window, "My design", 601, 599, 342, 73, Hebrew.Mine, Sun,
                    () => Dress?.Invoke(Outfit.Custom), 32, Icon.Spark);
                kit.Button(window, "Delete from cast", 253, 599, 286, 73, Hebrew.DeleteDesign, Red,
                    () => Navigate?.Invoke(Page.Album), 29, Icon.Trash);
            }
        }

        void DeleteGallery(IReadOnlyList<Design> designs, Texture2D[] portraits)
        {
            window?.RemoveFromHierarchy();
            float w = Mathf.Max(640, 54 + 170 * designs.Count);
            Window(Hebrew.PickDelete, w, 436);
            for (int i = 0; i < designs.Count; i++)
            {
                var design = designs[i];
                var picture = portraits[i];
                float x = w * .5f + ((designs.Count - 1) * .5f - i) * 170;
                var tile = Plate(window, "Remove saved " + i, x, 211, 154, 196, Teal, 28, 3);
                Box(tile, 5, 5, 144, 144, Teal, 24).style.backgroundImage = picture;
                kit.Text(tile, Hebrew.OutfitName(design.body), 77, 169, 148, 42, 25, Pearl);
                kit.Tap(tile, () =>
                {
                    window.RemoveFromHierarchy();
                    Window(Hebrew.ConfirmDelete, 640, 492, false);
                    var frame = Plate(window, "Delete portrait", 320, 204, 190, 190, Teal, 45);
                    Box(frame, 6, 6, 178, 178, Teal, 39).style.backgroundImage = picture;
                    kit.Text(window, Hebrew.GoneForever, 320, 346, 588, 55, 27, Ink);
                    kit.Button(window, "Keep character", 464, 419, 252, 75, Hebrew.Cancel, Teal,
                        () => DeleteGallery(designs, portraits), 32);
                    kit.Button(window, "Confirm delete", 176, 419, 252, 75, Hebrew.Remove, Red,
                        () => DeleteDesign?.Invoke(design), 31, Icon.Trash);
                    Layout(width, height);
                });
            }
            kit.Button(window, "Cancel album", w * .5f, 371, 259, 69, Hebrew.Cancel, Teal,
                () => Back?.Invoke(), 30);
            Layout(width, height);
        }
    }
}
