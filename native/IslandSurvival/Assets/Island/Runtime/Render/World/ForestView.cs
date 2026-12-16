using System;
using Island.Art;
using Island.Simulation;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;
using static Island.World.Surface;

namespace Island.World
{
    public sealed class ForestView : IDisposable
    {
        public static Quaternion SunAngle => Quaternion.Euler(28, 109, 0);
        readonly Paint paint;
        readonly Horizon horizon;
        readonly Treasure treasure;
        readonly TreeCover cover = new TreeCover();
        public readonly Lagoon water;
        public readonly Effects effects;
        public readonly Actor[] actors;
        public readonly FollowCamera camera;
        public readonly Transform scene;
        public float Time { get; private set; }

        public ForestView(Transform parent, Camera view, GameState state)
        {
            paint = new Paint();
            scene = Group(parent, "The forest");
            var sun = Group(scene, "Afternoon").gameObject.AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = C(0xfff6dd);
            sun.intensity = 1;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = .82f;
            sun.shadowBias = .14f;
            sun.shadowNormalBias = .43f;
            sun.transform.rotation = SunAngle;
            RenderSettings.sun = sun;
            camera = new FollowCamera(view);
            Surface.Build(scene, paint, state);
            Bridge.Build(scene, paint);
            Woodland.Build(scene, paint, state, cover);
            Meadow.Build(scene, paint);
            Shoreline.Build(scene, paint);
            horizon = new Horizon(scene, paint);
            water = new Lagoon(scene, paint, view);
            effects = new Effects(scene, paint, water);
            var wardrobe = new Wardrobe(paint);
            actors = new[] { new Actor(scene, paint, wardrobe, "Player"), new Actor(scene, paint, wardrobe, "Fox") };
            treasure = new Treasure(Group(scene, "Finds"), paint, wardrobe, state.pickups);
            Reset(state);
        }

        public void Reset(GameState state)
        {
            water.Reset();
            effects.Reset();
            for (int i = 0; i < actors.Length; i++)
            {
                var c = state.players[i];
                actors[i].ResetPose(c.position, Yaw(c.facing), c.outfit);
            }
            camera.Reset(state.players[0]);
        }

        public void Show(GameState state, Point[] previous, float alpha, float dt)
        {
            Advance(dt);
            for (int i = 0; i < actors.Length; i++)
            {
                var c = state.players[i];
                var delta = c.position - previous[i];
                bool snap = delta.LengthSquared > 1;
                Point where = snap ? c.position : previous[i] + delta * alpha;
                actors[i].Wear(c.outfit);
                float speed = snap ? 0 : delta.Length * Rules.Rate / Rules.Speed;
                float jumpTick = c.jumpTick > 0 ? c.jumpTick - 1 + alpha : 0;
                actors[i].Show(At(where), Yaw(c.facing), speed, c.Alive, dt, c.protection, jumpTick);
                effects.Step(i, c, speed, dt);
            }
            var player = state.players[0];
            camera.Follow(actors[0].Position, actors[0].Lift, actors[0].Sprint, Yaw(player.facing),
                (previous[0] - player.position).LengthSquared > .0004f, dt,
                state.players[1].Alive ? (state.players[0].position - state.players[1].position).Length : 100);
            cover.ClearView(camera.Camera.transform.position, actors[0].Position);
            treasure.Present(state.pickups, Time, camera.Camera, false);
        }

        public void Welcome(GameState state, Outfit outfit, float yaw, float dt)
        {
            Advance(dt);
            var actor = actors[0];
            actor.Wear(outfit);
            actor.Show(At(Forest.Start), 153 + yaw + 3.5f * Mathf.Sin(Time * .81f), 0, true, dt);
            actors[1].Show(At(new Point(-1.51f, -11)), 160, 0, true, dt);
            camera.Welcome(actor.Position, Time);
            cover.ClearView(camera.Camera.transform.position, actor.Position);
            treasure.Present(state.pickups, Time, camera.Camera, true);
        }

#if UNITY_EDITOR || ISLAND_REVIEW
        // The review player can take matched stills and capture reflection maps.
        public void Compose(GameState state, float clock, Vector3 eye, Vector3 look, bool pickups)
        {
            horizon.Tick(clock);
            Shader.SetGlobalFloat("_IslandTime", clock);
            water.Advance(clock);
            cover.ClearView(eye, look);
            treasure.Present(state.pickups, clock, camera.Camera, false);
            scene.Find("Finds").gameObject.SetActive(pickups);
            water.Frame();
        }
#endif

        void Advance(float dt)
        {
            Time += dt;
            horizon.Tick(Time);
            water.Advance(Time);
            effects.Animate(dt, camera.Camera);
            Shader.SetGlobalFloat("_IslandTime", Time);
        }

        public void Dispose()
        {
            foreach (var actor in actors)
                actor.Dispose();
            water.Dispose();
            paint.Dispose();
        }
    }
}
