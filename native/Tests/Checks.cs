using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Island.Simulation;

static partial class Checks
{
    static readonly JsonSerializerOptions Fields = new JsonSerializerOptions { IncludeFields = true, IgnoreReadOnlyProperties = true };
    static readonly Intent?[] Idle = { new Intent(), new Intent() };
    static readonly Intent?[] Solo = { new Intent(), null };
    static readonly Runner Run = new Runner();

    static void Check(bool condition, string description)
    {
        if (!condition)
            throw new InvalidOperationException(description);
    }

    static GameState Fresh(uint seed = 72) => Rules.Start("אלה 72!", seed);
    static string Save(GameState s) => JsonSerializer.Serialize(s, Fields);

    static void Invariants(GameState s)
    {
        foreach (var c in s.players)
        {
            Check(c.position.IsFinite && c.facing.IsFinite, "finite coordinates");
            Check(Forest.Open(s.obstacles, c.position, Rules.Body - .0001f, c.Elevation), "inside island and outside obstacles");
            Check(c.jumpTick >= 0 && c.jumpTick <= Rules.JumpTicks && c.jumpBuffer >= 0 && c.jumpBuffer <= Rules.JumpBuffer, "jump clocks");
            Check(c.Elevation >= 0 && c.Elevation <= Rules.JumpApex + .0001f && (c.Alive || c.jumpTick == 0), "jump height");
            Check(c.hp >= 0 && c.hp <= 100 && c.lives >= 0 && c.lives <= Rules.Lives, "health and lives");
            Check(!c.Alive || (c.respawn == 0 && c.lives > 0), "respawn");
            Check(c.stun >= 0 && c.cooldown >= 0 && c.teleportCooldown >= 0 && c.coins >= 0, "timers and coins");
            Check((c.hasFox || c.outfit != Outfit.Fox) && Weapons.Owns(c, c.gear), "inventory");
        }
    }

    static void MapAndSeed()
    {
        var s = Fresh();
        Check(s.rng == 182447269, "same seed as the web game");
        foreach (var expected in new[] { 0.16230407636612654, 0.709025522461161, 0.06806743238121271, 0.14466030220501125 })
            Check(Rng.Next(ref s.rng) == expected, "web RNG");
        foreach (var p in s.pickups)
        {
            Check(Forest.Open(s.obstacles, p.at, Rules.Body), "pickup accessible");
            Check(s.players.All(c => (p.at - c.position).Length >= 3), "no pickup at spawn");
        }
        for (int i = 0; i < 20000; i++)
        {
            var p = Forest.Sample(ref s.rng) * 1.5f;
            var at = Forest.Resolve(s.obstacles, p);
            Check(Forest.Open(s.obstacles, at, Rules.Body - 0.0001f), "free map destination");
        }
        foreach (var o in s.obstacles)
            Check(Forest.Open(s.obstacles, Forest.Resolve(s.obstacles, o.at), Rules.Body - 0.0001f), "tap centre of obstacle");
        Console.WriteLine($"Island · {s.pickups.Length} pickups, {s.obstacles.Length} colliders, 20,000 map destinations");
    }

    static void Route()
    {
        var s = Fresh();
        var c = s.players[0];
        var input = new Intent?[] { default, null };
        for (int i = 0; i < 450; i++)
        {
            var other = s.players[1];
            var d = other.position - c.position;
            var goal = other.Alive ? d : new Point(0, 1.2f) - c.position;
            input[0] = new Intent { move = goal.Unit, attack = other.Alive && d.Length < 2.25f };
            Run.Step(s, input);
            Invariants(s);
            if (c.hasTeleport && c.knockouts == 1)
                break;
        }
        Console.WriteLine($"Bridge · {s.tick} ticks, HP {c.hp}, KOs {c.knockouts}, coins {c.coins}, magic {c.hasTeleport}");
        Check(c.hasTeleport && c.knockouts == 1 && c.coins == 10 && c.lives == 3, "first run");
        Point tree = s.obstacles[0].at;
        Run.Step(s, new Intent?[] { new Intent { teleport = tree }, null });
        Check((c.position - tree).Length < 3 && c.teleportCooldown == Rules.WarpDelay, "teleport near tree");
        var at = c.position;
        Run.Step(s, new Intent?[] { new Intent { teleport = Forest.Start }, null });
        Check((c.position - at).Length == 0, "no warp during cooldown");
        for (int i = 1; i < Rules.WarpDelay; i++)
            Run.Step(s, Idle);
        Run.Step(s, new Intent?[] { new Intent { teleport = Forest.Start }, null });
        Check((c.position - Forest.Start).Length == 0, "second teleport");
    }

