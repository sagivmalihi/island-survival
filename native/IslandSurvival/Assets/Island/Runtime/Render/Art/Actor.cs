using System;
using System.Linq;
using Island.Simulation;
using Island.World;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.Art
{
    public sealed class Wardrobe
    {
        public readonly GameObject rig;
        public readonly AnimationClip idle, run;
        public readonly Mesh dragon, fox, spot;

        public Wardrobe(Paint paint)
        {
            const string source = "Models/IslandDragon";
            rig = Resources.Load<GameObject>(source);
            var baseSkin = rig.GetComponentInChildren<SkinnedMeshRenderer>();
            var foxSkin = Resources.Load<GameObject>("Models/IslandFox").GetComponentInChildren<SkinnedMeshRenderer>();
            var clips = Resources.LoadAll<AnimationClip>(source);
            idle = clips.Single(c => c.name == "Idle");
            run = clips.Single(c => c.name == "Scamper");
            dragon = baseSkin.sharedMesh;
            fox = foxSkin.sharedMesh;
            // The animation curves address the dragon hierarchy, so never replace the rig.
            if (baseSkin.bones.Length != 15 || foxSkin.bones.Length != baseSkin.bones.Length)
                throw new InvalidOperationException("The island costumes need the same 15 joints");
            var bind = dragon.bindposes;
            var other = fox.bindposes;
            for (int i = 0; i < baseSkin.bones.Length; i++)
                if (baseSkin.bones[i].name != foxSkin.bones[i].name || bind[i] != other[i])
                    throw new InvalidOperationException("Costume bind mismatch at " + baseSkin.bones[i].name);

            var blob = new Batch();
            blob.Face(new Vector3(-1, 0, -1), new Vector3(-1, 0, 1), new Vector3(1, 0, 1), new Vector3(1, 0, -1),
                new Color(.22f, .12f, .24f, .46f));
            spot = blob.Bake(paint, "Contact shadow");
        }
    }

    public sealed class Actor : IDisposable
    {
        public readonly Transform root;
        public readonly SkinnedMeshRenderer skin;
        readonly Transform blob, model, swing;
        readonly Wardrobe wardrobe;
        readonly PlayableGraph graph;
        readonly AnimationMixerPlayable mixer;
        readonly AnimationClipPlayable runClip;
        readonly Material fabric;
        readonly Transform sword, hammer;
        readonly Transform thighL, thighR, shinL, shinR, armL, armR;
        float stride, clock, flash, pop, swipe, landing;
        public Outfit Costume { get; private set; }
        public float Facing { get; private set; }
        public Vector3 Position => root.position;
        public float Lift { get; private set; }
        public float Sprint { get; private set; }

        public Actor(Transform parent, Paint paint, Wardrobe wardrobe, string name)
        {
            this.wardrobe = wardrobe;
            root = Group(parent, name);
            blob = Place(root, "Soft shadow", wardrobe.spot, paint.shadow, false);
            model = UnityEngine.Object.Instantiate(wardrobe.rig, root).transform;
            skin = model.GetComponentInChildren<SkinnedMeshRenderer>();
            var bones = skin.bones;
            Transform Bone(string joint) => bones.Single(b => b.name == joint);
            thighL = Bone("ThighL");
            thighR = Bone("ThighR");
            shinL = Bone("ShinL");
            shinR = Bone("ShinR");
            armL = Bone("ArmL");
            armR = Bone("ArmR");
            fabric = paint.Track(new Material(paint.pet));
            skin.sharedMaterial = fabric;
            skin.updateWhenOffscreen = false;
            skin.localBounds = new Bounds(new Vector3(0, .79f, -.1f), Vector3.one * 2.5f);
            var animator = model.GetComponent<Animator>();
            animator.applyRootMotion = false;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            graph = PlayableGraph.Create("Island " + name);
            graph.SetTimeUpdateMode(DirectorUpdateMode.Manual);
            var output = AnimationPlayableOutput.Create(graph, "Outfit", animator);
            mixer = AnimationMixerPlayable.Create(graph, 2);
            output.SetSourcePlayable(mixer);
            var idle = AnimationClipPlayable.Create(graph, wardrobe.idle);
            runClip = AnimationClipPlayable.Create(graph, wardrobe.run);
            graph.Connect(idle, 0, mixer, 0);
            graph.Connect(runClip, 0, mixer, 1);
            mixer.SetInputWeight(0, 1);
            graph.Play();
            graph.Evaluate(0);
            swing = Group(root, "Swing");
            sword = Treasure.MakeGear(paint, swing, Gear.Sword);
            hammer = Treasure.MakeGear(paint, swing, Gear.Hammer);
            swing.gameObject.SetActive(false);
        }

        public void Wear(Outfit outfit)
        {
            if (Costume == outfit)
                return;
            skin.sharedMesh = outfit == Outfit.Fox ? wardrobe.fox : wardrobe.dragon;
            Costume = outfit;
        }

        public void React(Cue cue, Gear gear)
        {
            if (cue == Cue.Hit)
                flash = .23f;
            if (cue == Cue.Spawn || cue == Cue.Swap || cue == Cue.Arrive)
                pop = .32f;
            if (cue == Cue.Land)
                landing = .16f;
            if (cue == Cue.Jump || cue == Cue.Arrive || cue == Cue.Spawn)
                landing = 0;
            if (cue != Cue.Swing)
                return;
            swipe = .31f;
            sword.gameObject.SetActive(gear == Gear.Sword);
            hammer.gameObject.SetActive(gear == Gear.Hammer);
        }

        public void ResetPose(Point at, float facing, Outfit costume)
        {
            Wear(costume);
            Facing = facing;
            root.position = Surface.At(at);
            root.localRotation = Quaternion.Euler(0, facing, 0);
            stride = flash = pop = swipe = landing = Sprint = Lift = 0;
            swing.gameObject.SetActive(false);
        }

        public void Show(Vector3 at, float angle, float speed, bool alive, float dt, int shield = 0, float jumpTick = 0)
        {
            Lift = Rules.Elevation(jumpTick);
            float fast = Mathf.InverseLerp(1, Rules.RunSpeed / Rules.Speed, speed);
            Sprint = Mathf.MoveTowards(Sprint, fast, dt * 5);
            if (root.gameObject.activeSelf != alive)
                root.gameObject.SetActive(alive);
            if (!alive)
            {
                // The camera keeps following this point until respawn.
                root.position = at;
                return;
            }
            clock += dt;
            Facing = Mathf.LerpAngle(Facing, angle, 1 - Mathf.Exp(-dt * 19));
            float air = Lift / Rules.JumpApex;
            root.SetPositionAndRotation(at + Vector3.up * Lift, Quaternion.Euler(0, Facing, 0));
            blob.position = at + Vector3.up * .026f;
            blob.localScale = new Vector3(.65f, 1, .53f) * (1 - .34f * air);
            blob.rotation = Quaternion.FromToRotation(Vector3.up, Surface.Normal(Surface.Project(at)));
            flash = Mathf.Max(0, flash - dt);
            pop = Mathf.Max(0, pop - dt);
            swipe = Mathf.Max(0, swipe - dt);
            landing = Mathf.Max(0, landing - dt);
            float squash = Mathf.Sin(Mathf.PI * landing / .16f);
            float bounce = Mathf.Sin(Mathf.PI * pop / .32f);
            float hurt = Mathf.Sin(flash / .23f * Mathf.PI);
            float light = shield > 0 ? .14f + .08f * Mathf.Sin(clock * 14) : 0;
            fabric.SetFloat("_Flash", Mathf.Max(hurt * .86f, light));
            float stretch = 1 + .06f * squash;
            model.localScale = new Vector3(stretch, 1 - .11f * squash, stretch) * (1 + .11f * bounce);
            model.localPosition = Vector3.up * (.12f * bounce + .12f * hurt);
            float swingArc = swipe / .31f;
            float lean = 7 * Sprint * (1 - air) + (2 * jumpTick / Rules.JumpTicks - 1) * 16 * air;
            model.localRotation = Quaternion.Euler(lean - 11 * hurt, 22 * Mathf.Sin(swingArc * 2 * Mathf.PI), -8 * hurt);
            swing.gameObject.SetActive(swipe > 0);
            if (swipe > 0)
            {
                swing.localRotation = Quaternion.Euler(0, Mathf.Lerp(-87, 74, swingArc), 0);
                var tip = hammer.gameObject.activeSelf ? hammer : sword;
                tip.localPosition = new Vector3(.16f, .64f, .52f);
                tip.localRotation = Quaternion.Euler(76, 0, -8);
            }
            stride = Mathf.MoveTowards(stride, Mathf.Clamp01(speed * 2.5f), dt * 8);
            mixer.SetInputWeight(0, 1 - stride);
            mixer.SetInputWeight(1, stride);
            runClip.SetSpeed(Mathf.Lerp(.8f, 1.32f, speed) + .48f * Sprint);
            graph.Evaluate(dt);
            if (air > 0)
                Tuck(Mathf.Min(1, air * 1.5f));
        }

        // Blend from the current stride to bent knees and arms out for balance.
        // The shared skeleton means a mid-air costume swap keeps the same pose.
        void Tuck(float weight)
        {
            void Bend(Transform bone, float pitch, float roll = 0) =>
                bone.localRotation = Quaternion.Slerp(bone.localRotation, Quaternion.Euler(pitch, 0, roll), weight);
            Bend(thighL, -64);
            Bend(thighR, -39);
            Bend(shinL, 91);
            Bend(shinR, 74);
            Bend(armL, -20, -56);
            Bend(armR, -20, 56);
        }

        public void Dispose()
        {
            if (graph.IsValid())
                graph.Destroy();
        }
    }
}
