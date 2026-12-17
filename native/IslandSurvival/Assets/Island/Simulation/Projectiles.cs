using System;

namespace Island.Simulation
{
    public sealed partial class Runner
    {
        // Match the web game's 35 degree cone, half lead and generous touch hit radius.
        const float Cone = .61086524f, HitRadius = Rules.Body + .15f;
        Point Aim(GameState state, int owner, Weapon weapon)
        {
            var self = state.players[owner];
            var aim = self.facing;
            float top = float.PositiveInfinity;
            for (int i = 0; i < state.players.Length; i++)
            {
                var c = state.players[i];
                if (i == owner || !c.Alive || c.protection > 0) continue;
                var d = c.position - self.position;
                var distance = d.Length;
                if (distance > weapon.reach || distance < .001f) continue;
                float cos = self.facing.Dot(d) / distance;
                if (cos < .81915204f) continue;
                float score = (float)Math.Acos(Math.Min(1, cos)) / Cone + distance / weapon.reach;
                if (score >= top || !Forest.Clear(state.obstacles, self.position, c.position, 0)) continue;
                var move = commands[i].move;
                Point velocity = c.stun > 0 ? c.slide * Rules.Rate : !move.IsFinite ? default :
                    move.Limit(1) * (commands[i].run ? Rules.RunSpeed : Rules.Speed);
                aim = (d + velocity * (.5f * distance / weapon.speed)).Unit;
                top = score;
            }
            return aim;
        }

        void Fire(GameState state, int slot, Weapon weapon)
        {
            var c = state.players[slot];
            c.facing = Aim(state, slot, weapon);
            // Normally no more than three sparks per owner are in flight. A weapon
            // change or a new firing rate must never silently drop a projectile.
            if (state.shotCount == state.shots.Length)
                Array.Resize(ref state.shots, state.shots.Length + Rules.Slots);
            state.shots[state.shotCount++] = new Shot
            {
                owner = slot, gear = weapon.gear, at = c.position,
                direction = c.facing, remaining = weapon.reach
            };
            Emit(slot, c, Cue.Shot);
        }

        static float Entry(Point offset, Point dir, float radius)
        {
            float distance = offset.LengthSquared - radius * radius;
            if (distance <= 0) return 0;
            float projected = offset.Dot(dir);
            float discriminant = projected * projected - distance;
            if (projected <= 0 || discriminant < 0) return float.PositiveInfinity;
            return projected - (float)Math.Sqrt(discriminant);
        }

        void Fly(GameState state)
        {
            int keep = 0;
            for (int n = 0; n < state.shotCount; n++)
            {
                var shot = state.shots[n];
                var weapon = Weapons.Get(shot.gear);
                float travel = Math.Min(shot.remaining, weapon.speed / Rules.Rate);
                int target = -1;
                bool stop = shot.remaining <= travel + .0001f;
                if ((shot.at + shot.direction * travel).LengthSquared >= Forest.Radius * Forest.Radius)
                {
                    float dot = shot.at.Dot(shot.direction);
                    travel = Math.Max(0, (float)Math.Sqrt(Math.Max(0,
                        dot * dot + Forest.Radius * Forest.Radius - shot.at.LengthSquared)) - dot);
                    stop = true;
                }
                foreach (var wall in state.obstacles)
                {
                    Point d = wall.at - shot.at;
                    if (Math.Abs(d.x) > travel + wall.radius || Math.Abs(d.z) > travel + wall.radius) continue;
                    float entry = Entry(d, shot.direction, wall.radius);
                    if (entry > travel) continue;
                    travel = entry;
                    stop = true;
                }
                for (int i = 0; i < state.players.Length; i++)
                {
                    var c = state.players[i];
                    if (i == shot.owner || !c.Alive) continue;
                    float entry = Entry(c.position - shot.at, shot.direction, HitRadius);
                    if (entry > travel) continue;
                    travel = entry;
                    target = i;
                    stop = true;
                }
                shot.at += shot.direction * travel;
                shot.remaining -= travel;
                if (!stop)
                {
                    state.shots[keep++] = shot;
                    continue;
                }
                effects.Add(new Effect(shot.owner, shot.at, weapon.blast > 0 ? Cue.Burst : Cue.Impact, shot.gear));
                if (weapon.blast <= 0)
                {
                    if (target >= 0) Damage(state, shot.owner, target, shot.direction, weapon.damage);
                    continue;
                }
                for (int i = 0; i < state.players.Length; i++)
                {
                    if (i == shot.owner) continue;
                    var delta = state.players[i].position - shot.at;
                    float distance = delta.Length;
                    if (i != target && distance > weapon.blast) continue;
                    int damage = i == target ? weapon.damage :
                        (int)Math.Floor(weapon.damage * (1 - .6f * distance / weapon.blast) + .5f);
                    Damage(state, shot.owner, i, distance > .001f ? delta.Unit : shot.direction, damage);
                }
            }
            if (keep < state.shotCount) Array.Clear(state.shots, keep, state.shotCount - keep);
            state.shotCount = keep;
        }
    }
}
