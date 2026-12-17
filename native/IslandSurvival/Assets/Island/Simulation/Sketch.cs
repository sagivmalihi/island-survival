using System;
using System.Collections.Generic;

namespace Island.Simulation
{
    public enum TailLight { Off, Middle, All }

    // One half of the silhouette. Each point is an outward distance and a
    // height, both normalized to the drawing area. The root is always (0,0).
    // Save a fixed-size stroke, never the pointer events or a picture.
    public static class Sketch
    {
        const string Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        public const int Samples = 24;
        public const int MaxTails = 5;

        public static readonly string Curl = Trace(new Point[]
        {
            default, new Point(.06f, .23f), new Point(.14f, .46f), new Point(.28f, .72f),
            new Point(.47f, .89f), new Point(.66f, .9f), new Point(.81f, .81f),
            new Point(.89f, .67f), new Point(.86f, .49f), new Point(.73f, .4f),
            new Point(.61f, .41f), new Point(.51f, .49f), new Point(.5f, .61f), new Point(.57f, .67f)
        });

        public static bool Valid(string stroke)
        {
            if (string.IsNullOrEmpty(stroke)) return true;
            if (stroke.Length != Samples * 2) return false;
            bool longEnough = false;
            for (int i = 0; i < stroke.Length; i++)
            {
                int k = Alphabet.IndexOf(stroke[i]);
                if (k < 0) return false;
                if (k >= 7) longEnough = true;
            }
            return longEnough;
        }

        public static Point Read(string stroke, int i)
        {
            if (i == 0) return default;
            int start = 2 * (i - 1);
            return new Point(Alphabet.IndexOf(stroke[start]) / 63f, Alphabet.IndexOf(stroke[start + 1]) / 63f);
        }

        // Arc-length samples preserve both slow curls and quick, straight marks.
        public static string Trace(IReadOnlyList<Point> pen)
        {
            if (pen == null || pen.Count < 2 || pen.Count > 256) return null;
            float length = 0;
            for (int i = 1; i < pen.Count; i++)
            {
                if (!pen[i].IsFinite || pen[i].x < 0 || pen[i].z < 0 || pen[i].x > 1 || pen[i].z > 1)
                    return null;
                length += (pen[i] - pen[i - 1]).Length;
            }
            if (length < .11f || pen[0].LengthSquared != 0) return null;
            var text = new char[Samples * 2];
            int edge = 1;
            float start = 0;
            static char Encode(float x) => Alphabet[Math.Max(0, Math.Min(63, (int)(x * 63 + .5f)))];
            for (int i = 1; i <= Samples; i++)
            {
                float wanted = length * i / Samples;
                float width = (pen[edge] - pen[edge - 1]).Length;
                while (start + width < wanted && edge < pen.Count - 1)
                {
                    start += width;
                    edge++;
                    width = (pen[edge] - pen[edge - 1]).Length;
                }
                float t = width < .00001f ? 1 : (wanted - start) / width;
                var p = pen[edge - 1] * (1 - t) + pen[edge] * t;
                text[i * 2 - 2] = Encode(p.x);
                text[i * 2 - 1] = Encode(p.z);
            }
            var stroke = new string(text);
            return Valid(stroke) ? stroke : null;
        }

        public static bool Lights(TailLight mode, int count, int index) =>
            mode == TailLight.All || mode == TailLight.Middle && Math.Abs(2 * index - count + 1) < 2;
    }
}
