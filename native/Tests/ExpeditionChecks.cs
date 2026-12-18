using System;
using System.Linq;
using System.Text.Json;
using Island.Simulation;

static partial class Checks
{
    // The native shell check supplies the real TypeScript table. The pure
    // runner can still be used independently without Node or a browser.
    static void CompareArsenal(string json)
    {
        using var table = JsonDocument.Parse(json);
        int count = 0;
        foreach (var item in table.RootElement.EnumerateObject())
        {
            var spec = Weapons.Get((Gear)count++);
            var web = item.Value;
            var attack = web.GetProperty("attack");
            Check(item.Name == spec.gear.ToString().ToLowerInvariant() && web.GetProperty("tier").GetInt32() == count,
                "web tier " + item.Name);
            Check(web.GetProperty("price").GetInt32() == spec.price &&
                web.GetProperty("cooldownTicks").GetInt32() == spec.cooldown &&
                attack.GetProperty("range").GetSingle() == spec.reach &&
                attack.GetProperty("damage").GetInt32() == spec.damage &&
                (attack.GetProperty("kind").GetString() == "projectile") == spec.Ranged, "web stats " + spec.gear);
            if (spec.Ranged)
                Check(attack.GetProperty("speed").GetSingle() == spec.speed &&
                    attack.GetProperty("splashRadius").GetSingle() == spec.blast, "web projectile " + spec.gear);
            else
                Check(Math.Abs(Math.Cos(attack.GetProperty("arc").GetDouble() * .5) - spec.arcCos) < 1e-6,
                    "web melee angle " + spec.gear);
        }
        Check(count == Weapons.Count, "web weapon count");
        Console.WriteLine($"Arsenal · {count} weapons match the current web table");
    }

