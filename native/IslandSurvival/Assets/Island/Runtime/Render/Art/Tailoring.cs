using System;
using System.Collections.Generic;
using Island.Simulation;
using UnityEngine;
using static Island.Shared.Palette;
using static UnityEngine.Mathf;
using Object = UnityEngine.Object;

namespace Island.Art
{
    // Clothing is assembled directly on the model's animated joints. A design
    // change releases the old pieces without keeping them in the scene palette.
    // Every piece is built in the upright dragon's joint space. A four-legged
    // body maps that space onto itself with sockets: Crown for the head,
    // Saddle for the chest and Rump for the hips.
    internal sealed class Tailoring : IDisposable
    {
        readonly Material fabric;
        readonly Paint paint;
        readonly Rig rig;
        readonly Transform head, chest, wingL, wingR, perchL, perchR, root, tail, hips;
        Anatomy antennae, plumes;
        float hatHeight;
        Design current;
        readonly List<Transform> pieces = new List<Transform>();
        readonly List<Mesh> meshes = new List<Mesh>();
        Transform halo, coat, left, right, skirt;
        Back back;
        float flutter;

        public Tailoring(Paint paint, Material fabric, Rig rig, Transform model, Transform root)
        {
            this.paint = paint;
            this.fabric = fabric;
            this.rig = rig;
            this.root = root;
            Transform Joint(string name) => Rig.Joint(model, name);
            tail = Joint("Tail");
            wingL = Joint("WingL");
            wingR = Joint("WingR");
            head = rig.fours ? Joint("Crown") : Joint("Hood");
            chest = rig.fours ? Joint("Saddle") : Joint("Chest");
            hips = rig.fours ? Joint("Rump") : tail.parent;
            // Real wings move with their clips. Studio wings take their place on
            // perches that keep the wing roots' rest pose.
            Transform Perch(Transform wing)
            {
                if (!rig.wings)
                    return wing;
                var perch = new GameObject(wing.name + "Perch").transform;
                perch.SetParent(wing.parent, false);
                perch.SetLocalPositionAndRotation(wing.localPosition, wing.localRotation);
                perch.localScale = wing.localScale;
                return perch;
            }
            perchL = Perch(wingL);
            perchR = Perch(wingR);
        }

        // Anatomy measures above the upright head joint, 0.798 m up.
        float Feelers() => rig.fours ? rig.Top(antennae.Height - .798f) : antennae.Height;

        Transform Mount(Batch b, string name, Material mat, Transform socket, Vector3 offset)
        {
            Mesh mesh = b.Bake(name);
            meshes.Add(mesh);
            var piece = Paint.Place(socket, name, mesh, mat, mat != paint.magic);
            piece.localPosition = offset;
            pieces.Add(piece);
            return piece;
        }