    static void ShopAndLoss()
    {
        var s = Fresh();
        var c = s.players[0];
        void Apply(Intent intent) => Run.Step(s, new Intent?[] { intent, new Intent() });
        Apply(new Intent { buy = Item.Hammer, wear = Outfit.Fox, teleport = new Point(0, 20), equip = Gear.Hammer });
        Check(c.outfit == Outfit.Dragon && !c.hasHammer && c.gear == Gear.Sword && c.position.z == -22, "refuse unowned");
        c.coins = 85;
        Apply(new Intent { buy = Item.Life });
        Check(c.coins == 85, "no fourth life");
        Apply(new Intent { buy = Item.Hammer });
        Apply(new Intent { buy = Item.Hammer });
        Check(c.gear == Gear.Hammer && c.coins == 70, "hammer once");
        Apply(new Intent { equip = Gear.Sword, attack = true });
        Check(c.cooldown == Rules.SwitchDelay && c.gear == Gear.Sword, "gear switch delay");
        Apply(new Intent { buy = Item.Fox });
        Apply(new Intent { wear = Outfit.Dragon, move = new Point(0, 1) });
        Apply(new Intent { wear = Outfit.Fox, move = new Point(0, 1) });
        Check(c.outfit == Outfit.Fox && c.coins == 40 && c.position.z > -21.71f, "swap while moving");
        c.lives--;
        Apply(new Intent { buy = Item.Life });
        Check(c.lives == Rules.Lives && c.coins == 0, "life purchase");
        c.gear = Gear.Hammer;
        c.hasTeleport = true;
        c.coins = 12;
        var foe = s.players[1];
        for (int lives = 2; lives >= 0; lives--)
        {
            c.position = Forest.Start;
            foe.position = c.position + new Point(0, 1.5f);
            foe.facing = new Point(0, -1);
            c.hp = 25;
            c.protection = foe.protection = foe.cooldown = 0;
            Run.Step(s, new Intent?[] { new Intent { jump = true }, new Intent { attack = true } });
            Check(c.lives == lives && !c.Alive && foe.knockouts == 3 - lives && foe.hasHammer, "KO and loot");
            Check(c.jumpTick == 0 && c.jumpBuffer == 0, "knock-out ends a jump");
            for (int t = 0; t < Rules.Respawn; t++)
                Run.Step(s, Idle);
            Check(c.Alive == (lives > 0), "only respawn with lives");
            if (lives > 0)
                Check(c.protection == Rules.Protection - 1 && c.hp == 100 && c.coins == 12 && c.Elevation == 0, "grounded with protection and inventory");
        }
        var restart = Rules.Start(c.name, 73, c.hasFox, c.outfit).players[0];
        Check(restart.coins == 0 && restart.knockouts == 0 && !restart.hasHammer && !restart.hasTeleport &&
            restart.lives == 3 && restart.outfit == Outfit.Fox, "clean restart keeps costume");
        Console.WriteLine("Shop · purchases, gear, shared rules, three lives and fresh start");
    }

