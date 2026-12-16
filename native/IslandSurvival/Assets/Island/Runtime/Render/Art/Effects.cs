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
        enum Kind { Puff, Dust, Star, Glass, Ring, Petal }
        struct Particle
        {
            public Transform node;
            public Kind kind;
            public Vector3 start, velocity;
            public float age, life, gravity, radius, turn;
        }

        readonly Particle[] pool = new Particle[90];
        readonly Transform parent;
        readonly Mesh[] shapes = new Mesh[6];
        readonly Material[] colors = new Material[6];
        readonly Scatter rng = new Scatter(229);
        readonly float[] feet = new float[2];
        int next;
        float petals;
        public Effects(Transform parent, Paint paint)
        {
            this.parent = Group(parent, "Puffs and stars");
            void Shape(Kind kind, Color tint, Material mat)
            {
                var b = new Batch();
                switch (kind)
                {
                    case Kind.Ring:
                        b.Ring(Vector3.zero, Vector3.up, 1, .032f, tint, 20);
                        break;
                    case Kind.Glass:
                    case Kind.Star:
                        b.Star(Vector3.zero, 1, tint, kind == Kind.Star ? 5 : 4);
                        break;
                    case Kind.Petal:
                        b.Puff(Vector3.zero, new Vector3(1, .17f, .49f), tint, 6, 3);
                        break;
                    default:
                        b.Puff(Vector3.zero, Vector3.one, tint, 8, 5, .049f);
                        break;
                }
                shapes[(int)kind] = b.Bake(paint, kind.ToString());
                colors[(int)kind] = mat;
            }
            Shape(Kind.Puff, C(0xfffaf0), paint.cloud);
            Shape(Kind.Dust, C(0xffdb9a), paint.unlit);
            Shape(Kind.Star, C(0xffc01b), paint.gold);
            Shape(Kind.Glass, C(0x61e7ff), paint.magic);
            Shape(Kind.Ring, C(0x56eeff), paint.magic);
            Shape(Kind.Petal, C(0xffac91), paint.unlit);
        }

        public void Reset()
        {
            for (int i = 0; i < pool.Length; i++)
            {
                pool[i].life = 0;
                if (pool[i].node)
                    pool[i].node.gameObject.SetActive(false);
            }
        }

        void Emit(Kind kind, Vector3 position, Vector3 velocity, float gravity, float life, float radius)
        {
            ref var p = ref pool[next++ % pool.Length];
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
            var at = Surface.At(effect.at, .77f);
            switch (effect.cue)
            {
                case Cue.Poof:
                    for (int i = 0; i < 15; i++)
                        Emit(Kind.Puff, at + rng.Circle(.34f), rng.Circle(rng.Range(1.6f, 2.87f)) +
                            Vector3.up * rng.Range(.18f, 1.99f), .48f, rng.Range(.32f, .59f), rng.Range(.16f, .31f));
                    Stars(at, 12, Kind.Star, 1.2f);
                    break;
                case Cue.Hit:
                    Stars(at, 5, Kind.Star, .64f);
                    break;
                case Cue.Coin:
                    Stars(at, 6, Kind.Star, .46f);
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
                    var foot = Surface.At(effect.at, .07f);
                    bool wet = foot.y < Surface.SeaLevel + .07f;
                    if (wet)
                        foot.y = Surface.SeaLevel + .057f;
                    int count = effect.cue == Cue.Land ? 8 : 4;
                    for (int i = 0; i < count; i++)
                    {
                        var outwards = rng.Circle(1);
                        Emit(wet ? Kind.Puff : Kind.Dust, foot + outwards * .2f, outwards * rng.Range(.7f, 1.7f) +
                            Vector3.up * rng.Range(.35f, 1.1f), 2.2f, .32f, rng.Range(.055f, .12f));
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
            if (!c.Alive || speed < .27f || c.stun > 0 || c.jumpTick > 0)
                return;
            feet[slot] -= dt * speed;
            if (feet[slot] > 0)
                return;
            feet[slot] = .149f;
            var baseAt = Surface.At(c.position, .096f) - Surface.Flat(c.facing) * .28f;
            bool wet = baseAt.y < Surface.SeaLevel + .07f;
            if (wet)
                baseAt.y = Surface.SeaLevel + .057f;
            for (int i = 0; i < 3; i++)
                Emit(wet ? Kind.Puff : Kind.Dust, baseAt + rng.Circle(.136f), rng.Circle(.22f) +
                    Vector3.up * rng.Range(.31f, .83f), 1.12f, .31f, rng.Range(.043f, .094f));
        }

        public void Animate(float dt, Camera view)
        {
            petals -= dt;
            if (petals < 0)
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
