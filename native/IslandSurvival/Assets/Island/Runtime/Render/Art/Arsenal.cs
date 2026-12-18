using System;
using Island.Simulation;
using Island.World;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.Art
{
    // Local +Z points downrange. Every copy of a tool, held or floating, shares one mesh.
    sealed class Arsenal
    {
        readonly Mesh[] held = new Mesh[Weapons.Count];
        readonly Mesh[] sparks = new Mesh[Weapons.Count];
        static readonly Color Gold = C(0xffb41f), Light = C(0xffec92), Cream = C(0xfff6d9),
            Grape = C(0x7243bd), Plum = C(0x41266f), Sea = C(0x008b99), Mint = C(0x65fff4),
            Orange = C(0xff6630), Ruby = C(0xdb305c);
        static readonly Vector3 F = Vector3.forward, Y = Vector3.up;

        public Arsenal(Paint paint)
        {
            for (int i = 0; i < Weapons.Count; i++)
            {
                Gear kind = (Gear)i;
                var b = new Batch();
                switch (kind)
                {
                    case Gear.Bow: Bow(b); break;
                    case Gear.Wand: Wand(b); break;
                    case Gear.Rifle: Blaster(b); break;
                    case Gear.Bazooka: Launcher(b); break;
                    default: Melee(b, kind); break;
                }
                held[i] = b.Bake(paint, kind.ToString());
                if (!Weapons.Get(kind).Ranged) continue;
                b = new Batch();
                switch (kind)
                {
                    case Gear.Bow:
                        Arrow(b, Vector3.zero);
                        break;
                    case Gear.Wand:
                        Jewel(b, Vector3.zero, .136f);
                        b.Rod(-F * .57f, Vector3.zero, .005f, .075f, Grape, Mint);
                        break;
                    case Gear.Rifle:
                        b.Rod(-F * .9f, Vector3.zero, .016f, .073f, Orange, Light);
                        b.Puff(Vector3.zero, Vector3.one * .082f, Cream);
                        break;
                    case Gear.Bazooka:
                        Barrel(b, Vector3.zero, -.32f, .08f, .12f, Ruby, Orange);
                        b.Puff(F * .07f, new Vector3(.12f, .12f, .17f), Gold);
                        b.Ring(-F * .27f, F, .118f, .024f, Cream, 12);
                        b.Rod(-F * .79f, -F * .32f, .008f, .118f, Orange, Light);
                        break;
                }
                sparks[i] = b.Bake(paint, kind + " flight");
            }
        }

        public Mesh Tool(Gear gear) => held[(int)gear];
        public Mesh Spark(Gear gear) => sparks[(int)gear];

        static void Melee(Batch b, Gear type)
        {
            b.Rod(Vector3.zero, Vector3.up * .57f, .048f, .048f, C(0x8e4332), C(0xab631c), 10, true);
            b.Puff(Vector3.zero, Vector3.one * .068f, C(0xf4b128));
            if (type == Gear.Sword)
            {
                b.Box(Vector3.up * .25f, new Vector3(.405f, .09f, .1f), C(0xffb310));
                b.Rod(Vector3.up * .29f, Vector3.up * .9f, .089f, .093f, C(0x59bbdb), C(0xcffaff), 5);
                b.Rod(Vector3.up * .9f, Vector3.up * 1.11f, .093f, .001f, C(0xcffaff), Color.white, 5);
            }
            else
            {
                var x = Vector3.right;
                var p = Vector3.up * .59f;
                b.Rod(p - .266f * x, p + .266f * x, .166f, .166f, C(0x554487), C(0x8f69d9), 9, true);
                for (int side = -1; side <= 1; side += 2)
                    b.Ring(p + side * .222f * x, x, .157f, .031f, C(0xffc42c));
                b.Star(p - Vector3.forward * .166f, .126f, C(0xffdb48));
                b.Star(p + Vector3.forward * .166f, .126f, C(0xffdb48));
            }
        }

        static void Barrel(Batch b, Vector3 at, float start, float end, float r, Color a, Color z)
            => b.Rod(at + start * F, at + end * F, r, r, a, z, 12, true);

        static void Arrow(Batch b, Vector3 at)
        {
            Barrel(b, at, -.39f, .16f, .017f, Gold, Cream);
            b.Rod(at + F * .13f, at + F * .29f, .083f, .005f, Sea, Mint, 5, true);
            b.Puff(at - F * .36f, new Vector3(.028f, .071f, .098f), Ruby, 6, 4);
        }

        static void Bow(Batch b)
        {
            for (int sign = -1; sign <= 1; sign += 2)
            {
                var prev = Vector3.zero;
                for (int i = 1; i <= 9; i++)
                {
                    float t = i / 9f;
                    var next = Y * (sign * .51f * t) - F * (.23f * t * t + .07f * Mathf.Sin(t * 3));
                    b.Rod(prev, next, .046f - t * .019f, .044f - t * .019f,
                        i < 3 ? Sea : Gold, i < 3 ? Sea : Orange, 7);
                    b.Puff(next, Vector3.one * (.044f - t * .019f), i < 3 ? Sea : Gold, 7, 4);
                    prev = next;
                }
                b.Puff(prev, Vector3.one * .057f, Mint, 7, 4);
                b.Rod(prev, -F * .38f, .008f, .008f, Light, Cream, 4);
            }
            Arrow(b, Vector3.right * .059f);
        }

        static void Jewel(Batch b, Vector3 at, float r)
        {
            b.Puff(at, Vector3.one * (r * .57f), Mint, 8, 5);
            for (int i = 0; i < 6; i++)
            {
                var d = Quaternion.Euler(0, 0, 60 * i) * Y;
                b.Rod(at + d * (r * .29f), at + d * r, r * .29f, .004f, Cream, Gold, 5);
            }
        }

        static void Wand(Batch b)
        {
            b.Rod(-F * .15f, F * .53f, .049f, .028f, Plum, Grape, 9, true);
            for (int i = 0; i < 5; i++) b.Ring(F * (.014f + i * .106f), F, .046f, .012f, Gold, 9);
            b.Puff(-F * .15f, Vector3.one * .063f, Mint);
            b.Ring(F * .58f, F, .18f, .018f, Gold);
            Jewel(b, F * .58f, .166f);
        }

        static void Blaster(Batch b)
        {
            b.Box(new Vector3(0, -.016f, 0), new Vector3(.104f, .23f, .12f), Sea, Quaternion.Euler(14, 0, 0));
            var center = Y * .108f;
            Barrel(b, center, -.21f, .34f, .111f, Sea, Mint);
            Barrel(b, center, .34f, .69f, .071f, Cream, Cream);
            Barrel(b, center, .57f, .73f, .099f, Orange, Gold);
            b.Ring(center + F * .73f, F, .087f, .021f, Ruby);
            b.Puff(center - F * .204f, new Vector3(.12f, .13f, .08f), Orange);
            Barrel(b, center + Y * .16f, -.084f, .215f, .066f, Plum, Sea);
            b.Ring(center + Y * .16f + F * .215f, F, .062f, .022f, Gold);
            for (int i = 0; i < 3; i++) b.Ring(center + F * (.138f + .07f * i), F, .111f, .014f, Cream, 12);
        }

        static void Launcher(Batch b)
        {
            var at = Y * .164f;
            b.Box(Vector3.zero, new Vector3(.1f, .27f, .14f), Orange);
            Barrel(b, at, -.296f, .46f, .179f, Plum, Grape);
            b.Rod(at + F * .46f, at + F * .71f, .179f, .236f, Grape, Ruby, 14, true);
            Barrel(b, at, .705f, .721f, .197f, Plum, Plum);
            foreach (float z in new[] { -.29f, -.16f, .42f, .71f })
                b.Ring(at + F * z, F, z > .46f ? .226f : .176f, .032f, Gold, 14);
            for (int s = -1; s <= 1; s += 2)
                b.Puff(at + Vector3.right * (.176f * s) + F * .15f, new Vector3(.023f, .095f, .095f), Mint);
            b.Star(at - F * .30f, .133f, Light, 5);
        }
    }

    sealed class Flights
    {
        readonly Arsenal arsenal;
        readonly Transform root;
        readonly Paint paint;
        readonly Landscape floor;
        MeshFilter[] pool = new MeshFilter[Rules.Slots * 4];
        int visible;

        public Flights(Transform scene, Paint paint, Arsenal arsenal, Landscape floor)
        {
            root = Group(scene, "Trails");
            this.arsenal = arsenal;
            this.paint = paint;
            this.floor = floor;
        }

        public void Hide(int keep = 0)
        {
            for (int i = keep; i < visible; i++) pool[i].gameObject.SetActive(false);
            visible = keep;
        }

        public void Show(GameState state, float alpha)
        {
            if (pool.Length < state.shotCount) Array.Resize(ref pool, state.shots.Length);
            for (int i = 0; i < state.shotCount; i++)
            {
                var shot = state.shots[i];
                var shape = arsenal.Spark(shot.gear);
                if (!pool[i])
                    pool[i] = Place(root, "Spark", shape, paint.magic, false).GetComponent<MeshFilter>();
                var filter = pool[i];
                if (filter.sharedMesh != shape) filter.sharedMesh = shape;
                if (i >= visible) filter.gameObject.SetActive(true);
                var weapon = Weapons.Get(shot.gear);
                float lag = (1 - alpha) * weapon.speed / Rules.Rate;
                var at = shot.at - shot.direction * lag;
                // Shots in the simulation follow the ground plane. Smooth the launch
                // from the paw back to the normal flight height on a jump.
                float near = Mathf.Clamp01(1 - (weapon.reach - shot.remaining - lag) / 2);
                float lift = near * state.players[shot.owner].Elevation;
                filter.transform.SetPositionAndRotation(floor.At(at, .81f + lift),
                    Quaternion.LookRotation(Surface.Flat(shot.direction)));
            }
            Hide(state.shotCount);
        }
    }
}
