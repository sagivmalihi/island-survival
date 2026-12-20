using System;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;

namespace Island.World
{
    public sealed class IslandView : IDisposable
    {
        public static Quaternion SunAngle => Quaternion.Euler(28, 109, 0);
        readonly Paint paint;
        readonly Horizon horizon;
        readonly CityView city;
        readonly ReefView reef;
        readonly MazeView maze;
        readonly Landscape floor;
        public Realm Realm => floor.realm;
        public bool Maze => floor.maze;
        // Places of the maze whose land still has to follow the last push.
        public int MazeWaiting => maze?.Waiting ?? 0;
        // The slot whose hunter the camera follows. An island is always played from slot 0.
        public int Seat;
        readonly Treasure treasure;
        readonly Flights flights;
        readonly TreeCover cover = new TreeCover();
        public readonly Lagoon water;
        public readonly Effects effects;
        public readonly Actor[] actors;
        public readonly Portraits portraits;
        public readonly FollowCamera camera;
        public readonly Transform scene;
        public float Time { get; private set; }

        public IslandView(Transform parent, Camera view, GameState state)
        {
            paint = new Paint();
            floor = new Landscape(state.realm, state.mode == Mode.Maze);
            Shader.SetGlobalFloat("_IslandWorld", (float)state.realm);
            Shader.SetGlobalFloat("_IslandMaze", floor.maze ? 1 : 0);
            Shader.SetGlobalFloat("_IslandRadius", Forest.Radius);
            scene = Group(parent, state.realm.ToString());
            var sun = Group(scene, "Afternoon").gameObject.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = C(0xfff6dd);
            sun.intensity = 1;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = .82f;
            sun.shadowBias = .14f;
            sun.shadowNormalBias = .43f;
            sun.transform.rotation = state.realm switch
            {
                Realm.City => Quaternion.Euler(41, 34, 0),
                Realm.Reef => Quaternion.Euler(63, 142, 0),
                _ => SunAngle
            };
            // Between walls a low sun would leave every path in shade. In a maze the sun
            // stands higher and across the grid, so each path keeps a lit side.
            if (floor.maze)
                sun.transform.rotation = state.realm switch
                {
                    Realm.City => Quaternion.Euler(57, 38, 0),
                    Realm.Reef => Quaternion.Euler(66, 142, 0),
                    _ => Quaternion.Euler(54, 128, 0)
                };
            if (floor.Submerged)
                sun.color = C(0xd2fbff);
            RenderSettings.sun = sun;
            camera = new FollowCamera(view, floor);
            if (floor.maze)
                maze = new MazeView(scene, paint, state);
            else switch (state.realm)
            {
                case Realm.Forest:
                    Surface.Build(scene, paint, state);
                    Bridge.Build(scene, paint);
                    Woodland.Build(scene, paint, state, cover);
                    Meadow.Build(scene, paint);
                    Shoreline.Build(scene, paint);
                    horizon = new Horizon(scene, paint);
                    water = new Lagoon(scene, paint, view);
                    break;
                case Realm.Reef:
                    reef = new ReefView(scene, paint, state);
                    break;
                case Realm.City:
                    city = new CityView(scene, paint, state);
                    break;
            }
            effects = new Effects(scene, paint, water, floor);
            var wardrobe = new Wardrobe(paint);
            portraits = new Portraits(paint, wardrobe);
            flights = new Flights(scene, paint, wardrobe.arsenal, floor);
            actors = new Actor[state.players.Length];
            for (int i = 0; i < actors.Length; i++)
                actors[i] = new Actor(scene, paint, wardrobe, i == 0 ? "Player" : i == 1 ? "Rival" : "Rival " + i, floor,
                    state.players[i].outfit, state.players[i].design);
            treasure = new Treasure(Group(scene, "Finds"), paint, wardrobe, state.pickups, floor);
            Reset(state);
        }

        public void Reset(GameState state)
        {
            water?.Reset();
            effects.Reset();
            flights.Hide();
            for (int i = 0; i < actors.Length; i++)
            {
                var c = state.players[i];
                actors[i].ResetPose(c.position, Yaw(c.facing), c.outfit, c.design);
            }
            camera.Reset(state.players[Seat]);
        }

