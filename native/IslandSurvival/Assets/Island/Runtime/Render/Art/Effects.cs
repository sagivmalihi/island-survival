using Island.Simulation;
using Island.World;
using UnityEngine;
using static Island.Art.Paint;
using static Island.Shared.Palette;

namespace Island.Art
{
    // A bounded pool keeps puffs and sparks allocation-free during a run.
    public sealed class Effects
    {
        enum Kind { Puff, Dust, Star, Glass, Ring, Petal, Spray, Bubble }
        struct Particle
        {
            public Transform node;
            public Kind kind;
            public Vector3 start, velocity;
            public float age, life, gravity, radius, turn;
        }

        readonly Particle[] pool = new Particle[90];
        readonly Transform parent;
        readonly Mesh[] shapes = new Mesh[8];
        readonly Material[] colors = new Material[8];
        readonly Scatter rng = new Scatter(229);
        readonly float[] feet = new float[Rules.Slots];
        readonly Lagoon water;
        readonly Landscape floor;
        readonly float[] stepSide = new float[Rules.Slots];
        int next;
        float petals;
        public Effects(Transform parent, Paint paint, Lagoon water, Landscape floor)
        {
            this.floor = floor;
            this.water = water;
            this.parent = Group(parent, "Puffs and stars");
            void Shape(Kind kind, Color tint, Material mat)
            {
                var b = new Batch();
                switch (kind)
                {
                    case Kind.Bubble:
                        b.Ring(Vector3.zero, Vector3.forward, .91f, .055f, tint, 14, 4);
                        b.Puff(new Vector3(-.38f, .5f, -.2f), new Vector3(.2f, .13f, .08f), Color.white, 6, 4);
                        break;
                    case Kind.Ring:
                        b.Ring(Vector3.zero, Vector3.up, 1, .032f, tint, 20);
                        break;
                    case Kind.Glass:
                    case Kind.Star:
                        b.Star(Vector3.zero, 1, tint, kind == Kind.Star ? 5 : 4);
                        break;
                    case Kind.Spray:
                        b.Puff(Vector3.zero, new Vector3(.56f, 1, .51f), tint, 6, 4, 0, -.16f);
                        break;
                    case Kind.Petal:
                        b.Puff(Vector3.zero, new Vector3(1, .17f, .49f), tint, 6, 3);
                        break;
                    case Kind.Puff:
                    case Kind.Dust:
                        b.Face(new Vector3(-1,-1,0), new Vector3(-1,1,0), new Vector3(1,1,0), new Vector3(1,-1,0), tint);
                        break;
                }
                shapes[(int)kind] = b.Bake(paint, kind.ToString());
                colors[(int)kind] = mat;
            }
            var dust = paint.Material("Dust");
            Shape(Kind.Puff, C(0xfffaf0, .93f), dust);
            Shape(Kind.Dust, C(0xffd497, .47f), dust);
            Shape(Kind.Spray, C(0xabedfa), paint.magic);
            Shape(Kind.Star, C(0xffc01b), paint.gold);
            Shape(Kind.Glass, C(0x61e7ff), paint.magic);
            Shape(Kind.Ring, C(0x56eeff), paint.magic);
            Shape(Kind.Petal, C(floor.realm == Realm.City ? 0xffc457 : 0xffac91), paint.unlit);
            if (floor.Submerged)
                Shape(Kind.Bubble, C(0x95eafb), paint.magic);
        }

        public void Reset()
        {
            for (int i = 0; i < feet.Length; i++)
            {
                feet[i] = 0;
                stepSide[i] = 1;
            }
            next = 0;
            petals = 0;
            for (int i = 0; i < pool.Length; i++)
            {
                pool[i].life = 0;
                if (pool[i].node)
                    pool[i].node.gameObject.SetActive(false);
            }
        }

