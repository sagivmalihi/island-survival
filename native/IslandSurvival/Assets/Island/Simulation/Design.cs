using System;

namespace Island.Simulation
{
    public enum Hat { None, Crown, Wizard, Flowers, Bow, Horn, Halo, Antlers, Pirate, Headphones, Space, Cap, Knight, Sprout, Top, Tangerine }
    public enum Garment { None, Skirt, Dress, Tutu }
    public enum Back { None, Butterfly, Feather, Bat, Cape, Jetpack, Shell, Fin, Fairy, Pack }
    public enum Pattern { None, Stripes, Spots, Stars, Hearts, Rainbow, Galaxy, Scales }
    public enum Aura { None, Stardust, Hearts, Fire, Frost, Bubbles, Leaves, Lightning }
    public enum Eyewear { None, Glasses, Shades, Mask }

    // A portable costume recipe, never free text, an image or executable code.
    // Colors are sRGB in 0xRRGGBB form. Zero keeps the artist's colors.
    [Serializable]
    public struct Design : IEquatable<Design>
    {
        public int version;
        public Outfit body;
        public Hat hat;
        public Back back;
        public Garment garment;
        public Pattern pattern;
        public Aura aura;
        public Eyewear glasses;
        public int coat, belly, trim, eyes, hatColor, backColor, patternColor, garmentColor;
        public int variation;
        public string antennae;
        public int tailCount;
        public TailLight tailLight;
        public bool HasAntennae => !string.IsNullOrEmpty(antennae);

        public bool Equals(Design d) => version == d.version && body == d.body && hat == d.hat && back == d.back &&
            garment == d.garment && garmentColor == d.garmentColor && pattern == d.pattern && aura == d.aura && glasses == d.glasses && coat == d.coat && belly == d.belly &&
            trim == d.trim && eyes == d.eyes && hatColor == d.hatColor && backColor == d.backColor &&
            patternColor == d.patternColor && variation == d.variation && tailCount == d.tailCount &&
            tailLight == d.tailLight && (antennae ?? "") == (d.antennae ?? "");

        public bool Valid => version == 1 && body >= Outfit.Dragon && body < Outfit.Custom &&
            hat >= Hat.None && hat <= Hat.Tangerine && garment >= Garment.None && garment <= Garment.Tutu &&
            back >= Back.None && back <= Back.Pack &&
            pattern >= Pattern.None && pattern <= Pattern.Scales && aura >= Aura.None && aura <= Aura.Lightning &&
            glasses >= Eyewear.None && glasses <= Eyewear.Mask && variation >= 0 && variation <= 255 &&
            Sketch.Valid(antennae) && (uint)tailCount <= Sketch.MaxTails &&
            (uint)tailLight <= (uint)TailLight.All && (tailCount != 0 || tailLight == TailLight.Off) &&
            (uint)(coat | belly | trim | eyes | hatColor | backColor | patternColor | garmentColor) <= 0xffffff &&
            (body != Outfit.Fox || HasAntennae || tailCount != 0 || (coat | belly | trim | eyes) != 0 || hat != Hat.None || back != Back.None ||
             garment != Garment.None || pattern != Pattern.None || glasses != Eyewear.None || aura != Aura.None);
    }

    public static class Outfits
    {
        public static bool CanWear(Outfit outfit, bool fox, bool custom) =>
            outfit >= Outfit.Dragon && outfit <= Outfit.Custom &&
            (outfit != Outfit.Fox || fox) && (outfit != Outfit.Custom || custom);

        public static Outfit Next(Outfit current, bool fox, bool custom, int direction = 1)
        {
            const int count = (int)Outfit.Custom + 1;
            do
            {
                current = (Outfit)(((int)current + (direction < 0 ? -1 : 1) + count) % count);
            }
            while (!CanWear(current, fox, custom));
            return current;
        }
    }
}