    static void RunAndJump()
    {
        var s = Fresh();
        s.obstacles = Array.Empty<Obstacle>();
        var a = s.players[0];
        var b = s.players[1];
        a.position = new Point(-3, 0);
        b.position = new Point(3, 0);
        var move = new Point(0, 5); // Both speeds still clamp oversized input.
        var commands = new Intent?[] { new Intent { move = move, jump = true }, new Intent { move = move, run = true, jump = true } };
        int jumps = 0, landings = 0;
        for (int tick = 1; tick <= Rules.Rate; tick++)
        {
            foreach (var e in Run.Step(s, commands))
            {
                if (e.cue == Cue.Jump) jumps++;
                if (e.cue == Cue.Land) landings++;
            }
            Invariants(s);
            Check(a.Elevation == b.Elevation, "same arc for both slots and costumes");
            if (tick == Rules.JumpTicks / 2)
                Check(Math.Abs(a.Elevation - Rules.JumpApex) < .0001f, "apex");
            if (tick >= Rules.JumpTicks)
                Check(a.Elevation == 0, "grounded after landing");
        }
        Check(Math.Abs(a.position.z - Rules.Speed) < .0001f && Math.Abs(b.position.z - Rules.RunSpeed) < .0001f &&
            b.position.z > a.position.z * 1.5f, "run and walk distances over one second");
        Check(jumps == 2 && landings == 2, "one jump per held input");

        // An early second tap expires. A tap just before touchdown queues a new jump.
        for (int tick = 0; tick < Rules.JumpTicks; tick++)
        {
            bool tap = tick == 1 || tick == 6 || tick == Rules.JumpTicks - Rules.JumpBuffer + 1;
            commands[0] = new Intent { jump = tap };
            Run.Step(s, commands);
            Check(a.jumpTick == tick, "no double jump");
            if (tick == Rules.JumpTicks - Rules.JumpBuffer)
                Check(a.jumpBuffer == 0, "stale tap cleared");
        }
        Check(a.jumpBuffer > 0, "tap remembered");
        var saved = JsonSerializer.Deserialize<GameState>(Save(s), Fields);
        var restored = new Runner();
        for (int i = 0; i < 2; i++)
        {
            Run.Step(s, Idle);
            restored.Step(saved, Idle);
        }
        Check(a.jumpTick == 1 && Save(s) == Save(saved), "buffered jump after JSON reload");
        a.hasTeleport = true;
        Run.Step(s, new Intent?[] { new Intent { teleport = Forest.Start }, new Intent() });
        Check(a.jumpTick == 0 && a.jumpBuffer == 0 && (a.position - Forest.Start).Length == 0, "teleport ends jump");
        Console.WriteLine("Movement · two speeds, held and buffered jumps, mid-air reload and teleport");
    }

    static void Hurdles()
    {
        var s = Fresh();
        var c = s.players[0];
        s.players[1].position = new Point(9, 9);
        var step = new Intent?[] { default, new Intent() };
        float Cross(ObstacleKind kind, bool jump, bool stop = false)
        {
            c.position = new Point(0, -2.4f);
            s.obstacles = new[] { new Obstacle(kind, default, kind == ObstacleKind.Rail ? .18f : .93f) };
            for (int tick = 1; tick <= Rules.JumpTicks; tick++)
            {
                var previous = c.position;
                var direction = stop && tick > Rules.JumpTicks / 2 ? default : new Point(0, 1);
                step[0] = new Intent { run = true, move = direction, jump = jump && tick == 1 };
                Run.Step(s, step);
                Invariants(s);
                Check((c.position - previous).Length < .32f, "no snap on landing");
            }
            Check(c.Elevation == 0 && Forest.Open(s.obstacles, c.position, Rules.Body - .0001f), "lands in an open spot");
            return c.position.z;
        }
        Check(Cross(ObstacleKind.Stone, false) < -1, "stone blocks ordinary running");
        Check(Cross(ObstacleKind.Stone, true) > 2.3f, "sprint jump clears a stone");
        Cross(ObstacleKind.Stone, true, true);
        foreach (var kind in new[] { ObstacleKind.Tree, ObstacleKind.Blossom, ObstacleKind.Rail })
            Check(Cross(kind, true) < -.6f, "solid during jump " + kind);

        // A knock-out at takeoff also needs a valid ground position for the camera.
        s.obstacles = new[] { new Obstacle(ObstacleKind.Stone, default, .55f) };
        c.position = new Point(1.01f, 0);
        c.hp = 25;
        c.protection = 0;
        s.players[1].position = new Point(2, 0);
        s.players[1].facing = new Point(-1, 0);
        step[0] = new Intent { move = new Point(-1, 0), run = true, jump = true };
        step[1] = new Intent { attack = true };
        Run.Step(s, step);
        Check(!c.Alive, "knock-out at the edge of a stone");
        Invariants(s);
        Console.WriteLine("Obstacles · clear a stone, let go above it, stop at trees and rails");
    }

