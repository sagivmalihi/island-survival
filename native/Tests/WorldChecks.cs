using System;
using System.Diagnostics;
using System.Linq;
using System.Text.Json;
using Island.Input;
using Island.Simulation;

static partial class Checks
{
    static void Designs()
    {
        Design Read(string prompt, bool specified = true)
        {
            Check(DesignPrompt.TryCreate(prompt, Outfit.Panda, 0, out var d, out var named), "expected a recipe");
            Check(named == specified && d.Valid, "recognized subject");
            return d;
        }
        foreach (var description in new[] { "חתולה סגולה עם עיניים ירוקות וכתר זהב", "a purple cat with green eyes and a gold crown" })
        {
            var cat = Read(description);
            Check(cat.body == Outfit.Cat && cat.eyes == 0x43ce72 && cat.coat == 0x9846f4 &&
                cat.hat == Hat.Crown && cat.hatColor == 0xffb523, "adjective order in either language");
        }
        var capy = Read("קפיברה");
        Check(capy.body == Outfit.Capybara && capy.coat == 0 && capy.hat == Hat.Tangerine &&
            capy.Equals(Read("capybara")), "capybara with mandarin");
        var guide = Read("a pink capybara in a gold crown");
        Check(guide.body == Outfit.Capybara && guide.hat == Hat.Crown && guide.coat == 0xff68ae &&
            guide.hatColor == 0xffb523, "override the capybara defaults");
        Check(Read("פינגווין עם גלימה סגולה").body == Outfit.Penguin &&
            Read("penguin in a purple cape").backColor == 0x9846f4, "penguin and cape");
        var ink = Read("קפיברה סגולה עם מחושים ושלושה זנבות זוהרים");
        Check(ink.HasAntennae && ink.antennae == Sketch.Curl && ink.tailCount == 3 &&
            ink.tailLight == TailLight.All, "Hebrew anatomy");
        Check(DesignPrompt.TryCreate("only the middle tail should glow", Outfit.Panda, 0, out var center, out _, ink) &&
            center.antennae == ink.antennae && center.tailCount == 3 && center.tailLight == TailLight.Middle &&
            Sketch.Lights(center.tailLight, 3, 1) && !Sketch.Lights(center.tailLight, 3, 2) &&
            Sketch.Lights(center.tailLight, 4, 2), "edit a jump light");
        Check(DesignPrompt.TryCreate("בלי מחושים ובלי זנבות", Outfit.Cat, 0, out var bare, out _, center) &&
            !bare.HasAntennae && bare.tailCount == 0 && bare.tailLight == TailLight.Off, "remove custom anatomy");
        var plumes = Read("penguin with five glowing tails and antennae");
        Check(plumes.tailCount == 5 && plumes.HasAntennae && plumes.tailLight == TailLight.All, "English anatomy");
        Check(Read("robot with 4 tails").tailCount == 4, "tail number");
        foreach (var prompt in new[] { "a cat with a glowing tail", "חתולה עם זנב זוהר", "fox with a tail that glows when I jump" })
        {
            var one = Read(prompt);
            Check(one.tailCount == 1 && one.tailLight == TailLight.All && one.aura == Aura.None, "one glowing tail");
        }
        var painted = Read("a cat with a blue tail");
        Check(painted.belly == 0x3478fa && painted.tailCount == 0 && Read("a cat with glowing ears").tailCount == 0,
            "preserve existing body parts");
        Check(Sketch.Trace(new Point[] { default, default, new Point(.01f, .01f) }) == null &&
            Sketch.Trace(new Point[] { default, new Point(float.NaN, 0) }) == null &&
            Sketch.Trace(new Point[] { default, new Point(0, 1) }) is { Length: 48 }, "small and bad drawings");
        Check(!Sketch.Valid("hello") && !Sketch.Valid(new string('?', 48)) &&
            !new Design { version = 1, tailCount = 6 }.Valid &&
            !new Design { version = 1, tailLight = TailLight.All }.Valid, "validate drawings before wear");
        var original = Read("black cat with a gold crown and green eyes");
        Check(DesignPrompt.TryCreate("a red cape", Outfit.Panda, 0, out var caped, out _, original) &&
            caped.body == Outfit.Cat && caped.hat == Hat.Crown && caped.hatColor == original.hatColor &&
            caped.coat == original.coat && caped.eyes == original.eyes && caped.back == Back.Cape &&
            caped.backColor == 0xe33856 && original.back == Back.None, "add to an album entry");
        Check(DesignPrompt.TryCreate("בלי כתר ועם תיק ורוד", Outfit.Bunny, 0, out var bag, out _, caped) &&
            bag.hat == Hat.None && bag.eyes == caped.eyes && bag.back == Back.Pack && bag.backColor == 0xff68ae,
            "remove one accessory and replace another");
        Check(DesignPrompt.TryCreate("blue unicorn", Outfit.Panda, 0, out var fresh, out _, caped) &&
            fresh.body == Outfit.Unicorn && fresh.hat == Hat.None && fresh.back == Back.None,
            "new subject makes a fresh design");
        Check(DesignPrompt.TryCreate("pink butterfly wings", Outfit.Bunny, 0, out var revised, out _, caped) &&
            revised.body == Outfit.Cat && revised.back == Back.Butterfly && revised.backColor == 0xff68ae &&
            revised.coat == caped.coat, "replace a cape with specifically colored wings");
        var fairy = Read("חַד-קֶרֶן ורודה עם כנפיים של פרפר וכוכבים");
        Check(fairy.body == Outfit.Unicorn && fairy.back == Back.Butterfly && fairy.coat == 0xff68ae &&
            fairy.pattern == Pattern.Stars, "Hebrew with vowel points and conjunction");
        var hero = Read("a robot knight with purple cape, blue eyes and no helmet");
        Check(hero.body == Outfit.Robot && hero.hat == Hat.None && hero.back == Back.Cape &&
            hero.eyes == 0x3478fa && hero.backColor == 0x9846f4, "theme, overriding accessories and negation");
        var spots = Read("רובוט ירוק מנומר עם פפיון כחול");
        Check(spots.body == Outfit.Robot && spots.coat == 0x43ce72 && spots.pattern == Pattern.Spots &&
            spots.hat == Hat.Bow && spots.hatColor == 0x3478fa, "postfix color belongs to the robot");
        var wings = Read("פנדה עם כנפיים בצבע תכלת");
        Check(wings.back != Back.None && wings.backColor == 0x55c5ff, "color after preposition");
        var girl = Read("נסיכה בשמלה ורודה ושיער סגול");
        Check(girl.garment == Garment.Dress && girl.body == Outfit.Explorer && girl.garmentColor == 0xff68ae &&
            girl.belly == 0x9846f4 && girl.hat == Hat.Crown, "garment and hair");
        var hat = Read("חתול כחול כהה עם כובע מכשפה סגול ומשקפי שמש");
        Check(hat.hat == Hat.Wizard && hat.hatColor == 0x9846f4 && hat.glasses == Eyewear.Shades &&
            hat.coat == Read("dark blue cat with a purple wizard hat").coat, "tones and compound accessories");
        var clown = Read("a pink cat in a green tutu and a top hat");
        Check(clown.hat == Hat.Top && clown.garment == Garment.Tutu && clown.garmentColor == 0x43ce72 &&
            clown.coat == 0xff68ae, "adjacent garments and accents");
        var space = Read("space bunny, rainbow with a jet pack");
        Check(space.back == Back.Jetpack && space.body == Outfit.Bunny && space.pattern == Pattern.Rainbow, "spaces");
        var shade = Read("with headphones and sunglasses", false);
        Check(shade.body == Outfit.Panda && shade.glasses == Eyewear.Shades && shade.hat == Hat.Headphones, "style existing body");
        foreach (var invalid in new[] { null, "  ", "scared categories", "123", new string('א', 101) })
            Check(!DesignPrompt.TryCreate(invalid, Outfit.Dragon, 0, out _, out _), "unrecognized stays editable");
        Check(!default(Design).Valid && !new Design { version = 1, body = Outfit.Custom }.Valid, "no recursive custom body");
        Check(!new Design { version = 1, hat = (Hat)(-1) }.Valid &&
            !new Design { version = 1, coat = int.MinValue }.Valid, "reject invalid local recipes");
        var watch = Stopwatch.StartNew();
        for (int i = 0; i < 10000; i++)
            Check(fairy.Equals(Read("חַד-קֶרֶן ורודה עם כנפיים של פרפר וכוכבים")), "repeatable design");
        Console.WriteLine($"Design · Hebrew and English, 10,000 repeated recipes in {watch.Elapsed.TotalMilliseconds:F1} ms");
    }

