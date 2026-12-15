namespace Island.Simulation
{
    public sealed class Brain
    {
        readonly Navigation path = new Navigation();

        // Keep a welcoming view down the first bridge. After a short head start the fox
        // actively searches, even if the other player is standing still.
        public Intent Decide(GameState state, int slot)
        {
            var self = state.players[slot];
            if (!self.Alive)
                return default;
            Character nearest = null;
            float distance = float.MaxValue;
            foreach (var other in state.players)
            {
                if (other == self || !other.Alive)
                    continue;
                float d = (other.position - self.position).Length;
                if (d >= distance)
                    continue;
                distance = d;
                nearest = other;
            }
            if (nearest == null || (state.tick < Rules.Rate * 12 && distance > 7.5f))
                return default;

            var toward = (nearest.position - self.position).Unit;
            float reach = self.gear == Gear.Hammer ? 2.3f : 2;
            int phase = (state.tick + slot * 9) % 49;
            bool close = distance < reach && Forest.Clear(state.obstacles, self.position, nearest.position, 0);
            // Leave time to respond between swings.
            if (close)
                return new Intent
                {
                    move = toward * 0.06f,
                    attack = phase >= 36 && phase < 43 && nearest.protection < 2
                };

            var direction = path.Toward(state.obstacles, self.position, nearest.position);
            return new Intent { move = direction * (distance > 6 ? 0.64f : 0.49f) };
        }
    }
}
