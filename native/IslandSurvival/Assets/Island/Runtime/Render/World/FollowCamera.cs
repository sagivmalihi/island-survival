using Island.Simulation;
using UnityEngine;
using static Island.World.Surface;

namespace Island.World
{
    public sealed class FollowCamera
    {
        readonly Camera camera;
        readonly Landscape floor;
        Vector3 focus;
        float tilt = 11;
        float freeTime, encounter;
        // In a maze the camera rides higher and looks down, so the next turns of the
        // path show over the walls.
        // The houses of the city maze are taller than the banks, so there it rides higher still.
        float Rest => !floor.maze ? 11 : floor.realm == Realm.City ? 31 : 27;
        float Reach => !floor.maze ? 5.35f : floor.realm == Realm.City ? 6.2f : 5.6f;
        public float Yaw { get; private set; }
        public Camera Camera => camera;

        public FollowCamera(Camera camera, Landscape floor)
        {
            this.camera = camera;
            this.floor = floor;
            camera.nearClipPlane = .07f;
            camera.farClipPlane = floor.Submerged ? 63 : 150;
            var distances = new float[32];
            distances[Meadow.DetailLayer] = floor.Submerged ? 48 : 44;
            camera.layerCullDistances = distances;
            camera.clearFlags = CameraClearFlags.Skybox;
            camera.allowHDR = false;
            camera.allowMSAA = true;
        }

        public void Reset(Character c)
        {
            Yaw = Surface.Yaw(c.facing);
            focus = floor.At(c.position);
            tilt = Rest;
            freeTime = encounter = 0;
        }

        public void Rotate(Vector2 delta)
        {
            if (delta.sqrMagnitude <= 0)
                return;
            Yaw = Mathf.Repeat(Yaw + delta.x, 360);
            tilt = floor.maze ? Mathf.Clamp(tilt + delta.y, 22, 58)
                : Mathf.Clamp(tilt + delta.y, floor.realm == Realm.Forest ? 2 : -12, 42);
            freeTime = 1.6f;
        }

        public void Follow(Vector3 position, float lift, float sprint, float facing, bool walking, float dt, float proximity)
        {
            freeTime -= dt;
            if (walking && freeTime <= 0)
            {
                float delta = Mathf.DeltaAngle(Yaw, facing);
                float forward = Mathf.Max(0, Mathf.Cos(delta * Mathf.Deg2Rad));
                float turn = Mathf.Min(Mathf.Abs(delta) * 2.6f, 112 * forward);
                Yaw = Mathf.MoveTowardsAngle(Yaw, facing, dt * turn);
                tilt = Mathf.Lerp(tilt, Rest, 1 - Mathf.Exp(-dt * 2.2f));
            }
            // Keep the horizon steady enough to read the jump and its landing.
            var target = position - Vector3.up * (.8f * lift);
            if ((target - focus).sqrMagnitude > 9)
                focus = target;
            focus = Vector3.Lerp(focus, target, 1 - Mathf.Exp(-dt * 18));
            Camera.fieldOfView = 50 + 4 * sprint;
            encounter = Mathf.MoveTowards(encounter, Mathf.InverseLerp(5.3f, 1.3f, proximity), 2.7f * dt);
            var rotation = Quaternion.Euler(tilt + 12 * encounter, Yaw, 0);
            Vector3 eye = focus + Vector3.up * 1.43f - rotation * Vector3.forward * (Reach + .45f * encounter)
                - rotation * Vector3.right * (.98f + .94f * encounter);
            eye.y = Mathf.Max(eye.y, floor.Ground(Project(eye)) + 1.14f);
            Pose(eye, rotation * Quaternion.Euler(0, 7.1f + 7.8f * encounter, 0), position + Vector3.up * .81f);
        }

        public void Welcome(Vector3 actor, float t, float height, bool studio)
        {
            Camera.fieldOfView = 39;
            var rot = Quaternion.Euler(6.4f, -13 + 1.5f * Mathf.Sin(t * .28f), 0);
            float fit = Mathf.Max(1, height / 1.65f);
            Vector3 look = actor + Vector3.up * ((studio ? .69f : .82f) * fit);
            float shift = (studio ? .59f : .45f) * Camera.aspect;
            Vector3 eye = look + rot * new Vector3(shift, 0, -3.36f) * fit;
            Pose(eye, rot, look);
        }

        public void Pose(Vector3 eye, Quaternion rotation, Vector3 target)
        {
            camera.transform.SetPositionAndRotation(eye, rotation);
            Shader.SetGlobalVector("_IslandEye", eye);
            Shader.SetGlobalVector("_IslandTarget", target);
        }
    }
}
