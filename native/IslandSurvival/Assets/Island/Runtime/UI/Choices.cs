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
            kit.Button(window, "New design", player.design.Valid ? 817 : 610, 599, 365, 73,
                Hebrew.Create, C(0x8053cb), () => Navigate?.Invoke(Page.Studio), 32, Icon.Wand);
            if (player.design.Valid)
                kit.Button(window, "My design", 403, 599, 365, 73, Hebrew.Mine, Sun,
                    () => Dress?.Invoke(Outfit.Custom), 32, Icon.Spark);
        }
    }
}