    static void Expeditions()
    {
        if (Environment.GetEnvironmentVariable("ISLAND_WEB_WEAPONS") is string json) CompareArsenal(json);
        var allNames = new System.Collections.Generic.HashSet<string>();
        var idle = Enumerable.Repeat<Intent?>(new Intent(), Rules.Slots).ToArray();
        foreach (var world in Enum.GetValues<Realm>())
        {
            var state = Rules.Start("אלה", 312, realm: world);
            Check(Forest.Radius * Forest.Radius * Math.PI >= 120 * 120, "full web play area");
            Check(state.players.Length == 7 && state.players.Count(p => p.npc) == 6, "six opponents");
            var roster = state.players.Select(p => p.name).ToArray();
            Check(state.pickups.Count(p => p.kind == PickupKind.Coin) == 142 &&
                state.pickups.Count(p => p.kind == PickupKind.Teleport) == 1, "coins and crystal");
            foreach (var c in state.players.Skip(1))
            {
                Check(!string.IsNullOrWhiteSpace(c.name) && allNames.Add(c.name), "distinct rival in " + world);
                var names = Rules.Start(c.name, 150, realm: world).players.Select(p => p.name);
                Check(names.Distinct().Count() == Rules.Slots, "avoid player name " + c.name);
            }
            Check(state.players.Skip(1).Select(c => c.outfit).Distinct().Count() == Rules.Rivals, "varied cast");
            Check(state.obstacles.Count(o => o.at.Length > 31) > 90, "populated outskirts");
            Check(state.pickups.Count(p => p.at.Length > 31) >= 70, "outer routes have rewards");
            foreach (var gear in Enum.GetValues<Gear>().Skip(1))
                Check(state.pickups.Any(p => Weapons.For(p.kind) == gear), "find " + gear);
            foreach (var c in state.players.Skip(1)) { c.hp = c.lives = 0; c.respawn = 1; }
            Run.Step(state, idle);
            Check(state.players.All(c => c.Alive) && state.players.Select(p => p.name).SequenceEqual(roster),
                "all six rivals keep their names on return");
            Invariants(state);
        }

        GameState Range(Gear gear, float distance)
        {
            var s = Fresh();
            s.obstacles = Array.Empty<Obstacle>();
            s.pickups = Array.Empty<Pickup>();
            for (int i = 0; i < Rules.Slots; i++)
            {
                var c = s.players[i];
                c.protection = 0;
                c.position = new Point(-30, 3 * i);
            }
            s.players[0].position = default;
            s.players[0].coins = Weapons.Get(gear).price;
            s.players[1].position = new Point(0, distance);
            return s;
        }

        void Act(GameState state, Intent action)
        {
            idle[0] = action;
            Run.Step(state, idle);
            idle[0] = new Intent();
        }

        foreach (var gear in Enum.GetValues<Gear>().Skip(2))
        {
            var spec = Weapons.Get(gear);
            var s = Range(gear, 7);
            var me = s.players[0];
            Act(s, new Intent { equip = gear });
            Check(me.gear == Gear.Sword, "cannot equip unowned " + gear);
            Act(s, new Intent { buy = spec.item, attack = true });
            Check(me.coins == 0 && me.gear == gear && me.cooldown == spec.cooldown &&
                s.shotCount == 1 && s.shots[0].gear == gear, "buy and shoot " + gear);
            var copy = JsonSerializer.Deserialize<GameState>(Save(s), Fields);
            var run = new Runner();
            for (int i = 0; i < 48; i++) { Run.Step(s, idle); run.Step(copy, idle); }
            Check(Save(s) == Save(copy) && s.shotCount == 0, "resume flight " + gear);
            Check(s.players[1].hp == 100 - spec.damage && me.hp == 100, "direct damage " + gear);

            s = Range(gear, 9);
            s.obstacles = new[] { new Obstacle(ObstacleKind.Pillar, new Point(0, 2.6f), .075f) };
            Act(s, new Intent { buy = spec.item, attack = true });
            for (int i = 0; i < 42; i++) Run.Step(s, idle);
            Check(s.players[1].hp == 100 && s.shotCount == 0, "fast projectile stopped at thin post " + gear);
            s = Range(gear, 15);
            s.pickups = new[] { new Pickup(default, spec.pickup) };
            Run.Step(s, idle);
            Check(!s.pickups[0].active && s.players[0].gear == gear, "field weapon " + gear);
            s = Range(gear, 1.8f);
            s.players[1].hp = 25;
            Weapons.Grant(s.players[1], gear);
            Act(s, new Intent { attack = true });
            Check(s.players[0].gear == gear && s.players[0].knockouts == 1, "capture " + gear);
        }
        var blast = Range(Gear.Bazooka, 6);
        blast.players[2].position = new Point(1.5f, 5.4f);
        blast.players[3].position = new Point(-2, 5.4f);
        blast.players[3].protection = 60;
        Act(blast, new Intent { buy = Item.Bazooka, attack = true });
        for (int i = 0; i < 18; i++) Run.Step(blast, idle);
        Check(blast.players[1].hp == 50 && blast.players[2].hp == 65 && blast.players[3].hp == 100, "splash and shield");
        var aim = Range(Gear.Rifle, 13);
        aim.players[1].position.x = 5;
        Act(aim, new Intent { buy = Item.Rifle, attack = true });
        for (int i = 0; i < 12; i++) Run.Step(aim, idle);
        Check(aim.players[1].hp == 66, "assisted aim");
        var timeout = Range(Gear.Bow, 18);
        Act(timeout, new Intent { buy = Item.Bow, attack = true });
        for (int i = 0; i < 30; i++) Run.Step(timeout, idle);
        Check(timeout.players[1].hp == 100 && timeout.shotCount == 0, "range limit");
        var high = timeout.players[0];
        Weapons.Grant(high, Gear.Bazooka);
        Weapons.Grant(high, Gear.Hammer);
        Check(high.gear == Gear.Bazooka && Weapons.Cycle(high, 1) == Gear.Sword &&
            Weapons.Cycle(high, -1) == Gear.Bow, "cycle owned weapons without downgrading");
        Console.WriteLine("Expedition · six rivals, distinct identities, outer routes and six weapons");
    }
}