        public void Show(GameState state, Point[] previous, float alpha, float dt)
        {
            Advance(dt);
            var player = state.players[Seat];
            float nearest = 100 * 100;
            for (int i = 0; i < actors.Length; i++)
            {
                var c = state.players[i];
                var delta = c.position - previous[i];
                bool snap = delta.LengthSquared > 1;
                Point where = snap ? c.position : previous[i] + delta * alpha;
                actors[i].Wear(c.outfit, c.design);
                float speed = snap ? 0 : delta.Length * Rules.Rate / Rules.Speed;
                float jumpTick = c.jumpTick > 0 ? c.jumpTick - 1 + alpha : 0;
                actors[i].Show(floor.At(where), Yaw(c.facing), speed, c.Alive, dt, c.protection, jumpTick, c.gear);
                float distance = (c.position - player.position).LengthSquared;
                if (i != Seat && c.Alive) nearest = Mathf.Min(nearest, distance);
                if (distance < 29 * 29) effects.Step(i, c, speed, dt);
            }
            flights.Show(state, alpha);
            // The island camera leans in when a rival comes close. Hunters do not fight.
            var mine = actors[Seat];
            camera.Follow(mine.Position, mine.Lift, mine.Sprint, Yaw(player.facing),
                (previous[Seat] - player.position).LengthSquared > .0004f, dt,
                floor.maze ? 100 : Mathf.Sqrt(nearest));
            Scenery(Time, camera.Camera.transform.position, mine.Position);
            treasure.Present(state.pickups, Time, camera.Camera, false);
            maze?.Present(state, Time, camera.Camera, mine.Position, Seat);
        }

        public void Welcome(GameState state, Outfit outfit, float yaw, float dt, Design design = default, bool studio = false, float previewJump = 0)
        {
            Advance(dt);
            flights.Hide();
            for (int i = 2; i < actors.Length; i++)
                if (actors[i].root.gameObject.activeSelf) actors[i].root.gameObject.SetActive(false);
            var actor = actors[0];
            actor.Wear(outfit, design);
            // A long body stands three-quarters on, so its flank and tail show too.
            actor.Show(floor.At(Forest.Start), (actor.Fours ? 124 : 153) + yaw + 3.5f * Mathf.Sin(Time * .81f), 0, true, dt,
                jumpTick: previewJump, liftScale: .31f);
            actors[1].Show(floor.At(new Point(-1.51f, -11)), 160, 0, !studio && Realm == Realm.Forest, dt);
            float size = actor.Height + (floor.Submerged ? .27f : 0);
            bool wings = outfit == Outfit.Custom &&
                design.back is Back.Butterfly or Back.Feather or Back.Fairy or Back.Bat;
            if (wings) size = Mathf.Max(size, 2.06f);
            if (studio)
            {
                size = Mathf.Max(size + .29f, 2.16f);
                // Keep the turntable steady as the pen crosses the drawing pad.
                // Reserve room for the glow even with the model facing away.
                if (design.HasAntennae) size = Mathf.Max(size, 2.71f);
            }
            camera.Welcome(floor.At(Forest.Start, studio ? actor.Lift * .36f : 0), Time, size, studio);
            Scenery(Time, camera.Camera.transform.position, actor.Position);
            treasure.Present(state.pickups, Time, camera.Camera, true, studio || Realm != Realm.Forest);
        }

#if UNITY_EDITOR || ISLAND_REVIEW
        // The review player can take matched stills and capture reflection maps.
        public void Compose(GameState state, float clock, Vector3 eye, Vector3 look, bool pickups)
        {
            Shader.SetGlobalFloat("_IslandTime", clock);
            water?.Advance(clock);
            Scenery(clock, eye, look);
            treasure.Present(state.pickups, clock, camera.Camera, false);
            maze?.Present(state, clock, camera.Camera, look, Seat);
            scene.Find("Finds").gameObject.SetActive(pickups);
            water?.Frame();
        }
#endif

        void Scenery(float time, Vector3 eye, Vector3 target)
        {
            horizon?.Tick(time);
            if (Realm == Realm.Forest)
                cover.ClearView(eye, target);
            reef?.Tick(time, eye, target);
            city?.Tick(time, eye, target);
        }

        void Advance(float dt)
        {
            Time += dt;
            water?.Advance(Time);
            effects.Animate(dt, camera.Camera);
            Shader.SetGlobalFloat("_IslandTime", Time);
        }

        public void Dispose()
        {
            foreach (var actor in actors)
                actor.Dispose();
            portraits.Dispose();
            water?.Dispose();
            maze?.Dispose();
            paint.Dispose();
            Shader.SetGlobalFloat("_IslandWorld", 0);
            Shader.SetGlobalFloat("_IslandMaze", 0);
            if (scene)
            {
                scene.gameObject.SetActive(false);
                UnityEngine.Object.Destroy(scene.gameObject);
            }
        }
    }
}
