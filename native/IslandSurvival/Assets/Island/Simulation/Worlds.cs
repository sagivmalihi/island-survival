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

        // Slot identities survive knock-outs so badges and the map agree.
        static readonly string[,] Names =
        {
            { "שוקו", "קיווי", "טורבו", "מנגו", "פופקורן", "מוקה", "בלבולי" },
            { "גל", "אלמוג", "פנינה", "בועה", "צדף", "טיפה", "סנפיר" },
            { "ביפ", "פז", "גיץ", "לונה", "פיץ", "זיזי", "בומבה" }
        };

        static readonly Point[] Gates =
        {
            Forest.Rival, new Point(24, 10), new Point(-24, -14),
            new Point(37, -31), new Point(-29, 32), new Point(4, 52)
        };

        // The maze hunters borrow the same names and costumes as the island rivals.
        internal static string Name(Realm realm, int index) => Names[(int)realm, index];
        internal static Outfit Costume(int index) => Role(index % CastSize).Item2;

        internal static void Populate(GameState state, uint seed)
        {
            // Opening spawns have a separate random stream. Don't consume the replay RNG.
            uint roll = Rng.Seed(seed ^ 4822u);
            int world = (int)state.realm;
            for (int i = 1; i <= Rules.Rivals; i++)
            {
                Point at = Gates[i - 1];
                if (i > 1)
                {
                    for (int n = 0; n < 600; n++)
                    {
                        float angle = n * 2.39996f;
                        float r = .53f * (float)Math.Sqrt(n);
                        var p = at + new Point((float)Math.Cos(angle), (float)Math.Sin(angle)) * r;
                        if (!Forest.Open(state.obstacles, p, 1.2f) ||
                            (state.realm == Realm.Forest && Forest.StreamDistance(p) < 3.5f)) continue;
                        bool clear = true;
                        foreach (var item in state.pickups)
                            if ((item.at - p).LengthSquared < 9) { clear = false; break; }
                        if (clear) { at = p; break; }
                    }
                }
                string name = Names[world, i - 1];
                if (name == state.players[0].name?.Trim()) name = Names[world, Rules.Rivals];
                var rival = Rules.Create(name, at, true);
                rival.outfit = Role((world * 3 + i - 1) % CastSize).Item2;
                if (i > 1) Weapons.Grant(rival, Weapons.Roll(ref roll, 0, false));
                state.players[i] = rival;
            }
        }

        internal static Character Returning(GameState state, int slot, Point at)
        {
            var rival = Rival(state.realm, at, state.tick);
            rival.name = state.players[slot].name;
            for (int i = 0; i < CastSize; i++)
            {
                bool used = false;
                foreach (var c in state.players)
                    if (c.outfit == rival.outfit) { used = true; break; }
                if (!used) break;
                rival.outfit = (Outfit)(((int)rival.outfit + 1) % CastSize);
            }
            return rival;
        }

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