    static void NewWorlds()
    {
        var d = new Design { version = 1, body = Outfit.Axolotl, pattern = Pattern.Spots, eyes = 0x7399ee, back = Back.Feather };
        foreach (var realm in new[] { Realm.Reef, Realm.City, Realm.Forest })
        {
            var roster = Enumerable.Range(0, (int)Outfit.Custom).Select(i =>
                Worlds.Rival(realm, Forest.Start, i == 0 ? 0 : i * Rules.Rate)).ToArray();
            Check(roster.Select(r => r.outfit).Distinct().Count() == (int)Outfit.Custom &&
                roster.All(r => r.outfit < Outfit.Custom), "every character appears in the rotation");
            var a = Rules.Start("אלה", 72, false, Outfit.Custom, realm, d);
            var c = a.players[0];
            Check(a.realm == realm && c.design.Equals(d) && c.outfit == Outfit.Custom, "design in chosen world");
            Invariants(a);
            Check(a.pickups.Length > 35 && a.pickups.Count(p => p.kind == PickupKind.Teleport) == 1 &&
                a.pickups.Count(p => p.kind == PickupKind.Hammer) == 1, "world supplies");
            foreach (var p in a.pickups)
            {
                Check(Forest.Open(a.obstacles, p.at, Rules.Body), "open pickup");
                Check(a.players.All(x => (p.at - x.position).Length >= 3), "pickup not on spawn");
            }
            foreach (var o in a.obstacles)
            {
                var point = Forest.Resolve(a.obstacles, o.at);
                Check(Forest.Open(a.obstacles, point, Rules.Body - .0001f), "map tap on obstacle");
            }
            var next = new Runner();
            var b = JsonSerializer.Deserialize<GameState>(Save(a), Fields);
            Check(Save(a) == Save(b), "world and costume serialize");
            for (int i = 0; i < 220 && !c.hasTeleport; i++)
            {
                var commands = new Intent?[] {
                    new Intent { move = new Point(0, 1), run = i < 18, jump = i == 5, attack = true }, null
                };
                next.Step(b, commands);
                Run.Step(a, commands);
                Invariants(a);
            }
            Check(c.hasTeleport && c.knockouts == 1 && c.coins >= 10, $"first route in {realm} z={c.position.z} coins={c.coins} wins={c.knockouts}");
            for (int i = 0; i < 2400; i++)
            {
                next.Step(b, Array.Empty<Intent?>());
                Run.Step(a, Array.Empty<Intent?>());
                Invariants(a);
            }
            Check(Save(a) == Save(b), "world replay");
            var test = Rules.Start("☺", 73, false, Outfit.Custom, realm);
            c = test.players[0];
            Check(c.outfit == Outfit.Dragon, "invalid custom falls back");
            var initial = c.position;
            foreach (var outfit in Enum.GetValues<Outfit>())
            {
                var before = c.outfit;
                Run.Step(test, new Intent?[] { new Intent { wear = outfit }, new Intent() });
                Check(c.outfit == (outfit == Outfit.Fox || outfit == Outfit.Custom ? before : outfit), "available costume");
                Check(c.position.Equals(initial) && c.coins == 0 && c.hp == 100, "looks only");
            }
            uint rng = 127;
            for (int j = 0; j < 20000; j++)
            {
                var tap = Forest.Sample(ref rng) * 1.1f;
                var safe = Forest.Resolve(a.obstacles, tap);
                Check(Forest.Open(a.obstacles, safe, Rules.Body - .0001f), "map point " + j);
            }
            int longest = 0;
            for (uint seed = 1; seed <= 64; seed++)
            {
                var run = Rules.Start("Player", seed, false, Outfit.Robot, realm);
                while (run.tick < 5400 && run.players[0].lives > 0)
                    Run.Step(run, Solo);
                longest = Math.Max(longest, run.tick);
                Check(run.players[0].lives == 0, "rival reaches respawn " + seed + " in " + realm);
            }
            Console.WriteLine($"{realm} · {a.pickups.Length} pickups, {a.obstacles.Length} obstacles, 20,000 teleports, 64 encounters · longest {longest} ticks");
        }
    }
}
