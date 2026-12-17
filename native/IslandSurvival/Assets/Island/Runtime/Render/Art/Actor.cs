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
        public readonly Mesh spot;
        internal readonly Arsenal arsenal;
        readonly Mesh[] skins = new Mesh[(int)Outfit.Custom];
        readonly Transform[] joints;
        readonly Matrix4x4[] bind;
        public readonly float closedEyes;

        public Wardrobe(Paint paint)
        {
            const string source = "Models/IslandDragon";
            rig = Resources.Load<GameObject>(source);
            var baseSkin = rig.GetComponentInChildren<SkinnedMeshRenderer>();
            var clips = Resources.LoadAll<AnimationClip>(source);
            idle = clips.Single(c => c.name == "Idle");
            run = clips.Single(c => c.name == "Scamper");
            skins[(int)Outfit.Dragon] = baseSkin.sharedMesh;
            joints = baseSkin.bones;
            bind = baseSkin.sharedMesh.bindposes;
            // glTFast imports Blink with a full weight of 1. Some importers use 100.
            closedEyes = baseSkin.sharedMesh.GetBlendShapeFrameWeight(0, 0);

            var blob = new Batch();
            blob.Face(new Vector3(-1, 0, -1), new Vector3(-1, 0, 1), new Vector3(1, 0, 1), new Vector3(1, 0, -1),
                new Color(.22f, .12f, .24f, .46f));
            spot = blob.Bake(paint, "Contact shadow");
            arsenal = new Arsenal(paint);
        }

        // Load each body once, on first use. The animation curves always address
        // the same joints. No new Animator or graph is needed for a new design.
        public Mesh Skin(Outfit outfit)
        {
            ref var mesh = ref skins[(int)outfit];
            if (mesh)
                return mesh;
            var asset = Load<GameObject>("Models/Island" + outfit);
            var renderer = asset.GetComponentInChildren<SkinnedMeshRenderer>();
            var skeleton = renderer.bones;
            var poses = renderer.sharedMesh.bindposes;
            if (joints.Length != 15 || skeleton.Length != joints.Length || poses.Length != bind.Length)
                throw new InvalidOperationException("Missing island costume joints on " + outfit);
            for (int i = 0; i < joints.Length; i++)
                if (joints[i].name != skeleton[i].name || bind[i] != poses[i])
                    throw new InvalidOperationException("Costume bind mismatch at " + joints[i].name);
            if (renderer.sharedMesh.blendShapeCount != 1 ||
                renderer.sharedMesh.GetBlendShapeFrameWeight(0, 0) != closedEyes)
                throw new InvalidOperationException("Unexpected Blink shape on " + outfit);
            mesh = renderer.sharedMesh;
            return mesh;
        }
    }

    public sealed class Actor : IDisposable
    {
        public readonly Transform root;
        public readonly SkinnedMeshRenderer skin;
        readonly Transform blob, model, swing;
        readonly Wardrobe wardrobe;
        readonly Landscape floor;
        readonly Tailoring tailoring;
        Design design;
        readonly PlayableGraph graph;
        readonly AnimationMixerPlayable mixer;
        readonly AnimationClipPlayable runClip;
        readonly Material fabric, contact;
        readonly MeshFilter tool;
        Gear displayed;
        float recoil;
        readonly Transform head, tail, tailTip, thighL, thighR, shinL, shinR, footL, footR, armL, armR, wingL, wingR;
        readonly float blinkPhase;
        static readonly int LeftFoot = Shader.PropertyToID("_LeftFoot");
        static readonly int RightFoot = Shader.PropertyToID("_RightFoot");
        float stride, clock, flash, pop, swipe, landing, blink;
        public Outfit Costume { get; private set; }
        public float Height { get; private set; } = 1.56f;
        public float Facing { get; private set; }
        public Vector3 Position => root.position;
        public float Lift { get; private set; }
        public float Sprint { get; private set; }

        public Actor(Transform parent, Paint paint, Wardrobe wardrobe, string name, Landscape floor)
        {
            this.floor = floor;
            this.wardrobe = wardrobe;
            root = Group(parent, name);
            contact = paint.Track(new Material(paint.shadow));
            blob = Place(root, "Soft shadow", wardrobe.spot, contact, false);
            model = UnityEngine.Object.Instantiate(wardrobe.rig, root).transform;
            skin = model.GetComponentInChildren<SkinnedMeshRenderer>();
            var bones = skin.bones;
            Transform Bone(string joint) => bones.Single(b => b.name == joint);
            head = Bone("Hood");
            tail = Bone("Tail");
            tailTip = Bone("Tip");
            thighL = Bone("ThighL");
            thighR = Bone("ThighR");
            shinL = Bone("ShinL");
            shinR = Bone("ShinR");
            footL = Bone("FootL");
            footR = Bone("FootR");
            armL = Bone("ArmL");
            armR = Bone("ArmR");
            wingL = Bone("WingL");
            wingR = Bone("WingR");
            blinkPhase = name == "Player" ? 0 : 1.37f;
            fabric = paint.Track(new Material(paint.pet));
            skin.sharedMaterial = fabric;
            tailoring = new Tailoring(paint, fabric, head, Bone("Chest"), wingL, wingR, root, tail);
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
            tool = Place(swing, "Equipped", wardrobe.arsenal.Tool(Gear.Sword), paint.gold, false).GetComponent<MeshFilter>();
            swing.gameObject.SetActive(false);
        }

        public void Wear(Outfit outfit, Design custom = default)
        {
            if (Costume == outfit && (outfit != Outfit.Custom || design.Equals(custom)))
                return;
            if (outfit == Outfit.Custom && !custom.Valid)
                throw new ArgumentException("A custom outfit needs a valid design");
            design = outfit == Outfit.Custom ? custom : default;
            Outfit body = outfit == Outfit.Custom ? custom.body : outfit;
            skin.sharedMesh = wardrobe.Skin(body);
            Height = tailoring.Fit(body, design);
            Costume = outfit;
            blink = -1;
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
            if (cue == Cue.Shot) recoil = .18f;
            if (cue == Cue.Swing)
            {
                swipe = .31f;
                Equip(gear);
            }
        }

        void Equip(Gear gear)
        {
            if (displayed == gear) return;
            displayed = gear;
            tool.sharedMesh = wardrobe.arsenal.Tool(gear);
        }

        public void ResetPose(Point at, float facing, Outfit costume, Design custom = default)
        {
            Wear(costume, custom);
            Facing = facing;
            root.position = floor.At(at);
            root.localRotation = Quaternion.Euler(0, facing, 0);
            stride = flash = pop = swipe = recoil = landing = Sprint = Lift = 0;
            swing.gameObject.SetActive(false);
        }

        public void Show(Vector3 at, float angle, float speed, bool alive, float dt, int shield = 0, float jumpTick = 0, Gear gear = Gear.Sword, float liftScale = 1)
        {
            float elevation = Rules.Elevation(jumpTick);
            Lift = elevation * liftScale;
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
            float air = elevation / Rules.JumpApex;
            float swim = floor.Submerged ? Mathf.Lerp(.18f, .25f, stride) + .061f * Mathf.Sin(clock * 3.4f + blinkPhase) : 0;
            root.SetPositionAndRotation(at + Vector3.up * (Lift + swim), Quaternion.Euler(0, Facing, 0));
            flash = Mathf.Max(0, flash - dt);
            pop = Mathf.Max(0, pop - dt);
            swipe = Mathf.Max(0, swipe - dt);
            landing = Mathf.Max(0, landing - dt);
            float squash = Mathf.Sin(Mathf.PI * landing / .16f);
            float bounce = Mathf.Sin(Mathf.PI * pop / .32f);
            float hurt = Mathf.Sin(flash / .23f * Mathf.PI);
            float protection = shield > 0 ? .61f + .33f * Mathf.Sin(clock * 11) : 0;
            fabric.SetFloat("_Protection", protection);
            fabric.SetFloat("_Flash", hurt * .86f);
            float stretch = 1 + .06f * squash;
            model.localScale = new Vector3(stretch, 1 - .11f * squash, stretch) * (1 + .11f * bounce);
            model.localPosition = Vector3.up * (.12f * bounce + .12f * hurt);
            float swingArc = swipe / .31f;
            float lean = 7 * Sprint * (1 - air) + (2 * jumpTick / Rules.JumpTicks - 1) * 16 * air;
            if (floor.Submerged)
                lean += 5 + 21 * stride + 3 * Mathf.Sin(clock * 4);
            model.localRotation = Quaternion.Euler(lean - 11 * hurt, 22 * Mathf.Sin(swingArc * 2 * Mathf.PI), -8 * hurt);
            recoil = Mathf.Max(0, recoil - dt);
            bool ranged = Weapons.Get(gear).Ranged;
            bool visible = swipe > 0 || ranged;
            if (swing.gameObject.activeSelf != visible) swing.gameObject.SetActive(visible);
            var tip = tool.transform;
            if (swipe > 0)
            {
                swing.localRotation = Quaternion.Euler(0, Mathf.Lerp(-87, 74, swingArc), 0);
                tip.localPosition = new Vector3(.16f, .64f, .52f);
                tip.localRotation = Quaternion.Euler(76, 0, -8);
            }
            else if (ranged)
            {
                Equip(gear);
                float kick = Mathf.Sin(recoil * Mathf.PI / .18f);
                float bob = .032f * Mathf.Sin(clock * 8) * stride;
                swing.localRotation = Quaternion.identity;
                // Carry on the shoulder nearest the follow camera. At rest
                // the nose points out past the silhouette, then sights forward.
                float aim = Mathf.Clamp01(recoil * 10);
                float tilt = gear == Gear.Wand ? -44 : gear == Gear.Bow ? -5 : -21;
                tip.localPosition = new Vector3(-.386f, .627f + bob, .208f - .123f * kick);
                tip.localRotation = Quaternion.Euler(Mathf.Lerp(tilt, -4, aim) - 14 * kick,
                    Mathf.Lerp(-23, 2, aim), gear == Gear.Bow ? 24 : 7);
            }
            stride = Mathf.MoveTowards(stride, Mathf.Clamp01(speed * 2.5f), dt * 8);
            mixer.SetInputWeight(0, 1 - stride);
            mixer.SetInputWeight(1, stride);
            runClip.SetSpeed(Mathf.Lerp(.8f, 1.32f, speed) + .48f * Sprint);
            graph.Evaluate(dt);
            // Idle has no leg tracks. A jump or a reset between poses must
            // release the last knee bend even when the mixer skips Scamper.
            if (stride == 0)
            {
                thighL.localRotation = shinL.localRotation = footL.localRotation = Quaternion.identity;
                thighR.localRotation = shinR.localRotation = footR.localRotation = Quaternion.identity;
            }
            Expression(hurt);
            if (floor.Submerged)
                Paddle();
            if (air > 0)
                Tuck(Mathf.Min(1, air * 1.5f));
            if (ranged)
            {
                var paw = armL.localPosition.x < 0 ? armL : armR;
                paw.localRotation = Quaternion.Slerp(paw.localRotation,
                    Quaternion.Euler(-57, 0, -28), .86f);
            }
            // These joints have tracks in both clips. Apply after sampling,
            // so a jump cannot accumulate rotation or disturb the next stride.
            float pitch = Mathf.Sin(Batch.Tau * jumpTick / Rules.JumpTicks);
            head.localRotation *= Quaternion.Euler(8 * pitch + 6 * squash, 0, -5 * air);
            tail.localRotation *= Quaternion.Euler(26 * air - 14 * pitch - 11 * squash, 0, 0);
            tailTip.localRotation *= Quaternion.Euler(16 * pitch - 7 * squash, 0, 0);
            wingL.localRotation *= Quaternion.Euler(0, 28 * pitch, 17 * squash);
            wingR.localRotation *= Quaternion.Euler(0, -28 * pitch, -17 * squash);
            GroundContact(at, air);
            if (Costume == Outfit.Custom)
                tailoring.Animate(clock, stride, air, pitch, squash);
        }

        // Swim along the reef contour. The two sides alternate recovery and
        // extension, then blend back into the shared jump pose for a kick up.
        void Paddle()
        {
            float phase = (float)runClip.GetTime() * (Batch.Tau / wardrobe.run.length);
            float swing = 29 * stride * Mathf.Sin(phase);
            float wave = 7 * Mathf.Sin(clock * 3);
            thighL.localRotation = Quaternion.Euler(15 + swing + wave, 0, 7);
            thighR.localRotation = Quaternion.Euler(15 - swing - wave, 0, -7);
            shinL.localRotation = Quaternion.Euler(36 - .7f * swing, 0, 0);
            shinR.localRotation = Quaternion.Euler(36 + .7f * swing, 0, 0);
            footL.localRotation = footR.localRotation = Quaternion.Euler(27, 0, 0);
            float rise = 32 * stride * Mathf.Cos(phase * .5f);
            armL.localRotation = Quaternion.Euler(-9 - rise, 0, -51 + wave);
            armR.localRotation = Quaternion.Euler(-9 + rise, 0, 51 - wave);
        }

        // Project the soles into the same sloping ground plane as the body
        // shadow. Each contact fades separately as its leg lifts in a stride.
        void GroundContact(Vector3 at, float air)
        {
            var slope = Quaternion.FromToRotation(Vector3.up, floor.Normal(Surface.Project(at)));
            blob.SetPositionAndRotation(at + Vector3.up * .026f, slope * root.rotation);
            blob.localScale = new Vector3(.83f, 1, .78f) * (1 - .2f * air);
            Vector4 Sole(Transform foot)
            {
                // Roll the contact from heel to toe. The ankle can be high
                // while the toe is still pushing against the ground.
                var heel = blob.InverseTransformPoint(foot.TransformPoint(new Vector3(0, -.106f, -.077f)));
                var toe = blob.InverseTransformPoint(foot.TransformPoint(new Vector3(0, -.106f, .196f)));
                var p = Vector3.Lerp(heel, toe, .5f + 4.4f * (heel.y - toe.y));
                float press = Mathf.SmoothStep(1, 0, Mathf.InverseLerp(.01f, .14f, p.y));
                return new Vector4(p.x, p.z, press, 1 - .7f * air);
            }
            contact.SetVector(LeftFoot, Sole(footL));
            contact.SetVector(RightFoot, Sole(footR));
        }

        // A quick close, a pause, then a gentler release. The occasional
        // double blink has its own rhythm independent of the looping stride.
        void Expression(float hurt)
        {
            static float Close(float t) => Mathf.SmoothStep(0, 1, Mathf.Min(t * 15, (.205f - t) * 9.4f));
            float t = (clock + blinkPhase) % 10.94f;
            float eyes = Mathf.Max(Close(t - 2.81f), Mathf.Max(Close(t - 6.74f), Close(t - 7.08f)));
            eyes = Mathf.Max(eyes, Mathf.Clamp01(hurt * 1.36f));
            if (eyes != blink)
            {
                blink = eyes;
                skin.SetBlendShapeWeight(0, blink * wardrobe.closedEyes);
            }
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
            // The fox's scarf ends use the dragon's wing joints.
            Bend(wingL, -6, -19);
            Bend(wingR, -6, 19);
        }

        public void Dispose()
        {
            tailoring.Dispose();
            if (graph.IsValid())
                graph.Destroy();
        }
    }
}
