using System;

namespace Island.Simulation
{
    // Same play radius, entry lane and navigation grid. Each place owns its
    // obstacles and treasure routes. Only the forest has a surface stream.
    public static class Worlds
    {
        internal static Obstacle[] Layout(Realm realm) => realm switch
        {
            Realm.Forest => Forest.Layout(),
            Realm.Reef => Reef.Layout(),
            Realm.City => City.Layout(),
            _ => throw new ArgumentOutOfRangeException(nameof(realm))
        };

        internal static Pickup[] Pickups(Realm realm) => realm switch
        {
            Realm.Forest => Forest.Pickups(),
            Realm.Reef => Reef.Pickups(),
            Realm.City => City.Pickups(),
            _ => throw new ArgumentOutOfRangeException(nameof(realm))
        };

        public static float TrailDistance(Realm realm, Point p) => realm switch
        {
            Realm.Forest => Forest.TrailDistance(p),
            Realm.Reef => Reef.TrailDistance(p),
            Realm.City => City.TrailDistance(p),
            _ => throw new ArgumentOutOfRangeException(nameof(realm))
        };

        // A change of costume has no effect on the brain or the random stream.
        const int CastSize = (int)Outfit.Custom;
        static (string, Outfit) Role(int index) => index switch
        {
            0 => ("שוקו", Outfit.Fox),
            1 => ("פז", Outfit.Cat),
            2 => ("לונה", Outfit.Unicorn),
            3 => ("גל", Outfit.Axolotl),
            4 => ("שלג", Outfit.Wolf),
            5 => ("מוקה", Outfit.Bunny),
            6 => ("ביפ", Outfit.Robot),
            7 => ("ניר", Outfit.Explorer),
            8 => ("פאי", Outfit.Panda),
            9 => ("גיץ", Outfit.Dragon),
            10 => ("פיץ", Outfit.Capybara),
            11 => ("טיפה", Outfit.Penguin),
            _ => throw new ArgumentOutOfRangeException(nameof(index))
        };

        internal static Character Rival(Realm realm, Point at, int tick)
        {
            int lead = (int)realm * 3;
            int offset = tick == 0 ? 0 : 1 + tick / Rules.Rate % (CastSize - 1);
            var (name, look) = Role((lead + offset) % CastSize);
            var rival = Rules.Create(name, at, true);
            rival.outfit = look;
            return rival;
        }
    }
}
