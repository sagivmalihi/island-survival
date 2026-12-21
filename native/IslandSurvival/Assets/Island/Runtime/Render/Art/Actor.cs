using System;
using Island.Simulation;
using Island.World;
using UnityEngine;
using UnityEngine.Animations;
using UnityEngine.Playables;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.Art
{
    // One skeleton with its clips. The upright bodies share a single rig and
    // swap only the mesh. A four-legged body brings its own joints, gaits and
    // accessory sockets, measured once from its rest pose.
    public sealed class Rig
    {
        // Every name the runtime looks up on a four-legged body.
        static readonly string[] Joints = { "Root", "Chest", "Neck", "Hood", "Tail", "Tip", "ThighL", "ThighR",
            "ShinL", "ShinR", "FootL", "FootR", "ArmL", "ArmR", "ForeL", "ForeR", "PawL", "PawR",
            "Saddle", "WingL", "WingR", "Crown", "Rump" };
        internal static readonly string[] Contacts = { "FootL", "FootR", "PawL", "PawR" };
        public readonly GameObject model;
        public readonly bool fours;
        // Real wings: the wing roots carry finger joints and tracks of their own.
        internal readonly bool wings;
        public readonly AnimationClip idle, run, gallop, leap, swim;
        internal readonly float runLength, gallopLength, leapLength;
        public readonly float closedEyes;
        // The upright values: a round shadow, soles that roll from heel to toe
        // and a sword held out at chest height.
        internal readonly Vector3 shadow = new Vector3(.83f, 1, .78f);
        internal readonly Bounds bounds = new Bounds(new Vector3(0, .79f, -.1f), Vector3.one * 2.5f);
        internal readonly Vector3[] heels = { new Vector3(0, -.106f, -.077f), new Vector3(0, -.106f, -.077f) };
        internal readonly Vector3[] toes = { new Vector3(0, -.106f, .196f), new Vector3(0, -.106f, .196f) };
        internal readonly Vector3 neck, blade = new Vector3(.16f, .64f, .52f);
        internal readonly float height;
        readonly float crownY, crownRise;

        internal Rig(GameObject asset, string source)
        {
            model = asset;
            var renderer = asset.GetComponentInChildren<SkinnedMeshRenderer>(true);
            var mesh = renderer.sharedMesh;
            if (mesh.blendShapeCount != 1)
                throw new InvalidOperationException("Unexpected Blink shape on " + source);
            // glTFast imports Blink with a full weight of 1. Some importers use 100.
            closedEyes = mesh.GetBlendShapeFrameWeight(0, 0);
            var clips = Resources.LoadAll<AnimationClip>(source);
            AnimationClip Clip(string name, bool needed = true)
            {
                var clip = Array.Find(clips, c => c.name == name);
                return clip || !needed ? clip : throw new InvalidOperationException("Missing clip " + name + " on " + source);
            }
            idle = Clip("Idle");
            run = Clip("Scamper");
            fours = Fours(asset.transform);
            if (!fours)
                return;
            gallop = Clip("Gallop", false);
            leap = Clip("Leap");
            swim = Clip("Swim");
            runLength = run.length;
            gallopLength = gallop ? gallop.length : 0;
            leapLength = leap.length;
            var frame = asset.transform;
            foreach (var name in Joints)
                if (!Joint(frame, name))
                    throw new InvalidOperationException("Missing joint " + name + " on " + source);
            wings = Joint(frame, "WingL").childCount > 0;
            Vector3 At(string joint, Vector3 local) => frame.InverseTransformPoint(Joint(frame, joint).TransformPoint(local));

            // The rest pose stands each paw on the ground below its joint. The
            // toes reach a little ahead, further under a high hock.
            heels = new Vector3[4];
            toes = new Vector3[4];
            var reach = Vector3.zero;
            for (int i = 0; i < 4; i++)
            {
                var joint = Joint(frame, Contacts[i]);
                var p = At(Contacts[i], Vector3.zero);
                heels[i] = joint.InverseTransformPoint(frame.TransformPoint(new Vector3(p.x, 0, p.z)));
                toes[i] = joint.InverseTransformPoint(frame.TransformPoint(new Vector3(p.x, 0, p.z + .4f * p.y)));
                reach = Vector3.Max(reach, new Vector3(Mathf.Abs(p.x), 0, Mathf.Abs(p.z)));
            }
            // Room behind and ahead for a paw at full stretch in a gallop.
            shadow = new Vector3(Mathf.Max(.55f, reach.x + .45f), 1, reach.z + .7f);
            // The renderer reads its box in the space of its root joint, which
            // rests at the pelvis and not at the feet.
            var size = mesh.bounds.size;
            var middle = renderer.transform.TransformPoint(mesh.bounds.center);
            var pelvis = renderer.rootBone ? renderer.rootBone : frame;
            bounds = new Bounds(pelvis.InverseTransformPoint(middle),
                Vector3.one * (Mathf.Max(size.x, Mathf.Max(size.y, size.z)) + 1.2f));

            // Crown carries the classic head space: its local up is the
            // classic head's up, scaled onto the new skull.
            var crown = At("Crown", Vector3.zero);
            crownY = crown.y;
            crownRise = At("Crown", Vector3.up).y - crown.y;
            // The dragon's badge clearance above its skull, in classic units,
            // and never lower than long ears or a horn.
            float tips = frame.InverseTransformPoint(renderer.transform.TransformPoint(mesh.bounds.max)).y;
            height = Mathf.Max(Top(.576f + .186f), tips + .1f);
            // The melee arc pivots at the base of the neck and sweeps just in
            // front of the muzzle (the classic bridge of the nose).
            neck = At("Neck", Vector3.zero);
            neck.x = 0;
            var muzzle = At("Crown", new Vector3(0, .32f, .37f));
            blade = new Vector3(.16f, muzzle.y - neck.y, muzzle.z - neck.z + .08f);
        }

        // Model height of the point at classic head height y over the Crown.
        internal float Top(float y) => crownY + crownRise * y;

        public static bool Fours(Transform model) => Joint(model, "ForeL") || Joint(model, "Saddle");

        public static Transform Joint(Transform node, string name)
        {
            if (node.name == name)
                return node;
            for (int i = 0; i < node.childCount; i++)
            {
                var found = Joint(node.GetChild(i), name);
                if (found is not null)
                    return found;
            }
            return null;
        }
    }

    public sealed class Wardrobe
    {
        public readonly Mesh spot;
        internal readonly Arsenal arsenal;
        readonly Rig[] rigs = new Rig[(int)Outfit.Custom];
        readonly Mesh[] skins = new Mesh[(int)Outfit.Custom];
        Rig upright;
        Transform[] joints;
        Matrix4x4[] bind;

        public Wardrobe(Paint paint)
        {
            var blob = new Batch();
            blob.Face(new Vector3(-1, 0, -1), new Vector3(-1, 0, 1), new Vector3(1, 0, 1), new Vector3(1, 0, -1),
                new Color(.22f, .12f, .24f, .46f));
            spot = blob.Bake(paint, "Contact shadow");
            arsenal = new Arsenal(paint);
        }

        // Load each body once, on first use. The joint names tell the families
        // apart. An upright body must match the shared skeleton exactly, so its
        // mesh swaps in without a new Animator or graph.
        public Rig Rig(Outfit body)
        {
            ref var rig = ref rigs[(int)body];
            if (rig != null)
                return rig;
            var source = "Models/Island" + body;
            var asset = Load<GameObject>(source);
            var renderer = asset.GetComponentInChildren<SkinnedMeshRenderer>();
            if (Art.Rig.Fours(asset.transform))
                rig = new Rig(asset, source);
            else
            {
                if (upright == null)
                {
                    upright = new Rig(asset, source);
                    joints = renderer.bones;
                    bind = renderer.sharedMesh.bindposes;
                }
                var skeleton = renderer.bones;
                var poses = renderer.sharedMesh.bindposes;
                if (joints.Length != 15 || skeleton.Length != joints.Length || poses.Length != bind.Length)
                    throw new InvalidOperationException("Missing island costume joints on " + body);
                for (int i = 0; i < joints.Length; i++)
                    if (joints[i].name != skeleton[i].name || bind[i] != poses[i])
                        throw new InvalidOperationException("Costume bind mismatch at " + joints[i].name);
                if (renderer.sharedMesh.blendShapeCount != 1 ||
                    renderer.sharedMesh.GetBlendShapeFrameWeight(0, 0) != upright.closedEyes)
                    throw new InvalidOperationException("Unexpected Blink shape on " + body);
                rig = upright;
            }
            skins[(int)body] = renderer.sharedMesh;
            return rig;
        }

        public Mesh Skin(Outfit body)
        {
            Rig(body);
            return skins[(int)body];
        }
    }

    public sealed class Actor : IDisposable
    {
        const int Idle = 0, Run = 1, Leap = 2, Swim = 3, Gallop = 4;
        // Packs and capes mount here on the saddle. A ranged weapon rides on it.
        static readonly Vector3 Withers = new Vector3(0, .208f, -.253f);
        public readonly Transform root;
        // Always the live renderer. A body on another skeleton replaces the model.
        public SkinnedMeshRenderer skin { get; private set; }
        readonly Transform blob, swing;
        Transform model;
        readonly Paint paint;
        readonly Wardrobe wardrobe;
        readonly Landscape floor;
        readonly string label;
        Rig rig;
        Tailoring tailoring;
        Design design;
        PlayableGraph graph;
        AnimationMixerPlayable mixer;
        AnimationClipPlayable runClip, gallopClip, leapClip, swimClip;
        bool gallops;
        readonly Material fabric, contact;
        readonly MeshFilter tool;
        Gear displayed;
        float recoil;
        Transform head, tail, tailTip, thighL, thighR, shinL, shinR, footL, footR, armL, armR, wingL, wingR, pawL, pawR, saddle;
        Quaternion restL, restR;
        readonly float blinkPhase;
        static readonly int LeftFoot = Shader.PropertyToID("_LeftFoot");
        static readonly int RightFoot = Shader.PropertyToID("_RightFoot");
        static readonly int LeftPaw = Shader.PropertyToID("_LeftPaw");
        static readonly int RightPaw = Shader.PropertyToID("_RightPaw");
        static readonly int Grip = Shader.PropertyToID("_Grip");
        float stride, clock, flash, pop, swipe, landing, blink, gait, bank;
        public Outfit Costume { get; private set; }
        public float Height { get; private set; } = 1.56f;
        public float Facing { get; private set; }
        public Vector3 Position => root.position;
        public float Lift { get; private set; }
        public float Sprint { get; private set; }
        public bool Fours => rig.fours;

        public Actor(Transform parent, Paint paint, Wardrobe wardrobe, string name, Landscape floor,
            Outfit first = Outfit.Dragon, Design custom = default)
        {
            this.floor = floor;
            this.paint = paint;
            this.wardrobe = wardrobe;
            label = name;
            root = Group(parent, name);
            contact = paint.Track(new Material(paint.shadow));
            blob = Place(root, "Soft shadow", wardrobe.spot, contact, false);
            blinkPhase = name == "Player" ? 0 : 1.37f;
            fabric = paint.Track(new Material(paint.pet));
            swing = Group(root, "Swing");
            tool = Place(swing, "Equipped", wardrobe.arsenal.Tool(Gear.Sword), paint.gold, false).GetComponent<MeshFilter>();
            swing.gameObject.SetActive(false);
            // Build the body this actor starts in, not a stand-in to throw away.
            Wear(first, custom);
        }

        public void Wear(Outfit outfit, Design custom = default)
        {
            if (rig != null && Costume == outfit && (outfit != Outfit.Custom || design.Equals(custom)))
                return;
            if (outfit == Outfit.Custom && !custom.Valid)
                throw new ArgumentException("A custom outfit needs a valid design");
            design = outfit == Outfit.Custom ? custom : default;
            Outfit body = outfit == Outfit.Custom ? custom.body : outfit;
            var next = wardrobe.Rig(body);
            if (next != rig)
                Dress(next);
            if (!rig.fours)
                skin.sharedMesh = wardrobe.Skin(body);
            Height = tailoring.Fit(body, design);
            Costume = outfit;
            blink = -1;
        }

        // Replace the model when the body has another skeleton. Position,
        // facing and every timer live on the root and in this actor, so a
        // change in mid-stride or mid-jump picks up where the last body was.
        void Dress(Rig next)
        {
            if (model)
            {
                tailoring.Dispose();
                model.gameObject.SetActive(false);
                UnityEngine.Object.Destroy(model.gameObject);
            }
            if (graph.IsValid())
                graph.Destroy();
            rig = next;
            model = UnityEngine.Object.Instantiate(rig.model, root).transform;
            // The root is inactive while a knocked-out player changes costume.
            skin = model.GetComponentInChildren<SkinnedMeshRenderer>(true);
            Transform Bone(string joint) => Rig.Joint(model, joint) ??
                throw new InvalidOperationException("Missing joint " + joint + " on " + rig.model.name);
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
            pawL = rig.fours ? Bone("PawL") : null;
            pawR = rig.fours ? Bone("PawR") : null;
            saddle = rig.fours ? Bone("Saddle") : null;
            restL = wingL.localRotation;
            restR = wingR.localRotation;
            skin.sharedMaterial = fabric;
            tailoring = new Tailoring(paint, fabric, rig, model, root);
            skin.updateWhenOffscreen = false;
            skin.localBounds = rig.bounds;
            var animator = model.GetComponent<Animator>();
            animator.applyRootMotion = false;
            animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
            graph = PlayableGraph.Create("Island " + label);
            graph.SetTimeUpdateMode(DirectorUpdateMode.Manual);
            var output = AnimationPlayableOutput.Create(graph, "Outfit", animator);
            gallops = rig.fours && rig.gallop;
            mixer = AnimationMixerPlayable.Create(graph, rig.fours ? gallops ? 5 : 4 : 2);
            output.SetSourcePlayable(mixer);
            AnimationClipPlayable Clip(AnimationClip clip, int slot)
            {
                var playable = AnimationClipPlayable.Create(graph, clip);
                graph.Connect(playable, 0, mixer, slot);
                return playable;
            }
            Clip(rig.idle, Idle);
            runClip = Clip(rig.run, Run);
            if (rig.fours)
            {
                // Show scrubs the gaits and the leap. Only idle and swim play.
                leapClip = Clip(rig.leap, Leap);
                swimClip = Clip(rig.swim, Swim);
                runClip.SetSpeed(0);
                leapClip.SetSpeed(0);
                if (gallops)
                {
                    gallopClip = Clip(rig.gallop, Gallop);
                    gallopClip.SetSpeed(0);
                }
            }
            mixer.SetInputWeight(Idle, 1);
            graph.Play();
            graph.Evaluate(0);
            contact.SetVector(LeftPaw, Vector4.zero);
            contact.SetVector(RightPaw, Vector4.zero);
            // The spots are drawn in the shadow's own space. Keep a paw's spot
            // a paw's size however long the shadow is.
            contact.SetVector(Grip, rig.fours ? new Vector4(4.3f * rig.shadow.x / .83f, 3.6f * rig.shadow.z / .78f) : new Vector4(3.55f, 2.64f));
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
            stride = flash = pop = swipe = recoil = landing = bank = Sprint = Lift = 0;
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
            float before = Facing;
            Facing = Mathf.LerpAngle(Facing, angle, 1 - Mathf.Exp(-dt * 19));
            float air = elevation / Rules.JumpApex;
            bool fours = rig.fours;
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
            float lean, roll = -8 * hurt;
            if (fours)
            {
                // A level body banks into turns and hardly leans into a sprint.
                // The leap clip poses the jump; the body only follows the arc.
                if (dt > 0)
                    bank = Mathf.Lerp(bank, Mathf.Clamp(-.03f * Mathf.DeltaAngle(before, Facing) / dt, -9, 9) * stride,
                        1 - Mathf.Exp(-dt * 8));
                lean = 2 * Sprint * (1 - air) + (2 * jumpTick / Rules.JumpTicks - 1) * 6 * air;
                if (floor.Submerged)
                    lean += 2 + 4 * stride + 2 * Mathf.Sin(clock * 4);
                roll += bank;
            }
            else
            {
                lean = 7 * Sprint * (1 - air) + (2 * jumpTick / Rules.JumpTicks - 1) * 16 * air;
                if (floor.Submerged)
                    lean += 5 + 21 * stride + 3 * Mathf.Sin(clock * 4);
            }
            model.localRotation = Quaternion.Euler(lean - 11 * hurt, 22 * Mathf.Sin(swingArc * 2 * Mathf.PI), roll);
            recoil = Mathf.Max(0, recoil - dt);
            bool ranged = Weapons.Get(gear).Ranged;
            bool visible = swipe > 0 || ranged;
            if (swing.gameObject.activeSelf != visible) swing.gameObject.SetActive(visible);
            var tip = tool.transform;
            float kick = 0;
            if (swipe > 0)
            {
                swing.localPosition = rig.neck;
                swing.localRotation = Quaternion.Euler(0, Mathf.Lerp(-87, 74, swingArc), 0);
                tip.localPosition = rig.blade;
                tip.localRotation = Quaternion.Euler(76, 0, -8);
            }
            else if (ranged)
            {
                Equip(gear);
                kick = Mathf.Sin(recoil * Mathf.PI / .18f);
                float bob = .032f * Mathf.Sin(clock * 8) * stride;
                swing.localPosition = Vector3.zero;
                swing.localRotation = Quaternion.identity;
                // An upright body carries it on the shoulder nearest the follow
                // camera, nose out past the silhouette, then sights forward. A
                // four-legged one carries it on its back, pointing ahead.
                float aim = Mathf.Clamp01(recoil * 10);
                float tilt = gear == Gear.Wand ? -44 : gear == Gear.Bow ? -5 : -21;
                if (fours)
                    tip.localRotation = Quaternion.Euler(Mathf.Lerp(tilt, -4, aim) - 14 * kick, 0, 0);
                else
                {
                    tip.localPosition = new Vector3(-.386f, .627f + bob, .208f - .123f * kick);
                    tip.localRotation = Quaternion.Euler(Mathf.Lerp(tilt, -4, aim) - 14 * kick,
                        Mathf.Lerp(-23, 2, aim), gear == Gear.Bow ? 24 : 7);
                }
            }
            stride = Mathf.MoveTowards(stride, Mathf.Clamp01(speed * 2.5f), dt * 8);
            float pitch = Mathf.Sin(Batch.Tau * jumpTick / Rules.JumpTicks);
            if (fours)
            {
                Gaits(speed, dt, air, jumpTick);
                Expression(hurt);
                // Every clip keys these joints. Add the follow-through after
                // sampling, so nothing accumulates from frame to frame.
                head.localRotation *= Quaternion.Euler(8 * pitch + 6 * squash, 0, -5 * air);
                tail.localRotation *= Quaternion.Euler(-14 * pitch - 11 * squash, 0, 0);
                tailTip.localRotation *= Quaternion.Euler(16 * pitch - 7 * squash, 0, 0);
                // The saddle has just been posed. Ride on top of the withers.
                if (ranged && swipe <= 0)
                    tip.localPosition = swing.InverseTransformPoint(saddle.TransformPoint(Withers)) +
                        new Vector3(0, .1f, -.123f * kick);
            }
            else
            {
                mixer.SetInputWeight(Idle, 1 - stride);
                mixer.SetInputWeight(Run, stride);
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
                head.localRotation *= Quaternion.Euler(8 * pitch + 6 * squash, 0, -5 * air);
                tail.localRotation *= Quaternion.Euler(26 * air - 14 * pitch - 11 * squash, 0, 0);
                tailTip.localRotation *= Quaternion.Euler(16 * pitch - 7 * squash, 0, 0);
            }
            wingL.localRotation *= Quaternion.Euler(0, 28 * pitch, 17 * squash);
            wingR.localRotation *= Quaternion.Euler(0, -28 * pitch, -17 * squash);
            GroundContact(at, air);
            if (Costume == Outfit.Custom)
                tailoring.Animate(clock, stride, air, pitch, squash);
        }

        // On the ground, idle and the two gaits share one stride phase, so the
        // sprint cross-fade never blends feet out of step. In the air the leap
        // follows jump progress. Under water the swim stroke replaces the gaits.
        void Gaits(float speed, float dt, float air, float jumpTick)
        {
            float leap = Mathf.Min(1, air * 1.5f), ground = 1 - leap;
            bool water = floor.Submerged;
            float sprint = gallops ? Sprint : 0;
            mixer.SetInputWeight(Idle, water ? 0 : ground * (1 - stride));
            mixer.SetInputWeight(Run, water ? 0 : ground * stride * (1 - sprint));
            if (gallops)
                mixer.SetInputWeight(Gallop, water ? 0 : ground * stride * sprint);
            mixer.SetInputWeight(Leap, leap);
            mixer.SetInputWeight(Swim, water ? ground : 0);
            // Scamper is authored for 4.5 m/s at speed 1, Gallop for 7.2 m/s.
            float rate = Mathf.Clamp(speed, .55f, 1.75f) / rig.runLength;
            if (sprint > 0)
                rate = Mathf.Lerp(rate, Mathf.Clamp(speed * (Rules.Speed / Rules.RunSpeed), .5f, 1.4f) / rig.gallopLength, sprint);
            gait = Mathf.Repeat(gait + dt * rate, 1);
            runClip.SetTime(gait * rig.runLength);
            if (gallops)
                gallopClip.SetTime(gait * rig.gallopLength);
            leapClip.SetTime(Mathf.Min(jumpTick / Rules.JumpTicks, .999f) * rig.leapLength);
            swimClip.SetSpeed(Mathf.Lerp(.6f, 1.3f, stride));
            // Wing sockets carry no track. Start them from rest every frame;
            // the dragon's real wing joints are overwritten by their clip.
            wingL.localRotation = restL;
            wingR.localRotation = restR;
            graph.Evaluate(dt);
        }

        // Swim along the reef contour. The two sides alternate recovery and
        // extension, then blend back into the shared jump pose for a kick up.
        void Paddle()
        {
            float phase = (float)runClip.GetTime() * (Batch.Tau / rig.run.length);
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
            blob.localScale = rig.shadow * (1 - .2f * air);
            Vector4 Sole(Transform foot, int i)
            {
                // Roll the contact from heel to toe. The ankle can be high
                // while the toe is still pushing against the ground.
                var heel = blob.InverseTransformPoint(foot.TransformPoint(rig.heels[i]));
                var toe = blob.InverseTransformPoint(foot.TransformPoint(rig.toes[i]));
                var p = Vector3.Lerp(heel, toe, .5f + 4.4f * (heel.y - toe.y));
                float press = Mathf.SmoothStep(1, 0, Mathf.InverseLerp(.01f, .14f, p.y));
                return new Vector4(p.x, p.z, press, 1 - .7f * air);
            }
            contact.SetVector(LeftFoot, Sole(footL, 0));
            contact.SetVector(RightFoot, Sole(footR, 1));
            if (!rig.fours)
                return;
            contact.SetVector(LeftPaw, Sole(pawL, 2));
            contact.SetVector(RightPaw, Sole(pawR, 3));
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
                skin.SetBlendShapeWeight(0, blink * rig.closedEyes);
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