    static void IslandStones()
    {
        var s = Fresh();
        var c = s.players[0];
        s.players = new[] { c };
        s.pickups = Array.Empty<Pickup>();
        var commands = new Intent?[1];
        float half = Rules.RunSpeed * Rules.JumpTicks / (2 * Rules.Rate);
        int tested = 0;
        foreach (var stone in s.obstacles.Where(o => o.kind == ObstacleKind.Stone))
        {
            var rest = s.obstacles.Where(o => (o.at - stone.at).LengthSquared > 0).ToArray();
            for (int angle = 0; angle < 360; angle++)
            {
                double rad = angle * Math.PI / 180;
                var direction = new Point((float)Math.Sin(rad), (float)Math.Cos(rad));
                var start = stone.at - direction * half;
                var end = stone.at + direction * half;
                if (!Forest.Open(s.obstacles, start, Rules.Body) || !Forest.Open(s.obstacles, end, Rules.Body) ||
                    !Forest.Clear(rest, start, end, Rules.Body))
                    continue;
                c.position = start;
                for (int tick = 0; tick < Rules.JumpTicks; tick++)
                {
                    commands[0] = new Intent { move = direction, run = true, jump = tick == 0 };
                    Run.Step(s, commands);
                    Invariants(s);
                }
                Check((end - c.position).Length < .01f && c.Elevation == 0, "clear a forest stone at speed");
                tested++;
            }
        }
        Check(tested > 0, "at least one clear approach");
        Console.WriteLine($"Stones · {tested} clear approaches, sampled every degree");
    }

    static void Replay()
    {
        var a = Fresh();
        var b = JsonSerializer.Deserialize<GameState>(Save(a), Fields);
        var otherRunner = new Runner();
        var input = new Intent?[] { default, null };
        uint seed = 7812;
        for (int i = 0; i < 36000; i++)
        {
            if (i % 35 == 0)
                input[0] = new Intent { move = Forest.Sample(ref seed), run = i % 3 == 0, jump = i % 70 == 0,
                    attack = i % 3 != 0, teleport = Forest.Sample(ref seed) };
            Run.Step(a, input);
            otherRunner.Step(b, input);
            Invariants(a);
            if (i % 300 == 299)
            {
                Check(Save(a) == Save(b), "deterministic after JSON reload");
                b = JsonSerializer.Deserialize<GameState>(Save(a), Fields);
            }
            if (a.players[0].lives == 0)
            { a = Fresh(seed); b = Fresh(seed); }
        }
        Console.WriteLine("Replay · 36,000 ticks, snapshots every 10 seconds");
    }

    static void Main()
    {
        Designs();
        Expeditions();
        NewWorlds();
        MapAndSeed();
        SharedJourney();
        Route();
        ShopAndLoss();
        RunAndJump();
        Hurdles();
        IslandStones();
        Replay();
        SharedInputs();
        IdleRuns();
        Detours();
        Mazes();
    }

    static void SharedInputs()
    {
        // A peer can drive any slot. Sending a brain's ordinary intent explicitly
        // must have exactly the same effect as omitting it, including on the first slot.
        var implicitRun = Fresh();
        var explicitRun = Fresh();
        var brain = new Brain();
        var playback = new Runner();
        Intent?[] commands = new Intent?[Rules.Slots];
        for (int t = 0; t < 560; t++)
        {
            for (int slot = 0; slot < commands.Length; slot++)
                commands[slot] = brain.Decide(explicitRun, slot);
            Run.Step(implicitRun, Array.Empty<Intent?>());
            playback.Step(explicitRun, commands);
            Check(Save(implicitRun) == Save(explicitRun), "slot-independent intent at " + t);
        }
        Console.WriteLine($"Inputs · all {Rules.Slots} slots match explicit brain intents");
    }

    static void Detours()
    {
        var s = Fresh();
        var player = s.players[0];
        var npc = s.players[1];
        // The eastern rail is too narrow to stop a close-range hit by distance alone.
        player.position = new Point(1.4f, Forest.BridgeZ);
        npc.position = new Point(2.9f, Forest.BridgeZ);
        player.facing = new Point(1, 0);
        npc.facing = new Point(-1, 0);
        player.protection = npc.protection = 0;
        var attack = new Intent { attack = true };
        Run.Step(s, new Intent?[] { attack, attack });
        Check(player.hp == Rules.FullHp && npc.hp == Rules.FullHp, "no hits through the rail");

        uint seed = 9513;
        Point Open()
        {
            Point p;
            do
                p = Forest.Sample(ref seed);
            while (!Forest.Open(s.obstacles, p, .5f));
            return p;
        }
        var path = new Navigation();
        var fresh = new Navigation();
        int failures = 0;
        for (int i = 0; i < 512; i++)
        {
            var from = Open();
            var p = from;
            var goal = Open();
            // Keep the original budget inside the old diameter. A diameter
            // crossing is now 136 m, farther than the old 95 m walk limit.
            int budget = 1000 + (int)Math.Ceiling(Math.Max(0, (goal - from).Length - 62) / .095f);
            for (int t = 0; t < budget; t++)
            {
                if ((goal - p).Length < 1.5f && Forest.Clear(s.obstacles, p, goal, 0))
                    break;
                Point dir = path.Toward(s.obstacles, p, goal);
                if (t == 7 && i % 25 == 0)
                    Check((dir - fresh.Toward(s.obstacles, p, goal)).LengthSquared == 0, "navigation cache changes the choice");
                p = Forest.Resolve(s.obstacles, p + dir * .095f);
            }
            if ((goal - p).Length < 1.5f && Forest.Clear(s.obstacles, p, goal, 0))
                continue;
            if (++failures <= 6)
                Console.WriteLine($"Stalled {i}: {from.x:F2} {from.z:F2} to {goal.x:F2} {goal.z:F2}, at {p.x:F2} {p.z:F2}");
        }
        Console.WriteLine($"Detours · {512 - failures}/512 destinations");
        Check(failures == 0, "free paths around obstacles");
    }

