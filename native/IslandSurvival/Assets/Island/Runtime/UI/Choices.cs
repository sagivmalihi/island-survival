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
        void Worlds()
        {
            Window(Hebrew.PickWorld, 1132, 614);
            void Card(Realm realm, float x, Color color)
            {
                var card = Plate(window, "World " + realm, x, 344, 341, 469, color, 39, 4);
                var picture = Box(card, 8, 8, 325, 376, color, 33);
                picture.style.backgroundImage = Resources.Load<Texture2D>("UI/Worlds/" + realm);
                var band = Box(card, 6, 364, 329, 95, color, 33);
                var title = kit.Text(band, Hebrew.WorldName(realm), 181, 46, 264, 80, 36, Pearl);
                Outline(title, 1.7f, Ink);
                IconAt(band, Icon.Play, 42, 48, 36, Cream);
                if (!kit.TouchUsed)
                {
                    var key = Box(card, 25, 25, 44, 44, Ink, 15);
                    kit.Text(key, ((int)realm + 1).ToString(), 22, 21, 42, 41, 27, Cream, true, false);
                }
                kit.Tap(card, () => Travel?.Invoke(realm));
            }
            Card(Realm.Forest, 930, C(0x388453));
            Card(Realm.Reef, 566, C(0x017ba4));
            Card(Realm.City, 202, C(0xb65e36));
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
