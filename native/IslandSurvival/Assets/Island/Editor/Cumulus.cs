using UnityEngine;
using static UnityEngine.Mathf;

namespace Island.Editor
{
    // A cylindrical relief of cumulus clouds. Each billow has a depth, so it
    // can cast a soft shadow on the one behind it. This work happens in the
    // editor. The runtime sky only needs one filtered sample and a slow drift.
    static class Cumulus
    {
        public const int Width = 4096, Height = 512;
        const int Mask = Width - 1;
        readonly struct Puff
        {
            public readonly float x, y, z, r;
            public Puff(float x, float y, float z, float r)
            {
                this.x = x; this.y = y; this.z = z; this.r = r;
            }
        }

        public static Color32[] Bake(Color32[] noise, Vector3 light)
        {
            var random = new System.Random(681);
            float Roll(float lo, float hi) => lo + (hi-lo)*(float)random.NextDouble();
            var field = new float[Width*Height];
            var alpha = new float[field.Length];

            // A field of overlapping irregular domes, with smaller turrets
            // eroding the contours and flatter banks underneath.
            void Billow(Puff p, float floor, float height)
            {
                int limit = CeilToInt(p.r*1.19f);
                for (int y = Max(0, (int)p.y-limit); y <= Min(Height-1, (int)p.y+limit); y++)
                {
                    float v = (y-p.y) / (p.r*height);
                    for (int x = (int)p.x-limit; x <= (int)p.x+limit; x++)
                    {
                        float u = (x-p.x) / p.r;
                        float edge = 1 - u*u - v*v;
                        if (edge < -.34f) continue;
                        int at = y*Width + (x & Mask);
                        float grain = noise[(x&511) + (y&511)*512].r / 255f - .5f;
                        float detail = noise[((3*x+391)&511) + ((3*y+90)&511)*512].r/255f-.5f;
                        float turbulence = grain + detail*.42f;
                        float baseHeight = y-floor + grain*13 + detail*5;
                        float relief = edge + .61f*turbulence;
                        float density = Clamp01((relief+.13f)*2.2f) * Clamp01(baseHeight*.09f);
                        if (density < .001f) continue;
                        var depth = 96 + p.z + p.r * Sqrt(Max(0,relief)) + 4*detail;
                        field[at] = Max(field[at], depth);
                        alpha[at] = Max(alpha[at], density);
                    }
                }
            }

            for (int group = 0; group < 20; group++)
            {
                float x = group * Width / 20f + Roll(-83, 83);
                float s = Roll(.3f, .91f);
                if (group == 11 || group == 17 || group == 6) s = 1.26f;
                float floor = Roll(36, 126);
                float radius = Roll(66, 121)*s;
                Billow(new Puff(x, floor+20*s, 6, radius*1.72f), floor-7, .29f);
                for (int i = -4; i <= 4; i++)
                {
                    float f = i / 4f;
                    float r = radius * (.94f-.67f*Abs(f))*Roll(.57f, 1.16f);
                    var dome = new Puff(x+f*radius*1.53f, floor+r*Roll(.56f,1.26f), Roll(-27,25), r);
                    Billow(dome, floor, .93f);
                    for (int k = 0; k < 7; k++)
                    {
                        float angle = Roll(-.55f, PI+.55f);
                        var bud = new Puff(dome.x+Cos(angle)*r*.79f, dome.y+Sin(angle)*r*.68f,
                            dome.z+Roll(.12f,.79f)*r, r*Roll(.17f,.44f));
                        Billow(bud, floor, 1);
                    }
                }
            }

            var result = new Color32[field.Length];
            float Relief(int x, int y) => y >= Height || y < 0 ? 0 : field[(x & Mask)+y*Width];
            for (int x = 0; x < Width; x++)
            {
                float angle = (x/(float)Width-.5f)*(2*PI);
                float side = light.x*Cos(angle) - light.z*Sin(angle);
                float front = -light.x*Sin(angle) - light.z*Cos(angle);
                for (int y = 0; y < Height; y++)
                {
                    int i = y*Width+x;
                    if (alpha[i] <= .002f) continue;
                    float h = field[i];
                    float dx = (Relief(x-6,y) - Relief(x+6,y))*.053f +
                        (Relief(x-2,y) - Relief(x+2,y))*.091f;
                    float dy = (Relief(x,y-6) - Relief(x,y+6))*.053f +
                        (Relief(x,y-2) - Relief(x,y+2))*.091f;
                    float ndl = (dx*side+dy*light.y+front) / Sqrt(1+dx*dx+dy*dy);
                    float shade = 0;
                    for (int k = 1; k <= 8; k++)
                    {
                        float distance = 1.75f*k*k;
                        float blocker = Relief(x+RoundToInt(side*distance),y+RoundToInt(light.y*distance));
                        shade += Clamp01((blocker-h-front*distance)*.036f);
                    }
                    float top = Clamp01((y-31f)/155);
                    float sun = Clamp01(.44f + .38f*ndl + .49f*top - .07f*shade);
                    float silver = Clamp01(.93f-.14f*shade) * (.24f+.76f*top);
                    // Premultiplied so linear filtering does not paint a dark edge.
                    result[i] = new Color(alpha[i], sun*alpha[i], silver*alpha[i], 1);
                }
            }
            return result;
        }
    }
}