        void Emit(Kind kind, Vector3 position, Vector3 velocity, float gravity, float life, float radius)
        {
            ref var p = ref pool[next];
            next = (next + 1) % pool.Length;
            if (!p.node)
                p.node = Place(parent, "Particle", shapes[(int)kind], colors[(int)kind], false);
            else if (p.kind != kind)
            {
                p.node.GetComponent<MeshFilter>().sharedMesh = shapes[(int)kind];
                p.node.GetComponent<MeshRenderer>().sharedMaterial = colors[(int)kind];
            }
            p.node.gameObject.SetActive(true);
            p.node.localScale = Vector3.zero;
            p.node.position = p.start = position;
            p.velocity = velocity;
            p.gravity = gravity;
            p.kind = kind;
            p.age = 0;
            p.life = life;
            p.radius = radius;
            p.turn = rng.Range(-220, 220);
        }

        public void Burst(Effect effect)
        {
            var at = floor.At(effect.at, .77f);
            switch (effect.cue)
            {
                case Cue.Impact:
                    Stars(at, 4, effect.gear == Gear.Wand ? Kind.Glass : Kind.Star, .53f);
                    break;
                case Cue.Burst:
                    float blast = Weapons.Get(effect.gear).blast;
                    Emit(Kind.Ring, at - Vector3.up * .48f, Vector3.up * .32f, 0, .45f, blast);
                    Stars(at, 14, Kind.Star, 1.42f);
                    for (int i = 0; i < 10; i++)
                        Emit(Kind.Puff, at + rng.Circle(.49f), rng.Circle(blast) + Vector3.up * 1.21f,
                            .7f, rng.Range(.28f, .56f), rng.Range(.24f, .39f));
                    break;
                case Cue.Poof:
                    for (int i = 0; i < 15; i++)
                        Emit(Kind.Puff, at + rng.Circle(.34f), rng.Circle(rng.Range(1.6f, 2.87f)) +
                            Vector3.up * rng.Range(.18f, 1.99f), .48f, rng.Range(.32f, .59f), rng.Range(.193f, .372f));
                    Stars(at, 12, Kind.Star, 1.2f);
                    break;
                case Cue.Hit:
                    Stars(at, 5, Kind.Star, .64f);
                    break;
                case Cue.Coin:
                    Stars(at, 6, Kind.Star, .46f);
                    break;
                case Cue.Treasure:
                    Stars(at, 14, Kind.Star, .9f);
                    Stars(at, 6, Kind.Glass, .7f);
                    for (int i = 0; i < 2; i++)
                        Emit(Kind.Ring, at - Vector3.up * .5f, Vector3.up * (i + 1) * .9f, 0, .5f + i * .1f, .95f - i * .2f);
                    break;
                case Cue.Upgrade:
                case Cue.Purchase:
                case Cue.Swap:
                    Stars(at, 8, Kind.Star, .87f);
                    break;
                case Cue.Arrive:
                case Cue.Warp:
                case Cue.Magic:
                case Cue.Spawn:
                    Stars(at, 16, Kind.Glass, 1.12f);
                    for (int i = 0; i < 3; i++)
                        Emit(Kind.Ring, at - Vector3.up * .56f, Vector3.up * (i + 1) * 1.1f, 0, .61f + i * .075f, 1.06f - i * .19f);
                    break;
                case Cue.Jump:
                case Cue.Land:
                    var foot = floor.At(effect.at, .07f);
                    if (floor.Submerged)
                    {
                        Bubbles(foot, effect.cue == Cue.Land ? 6 : 10);
                        break;
                    }
                    bool wet = water != null && foot.y < Surface.SeaLevel + .07f;
                    if (wet)
                    {
                        Splash(foot, effect.cue == Cue.Land ? 1.22f : .78f);
                        break;
                    }
                    int count = effect.cue == Cue.Land ? 8 : 4;
                    for (int i = 0; i < count; i++)
                    {
                        var outwards = rng.Circle(1);
                        Emit(Kind.Dust, foot + outwards * .2f, outwards * rng.Range(.7f, 1.7f) +
                            Vector3.up * rng.Range(.35f, 1.1f), 2.2f, .32f, rng.Range(.12f, .263f));
                    }
                    break;
            }
        }

        void Stars(Vector3 at, int count, Kind kind, float size)
        {
            for (int i = 0; i < count; i++)
                Emit(kind, at + rng.Circle(.36f), rng.Circle(rng.Range(1.17f, 2.51f)) * size +
                    Vector3.up * rng.Range(1.84f, 4.76f) * size, 7 * size, rng.Range(.44f, .86f), size * rng.Range(.073f, .184f));
        }

