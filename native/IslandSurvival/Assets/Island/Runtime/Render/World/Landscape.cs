using Island.Simulation;
using UnityEngine;

namespace Island.World
{
    // Keep the actor, camera, contacts and pickups on the same visible floor.
    // No selected world is kept in a static field or passed back to the simulation.
    public readonly struct Landscape
    {
        public readonly Realm realm;
        // A treasure maze keeps the look of its world and has its own, nearly level floor.
        public readonly bool maze;
        public Landscape(Realm realm, bool maze = false)
        {
            this.realm = realm;
            this.maze = maze;
        }

        public bool Submerged => realm == Realm.Reef;

        public float Ground(Point p) => maze ? MazeLand.Ground(p) : realm switch
        {
            Realm.Reef => ReefView.Ground(p),
            Realm.City => CityView.Ground(p),
            _ => Surface.Ground(p)
        };

        public Vector3 At(Point p, float up = 0) => realm == Realm.Forest && !maze
            ? Surface.At(p, up) : new Vector3(p.x, Ground(p) + up, p.z);

        public Vector3 Normal(Point p)
        {
            if (realm == Realm.Forest && !maze)
                return Surface.Normal(p);
            const float d = .085f;
            var x = new Point(d, 0);
            var z = new Point(0, d);
            return new Vector3(Ground(p - x) - Ground(p + x), d * 2, Ground(p - z) - Ground(p + z)).normalized;
        }
    }
}
