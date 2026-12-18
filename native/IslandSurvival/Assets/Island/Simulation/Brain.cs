namespace Island.Simulation
{
    // The same routine can drive any missing command. Names, outfits, and
    // ownership of the controller have no influence on a decision.
    public sealed class Brain
    {
        readonly Navigation path = new Navigation();
        readonly MazeBrain hunter = new MazeBrain();

        public Intent Decide(GameState state, int slot)
        {
            if (state.mode == Mode.Maze) return hunter.Decide(state, slot);
            var self = state.players[slot];
            if (!self.Alive || self.stun > 0) return default;
            Character nearest = null;
            float best = float.MaxValue;
            foreach (var other in state.players)
            {
                if (other == self || !other.Alive) continue;
                float d = (other.position - self.position).Length;
                // Finish close duels. Give stationary opponents gradually more
                // weight so a campsite away from the main road is still contested.
                float score = d < 3 ? d : d / (1 + System.Math.Min(6, other.rest / (float)(Rules.Rate * 6)));
                if (score >= best) continue;
                best = score;
                nearest = other;
            }
            if (nearest == null) return default;
            Point delta = nearest.position - self.position;
            float distance = delta.Length;
            var toward = delta.Unit;
            // The first encounter waits until the player approaches the entrance.
            if (state.tick < Rules.Rate * 12 && distance > 7.5f &&
                (self.position - Forest.Rival).LengthSquared < .1f) return default;
            var weapon = Weapons.Get(self.gear);
            float reach = weapon.Ranged ? weapon.reach * .82f : weapon.reach + .2f;
            if (distance < reach && Forest.Clear(state.obstacles, self.position, nearest.position, 0))
            {
                // A deliberate wind-up leaves time to dodge a shot on touch.
                int cycle = weapon.Ranged ? (self.gear == Gear.Wand ? 34 : 55) : 49;
                int phase = (state.tick + slot * 9) % cycle;
                bool fire = phase >= cycle - 13 && phase < cycle - 6 && nearest.protection < 2;
                var motion = toward * .06f;
                if (weapon.Ranged && phase < cycle / 2 && distance > 3)
                    motion = toward.Right * (slot % 2 == 0 ? .32f : -.32f);
                return new Intent { move = motion, attack = fire };
            }

            // Detour for a visible upgrade, but never turn away from a close threat.
            var destination = nearest.position;
            if (distance > 8)
            {
                float range = 8 * 8;
                foreach (var pickup in state.pickups)
                {
                    if (!pickup.active || pickup.kind <= PickupKind.Teleport || Weapons.For(pickup.kind) <= self.gear) continue;
                    float gap = (pickup.at - self.position).LengthSquared;
                    if (gap >= range || !Forest.Clear(state.obstacles, self.position, pickup.at, Rules.Body)) continue;
                    destination = pickup.at;
                    range = gap;
                }
            }
            var dir = path.Toward(state.obstacles, self.position, destination, slot);
            return new Intent { move = dir * (distance > 6 ? .64f : .49f), run = distance > 21 };
        }
    }
}