        public void Step(int slot, Character c, float speed, float dt)
        {
            if (floor.Submerged && c.Alive)
            {
                feet[slot] -= dt * (1 + speed * 2.6f);
                if (feet[slot] <= 0)
                {
                    feet[slot] = rng.Range(.39f, .77f);
                    Bubbles(floor.At(c.position, .99f + c.Elevation) + Surface.Flat(c.facing) * .39f, 2);
                }
                return;
            }
            if (!c.Alive || speed < .27f || c.stun > 0 || c.jumpTick > 0)
                return;
            feet[slot] -= dt * speed;
            if (feet[slot] > 0)
                return;
            feet[slot] = .149f;
            var baseAt = floor.At(c.position, .096f) - Surface.Flat(c.facing) * .28f;
            bool wet = water != null && baseAt.y < Surface.SeaLevel + .096f;
            if (wet)
            {
                stepSide[slot] *= -1;
                Splash(baseAt + Surface.Flat(c.facing.Right) * (.11f * stepSide[slot]), .37f + .14f * speed);
                return;
            }
            for (int i = 0; i < 3; i++)
                Emit(Kind.Dust, baseAt + rng.Circle(.136f), rng.Circle(.22f) +
                    Vector3.up * rng.Range(.31f, .83f), 1.12f, .31f, rng.Range(.087f, .164f));
        }

        void Bubbles(Vector3 at, int count)
        {
            for (int i = 0; i < count; i++)
                Emit(Kind.Bubble, at + rng.Circle(rng.Range(.11f, .38f)), rng.Circle(.23f) +
                    Vector3.up * rng.Range(.7f, 1.4f), -.68f, rng.Range(.8f, 1.8f), rng.Range(.029f, .079f));
        }

        void Splash(Vector3 at, float strength)
        {
            at.y = Surface.SeaLevel + .028f;
            water.Contact(at, strength);
            int count = Mathf.RoundToInt(15 * strength * strength);
            for (int i = 0; i < count; i++)
            {
                var d = rng.Circle(1);
                float jump = rng.Range(1.08f, 2.88f) * strength;
                var velocity = d * rng.Range(.62f, 1.86f) + Vector3.up * jump;
                Emit(Kind.Spray, at + d * .16f, velocity, 8, jump * .25f, rng.Range(.019f, .067f));
            }
        }

        public void Animate(float dt, Camera view)
        {
            petals -= dt;
            if (petals < 0 && !floor.Submerged)
            {
                petals = .31f;
                var position = view.transform.position + view.transform.forward * rng.Range(5, 19) + rng.Circle(5) + Vector3.up * 3;
                Emit(Kind.Petal, position, new Vector3(.39f, -.71f, -.16f), .13f, 4.2f, rng.Range(.026f, .071f));
            }
            for (int i = 0; i < pool.Length; i++)
            {
                ref var p = ref pool[i];
                if (p.life == 0)
                    continue;
                p.age += dt;
                if (p.age >= p.life)
                {
                    p.life = 0;
                    p.node.gameObject.SetActive(false);
                    continue;
                }
                float t = p.age / p.life;
                var where = p.start + p.velocity * p.age - Vector3.up * (.5f * p.gravity * p.age * p.age);
                float factor = Mathf.Sin(Mathf.Pow(t, .68f) * Mathf.PI);
                if (p.kind == Kind.Ring)
                    factor = Mathf.Min(1, t * 3f) * Mathf.Pow(1 - t, .19f);
                if (p.kind == Kind.Bubble)
                    where.x += .14f * Mathf.Sin(t * 7 + p.turn);
                if (p.kind == Kind.Petal)
                {
                    where.x += Mathf.Sin(t * 10) * .54f;
                    where.z += Mathf.Cos(t * 7) * .49f;
                }
                p.node.localScale = Vector3.one * (p.radius * factor);
                var spin = Quaternion.Euler(0, 0, p.turn * p.age);
                var rotation = p.kind == Kind.Ring ? Quaternion.identity : p.kind == Kind.Petal ?
                    Quaternion.Euler(p.age * 161, p.turn * p.age, 47) : view.transform.rotation * spin;
                p.node.SetPositionAndRotation(where, rotation);
            }
        }
    }
}
