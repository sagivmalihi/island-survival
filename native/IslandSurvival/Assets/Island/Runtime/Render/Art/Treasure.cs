using Island.Simulation;
using Island.World;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.Art
{
    public sealed class Treasure
    {
        readonly Transform[] gems, shadows;
        readonly Arsenal arsenal;
        readonly PickupKind[] kinds;
        readonly Landscape floor;
        readonly Transform[] flares;
        readonly Vector3[] anchors;

        public Treasure(Transform parent, Paint palette, Wardrobe wardrobe, Pickup[] locations, Landscape floor)
        {
            this.floor = floor;
            var token = Token(palette);
            var magic = Gem(palette);
            arsenal = wardrobe.arsenal;
            kinds = new PickupKind[locations.Length];
            var sparkle = new Batch();
            sparkle.Star(Vector3.zero, .109f, C(0xfffbd2), 4, .26f);
            var glint = sparkle.Bake(palette, "Shine");
            gems = new Transform[locations.Length];
            shadows = new Transform[locations.Length];
            flares = new Transform[locations.Length];
            anchors = new Vector3[locations.Length];
            for (int i = 0; i < locations.Length; i++)
            {
                var kind = kinds[i] = locations[i].kind;
                anchors[i] = Vector3.positiveInfinity;
                Mesh mesh = kind switch
                {
                    PickupKind.Coin => token, PickupKind.Teleport => magic, _ => arsenal.Tool(Weapons.For(kind))
                };
                var mat = kind == PickupKind.Teleport ? palette.magic : palette.gold;
                gems[i] = Place(parent, kind.ToString(), mesh, mat, false);
                shadows[i] = Place(parent, "Spot", wardrobe.spot, palette.shadow, false);
                shadows[i].localScale = new Vector3(.42f, 1, .34f);
                flares[i] = Place(parent, "Glint", glint, palette.magic, false);
            }
        }

        public void Present(Pickup[] items, float time, Camera view, bool welcome, bool hide = false)
        {
            var camera = view.transform;
            var rotation = camera.rotation;
            var forward = camera.forward;
            float face = camera.eulerAngles.y;
            Vector3 eye = camera.position;
            Vector3 offset = rotation * new Vector3(.21f, .18f, -.12f);
            for (int i = 0; i < gems.Length; i++)
            {
                var item = items[i];
                // Only a relocated pickup needs new terrain samples and a new shadow.
                var at = anchors[i];
                if (item.at.x != at.x || item.at.z != at.z)
                {
                    at = floor.At(item.at);
                    if (floor.realm == Realm.Forest)
                        at.y = Mathf.Max(at.y, Surface.SeaLevel + .033f);
                    anchors[i] = at;
                    shadows[i].SetPositionAndRotation(at + Vector3.up * .024f,
                        Quaternion.FromToRotation(Vector3.up, floor.Normal(item.at)));
                }
                // Coin and crystal slots are permanent. Equipment changes on respawn.
                if (item.kind != kinds[i])
                {
                    kinds[i] = item.kind;
                    gems[i].GetComponent<MeshFilter>().sharedMesh = arsenal.Tool(Weapons.For(item.kind));
                }
                bool active = !hide && item.active && (!welcome || item.at.z > -14)
                    && (at - eye).sqrMagnitude < 43 * 43 && Vector3.Dot(forward, at - eye) > -1.5f;
                if (gems[i].gameObject.activeSelf != active)
                {
                    gems[i].gameObject.SetActive(active);
                    shadows[i].gameObject.SetActive(active);
                    flares[i].gameObject.SetActive(active);
                }
                if (!active)
                    continue;
                float phase = time * 2.56f + i * .86f;
                var point = at + Vector3.up * ((item.kind == PickupKind.Hammer ? .35f : .62f) + .065f * Mathf.Sin(phase));
                float turn = 26 * Mathf.Sin(phase * .71f);
                if (item.kind != PickupKind.Coin)
                    turn = phase * 41;
                bool barrel = item.kind == PickupKind.Bazooka || item.kind == PickupKind.Rifle;
                float tilt = item.kind == PickupKind.Wand ? -46 : barrel ? -16 : 0;
                gems[i].SetPositionAndRotation(point,
                    Quaternion.Euler(tilt, face + turn, item.kind == PickupKind.Hammer ? -27 : 0));
                flares[i].SetPositionAndRotation(point + offset, rotation * Quaternion.Euler(0, 0, phase * 31));
                float sparkle = Mathf.Pow(Mathf.Max(0, Mathf.Sin(phase * 1.32f)), 7);
                flares[i].localScale = Vector3.one * sparkle;
            }
        }

        static Mesh Token(Paint paint)
        {
            var b = new Batch();
            var forward = Vector3.forward;
            b.Rod(-.042f * forward, .042f * forward, .262f, .262f, C(0xc87709), C(0xf79d06), 36, true);
            for (int k = 0; k < 40; k++)
            {
                float a = k * Batch.Tau / 40;
                var p = new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0) * .262f;
                b.Rod(p - forward*.039f, p + forward*.039f, .009f, .009f, C(0xf19e09), C(0xffd344), 4);
            }
            for (int s = -1; s <= 1; s += 2)
            {
                var d = s * forward;
                b.Ring(d * .042f, d, .247f, .024f, C(0xffdc45), 36);
                b.Ring(d * .046f, d, .223f, .006f, C(0xffb120), 36, 4);
                b.Star(d * .056f, .213f, C(0xd77909));
                b.Star(d * .068f, .188f, C(0xffee82));
            }
            return b.Bake(paint, "Sun coin");
        }

        static Mesh Gem(Paint paint)
        {
            var b = new Batch();
            b.Ring(Vector3.zero, Vector3.forward, .379f, .033f, C(0x7cffff));
            b.Ring(Vector3.zero, Vector3.up, .345f, .02f, C(0x3389ff));
            b.Rod(Vector3.down * .38f, Vector3.zero, .001f, .23f, C(0x5451f9), C(0x0eb7ff), 6);
            b.Rod(Vector3.zero, Vector3.up * .38f, .23f, .001f, C(0x09cced), C(0xa9fff6), 6);
            b.Star(Vector3.forward * .23f, .157f, C(0xffffdc));
            b.Star(Vector3.back * .23f, .157f, C(0xffffdc));
            return b.Bake(paint, "Teleport crystal");
        }
    }
}
