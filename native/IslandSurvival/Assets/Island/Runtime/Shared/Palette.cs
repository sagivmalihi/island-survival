using UnityEngine;

namespace Island.Shared
{
    public static class Palette
    {
        public static Color C(int rgb, float alpha = 1) =>
            new Color((rgb >> 16 & 255) / 255f, (rgb >> 8 & 255) / 255f, (rgb & 255) / 255f, alpha);
        public static Color Dye(Color color, float t) =>
            new Color(color.r * t, color.g * t, color.b * t, color.a);
        public static Transform Group(Transform parent, string name)
        {
            var t = new GameObject(name).transform;
            t.SetParent(parent, false);
            return t;
        }
    }
}