        public float Fit(Outfit body, Design d)
        {
            // During a stroke only the centerline changes. Keep unrelated
            // costume meshes, the tube and its buffers alive.
            if (antennae != null && d.HasAntennae)
            {
                var next = current;
                next.antennae = d.antennae;
                if (next.Equals(d))
                {
                    current = d;
                    antennae.Trace(d.antennae);
                    return Max(hatHeight, Feelers());
                }
            }
            Dispose();
            current = d;
            // Sockets carry the dragon's measurements onto any four-legged body.
            var shape = rig.fours ? Outfit.Dragon : body;
            float height = rig.fours ? rig.height : body switch
            {
                Outfit.Unicorn => 1.84f,
                Outfit.Bunny => 1.82f,
                Outfit.Axolotl or Outfit.Cat or Outfit.Wolf or Outfit.Fox => 1.65f,
                _ => 1.56f
            };
            static Vector4 Dye(int rgb) => rgb == 0 ? Vector4.zero : (Vector4)C(rgb).linear;
            fabric.SetVector("_DyeCoat", Dye(d.coat));
            fabric.SetVector("_DyeBelly", Dye(d.belly));
            fabric.SetVector("_DyeTrim", Dye(d.trim));
            fabric.SetVector("_DyeEyes", Dye(d.eyes));
            fabric.SetVector("_Mark", Dye(d.patternColor == 0 ? 0xfff4b6 : d.patternColor));
            fabric.SetFloat("_Pattern", (int)d.pattern);
            fabric.SetFloat("_Offset", d.variation / 255f);
            if (d.version == 0)
                return height;

            var accent = C(d.trim != 0 ? d.trim : 0xffcf48);
            float crown = shape switch
            {
                Outfit.Explorer => .703f,
                Outfit.Robot => .595f,
                Outfit.Unicorn => .654f,
                Outfit.Cat => .59f,
                Outfit.Wolf => .658f,
                Outfit.Axolotl => .53f,
                Outfit.Bunny or Outfit.Panda or Outfit.Capybara => .603f,
                Outfit.Penguin => .633f,
                _ => .576f
            };
            if (d.hat != Hat.None || d.glasses != Eyewear.None)
            {
                var headdress = new Batch();
                if (d.hat != Hat.None)
                {
                    var extra = Millinery.HatMesh(headdress, d, accent, crown, shape);
                    height = Max(height, rig.fours ? rig.Top(crown + extra) : .798f + crown + extra);
                }
                if (d.glasses != Eyewear.None)
                    Millinery.Glasses(headdress, d.glasses, accent, shape);
                var material = d.hat == Hat.Crown && d.glasses == Eyewear.None ? paint.gold : paint.silk;
                Mount(headdress, "Headpiece", material, head, Vector3.zero);
            }
            if (d.garment != Garment.None)
            {
                var dress = new Batch();
                Cloaks.Skirt(dress, d, accent);
                skirt = Mount(dress, "Pleats", paint.silk, chest, Vector3.zero);
            }
            back = d.back;
            if (back != Back.None)
            {
                var color = C(d.backColor != 0 ? d.backColor : d.belly != 0 ? d.belly : 0x9273ff);
                flutter = d.variation * .1f;
                if (back == Back.Cape || back == Back.Jetpack || back == Back.Shell ||
                    back == Back.Pack || back == Back.Fin)
                {
                    var b = new Batch();
                    Cloaks.Pack(b, back, color, accent, d.variation);
                    // Let the traveller's cloak hang behind the existing pack.
                    float z = shape == Outfit.Explorer && back == Back.Cape ? -.366f : -.253f;
                    coat = Mount(b, back.ToString(), paint.silk, chest, new Vector3(0, .208f, z));
                }
                else
                {
                    Transform Wing(Transform joint)
                    {
                        var b = new Batch();
                        // The importer may mirror x. Read the actual bind pose.
                        float side = Sign(joint.localPosition.x);
                        Cloaks.Wing(b, side, d, color, accent);
                        return Mount(b, back.ToString(), paint.unlit, joint, new Vector3(0, 0, -.127f));
                    }
                    left = Wing(perchL);
                    right = Wing(perchR);
                    // Like a stock tail under a new one, real wings tuck away.
                    if (rig.wings)
                        wingL.localScale = wingR.localScale = Vector3.one * .001f;
                }
            }
            if (d.aura != Aura.None)
            {
                var b = new Batch();
                Cloaks.Swirls(b, d);
                halo = Mount(b, d.aura.ToString(), paint.magic, root, Vector3.zero);
            }
            hatHeight = height;
            if (d.HasAntennae)
            {
                antennae = new Anatomy(paint, head, d, true, crown);
                height = Max(height, Feelers());
            }
            if (d.tailCount > 0)
            {
                // Each stock tail is weighted only to Tail and Tip. Tuck it
                // inside the hips while its replacement is worn.
                tail.localScale = Vector3.one * .001f;
                plumes = new Anatomy(paint, hips, d, false);
            }
            return height;
        }

        public void Animate(float clock, float stride, float air, float pitch, float land)
        {
            antennae?.Pose(clock, stride, air, pitch, land);
            plumes?.Pose(clock, stride, air, pitch, land);
            if (halo)
            {
                halo.localRotation = Quaternion.Euler(0, clock * 54, 0);
                halo.localPosition = Vector3.up * Sin(clock * 2.8f) * .086f;
            }
            if (left && right)
            {
                float beat = Sin(clock * (back == Back.Fairy ? 12 : 5) + flutter);
                float amplitude = (back == Back.Butterfly ? 21 : 13) * (1 + stride * .35f);
                beat = Lerp(beat, 1.32f, air) - .86f * land;
                // Over a level back the wings stand up in a V, like a butterfly at rest.
                // The importer may mirror x, so the side a joint is on gives the way up.
                float raise = rig.fours ? 42 * Sign(wingL.localPosition.x) : 0;
                left.localRotation = Quaternion.Euler(0, raise - amplitude * beat, 0);
                right.localRotation = Quaternion.Euler(0, amplitude * beat - raise, 0);
            }
            if (skirt)
                skirt.localRotation = Quaternion.Euler(6 * stride + 16 * pitch, 3 * Sin(clock * 4), 2.5f * Sin(clock * 3.1f));
            if (coat && back == Back.Cape)
                // The cloth is cut to hang clear of an upright back. On four legs
                // it lies along the spine and lifts less in a run.
                coat.localRotation = rig.fours
                    ? Quaternion.Euler(-24 + 8 * stride + 4 * Sin(clock * 5) + 20 * air, 0, 4 * Sin(clock * 2.7f))
                    : Quaternion.Euler(19 * stride + 5 * Sin(clock * 5) + 39 * air, 0, 6 * Sin(clock * 2.7f));
        }

        public void Dispose()
        {
            antennae?.Dispose();
            plumes?.Dispose();
            antennae = plumes = null;
            if (tail) tail.localScale = Vector3.one;
            if (rig.wings && wingL) wingL.localScale = wingR.localScale = Vector3.one;
            foreach (var node in pieces)
            {
                if (!node) continue;
                node.gameObject.SetActive(false);
                Object.Destroy(node.gameObject);
            }
            foreach (var mesh in meshes)
                if (mesh) Object.Destroy(mesh);
            pieces.Clear();
            meshes.Clear();
            halo = coat = left = right = skirt = null;
        }
    }
}