    // The same checkpoint file is exercised by tests/sim/nativeContract.test.ts.
    static void SharedJourney()
    {
        var data = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "journey.json"));
        using var doc = JsonDocument.Parse(data);
        var fixture = doc.RootElement;
        var s = Fresh();
        var c = s.players[0];
        var rival = s.players[1];
        c.hp = fixture.GetProperty("hp").GetInt32();
        c.lives = fixture.GetProperty("lives").GetInt32();
        c.coins = fixture.GetProperty("coins").GetInt32();
        c.position = default;
        rival.position = new Point(0, 1.5f);
        c.protection = rival.protection = 0;
        s.obstacles = Array.Empty<Obstacle>();
        s.pickups = new[] { new Pickup(default), new Pickup(default, PickupKind.Teleport) };
        foreach (var checkpoint in fixture.GetProperty("script").EnumerateArray())
        {
            string action = checkpoint.GetProperty("action").GetString();
            var first = action switch
            {
                "hammer" => new Intent { buy = Item.Hammer },
                "fox" => new Intent { buy = Item.Fox },
                "life" => new Intent { buy = Item.Life },
                "equip" => new Intent { equip = Gear.Sword },
                "jump" => new Intent { teleport = fixture.GetProperty("destination").Deserialize<Point>(Fields) },
                "jumpBack" => new Intent { teleport = new Point(0, 0) },
                "collect" or "rival" or "wait" => new Intent(),
                _ => throw new InvalidDataException(action)
            };
            var inputs = new Intent?[] { first, new Intent { attack = action == "rival" } };
            int tick = checkpoint.GetProperty("tick").GetInt32();
            while (s.tick < tick)
                Run.Step(s, inputs);
            Check(s.tick == tick, "journey order");
            var observed = JsonSerializer.SerializeToElement(new
            {
                c.position.x,
                c.position.z,
                c.hp,
                c.lives,
                c.coins,
                gear = c.gear.ToString().ToLowerInvariant(),
                outfit = c.outfit.ToString().ToLowerInvariant(),
                crystal = c.hasTeleport,
                hammer = c.hasHammer,
                c.respawn,
                shield = c.protection,
                delay = c.teleportCooldown,
                reward = rival.coins
            });
            foreach (var field in checkpoint.GetProperty("expect").EnumerateObject())
                Check(JsonElement.DeepEquals(field.Value, observed.GetProperty(field.Name)), $"{action} at tick {tick}: {field.Name}");
        }
        Console.WriteLine($"Browser contract · all checkpoints passed across {s.tick} ticks");
    }

    static void IdleRuns()
    {
        int failed = 0, longest = 0;
        for (uint seed = 1; seed <= 128; seed++)
        {
            var state = Fresh(seed);
            while (state.tick < 5400 && state.players[0].lives > 0)
                Run.Step(state, Solo);
            longest = Math.Max(longest, state.tick);
            if (state.players[0].lives == 0)
                continue;
            var a = state.players[0].position;
            var b = state.players[1].position;
            if (++failed <= 8)
                Console.WriteLine($"seed {seed}: {a.x:F1},{a.z:F1} vs {b.x:F1},{b.z:F1}");
        }
        Console.WriteLine($"Idle · {128 - failed}/128 runs complete, longest {longest} ticks");
        Check(failed == 0, "AI can find the player through respawns");
    }
}
