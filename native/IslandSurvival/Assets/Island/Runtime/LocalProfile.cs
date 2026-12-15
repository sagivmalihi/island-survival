using System;
using System.IO;
using Island.Simulation;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Island
{
    // The photo never enters the simulation, a build directory, a network request, or the logs.
    public sealed class LocalProfile : IDisposable
    {
        const string NameKey = "forest.name", FoxKey = "forest.fox", OutfitKey = "forest.outfit", SoundKey = "forest.audio";
        readonly string photoPath;
        readonly bool temporary;
        public string Name { get; private set; }
        public bool Fox { get; private set; }
        public Outfit Look { get; private set; }
        public bool Sound { get; private set; }
        public Texture2D Photo { get; private set; }

        public LocalProfile(bool temporary) : this(temporary, temporary ? null :
            Path.Combine(Application.temporaryCachePath, "island-badge.png"))
        { }

        // A separate cache path lets tests exercise the file lifecycle with a generated
        // badge and a temporary identity, without accessing the player's own data.
        public LocalProfile(bool temporary, string photoPath)
        {
            this.temporary = temporary;
            this.photoPath = photoPath;
            Name = temporary ? "" : PlayerPrefs.GetString(NameKey, "");
            Fox = !temporary && PlayerPrefs.GetInt(FoxKey, 0) == 1;
            Look = Fox && PlayerPrefs.GetInt(OutfitKey) == 1 ? Outfit.Fox : Outfit.Dragon;
            Sound = temporary || PlayerPrefs.GetInt(SoundKey, 1) == 1;
            if (photoPath == null)
                return;
            try
            {
                var cache = new FileInfo(photoPath);
                if (!cache.Exists || cache.Length > 1024 * 1024)
                    return;
                var data = File.ReadAllBytes(photoPath);
                var photo = new Texture2D(2, 2, TextureFormat.RGBA32, false);
                if (photo.LoadImage(data, true))
                    Photo = photo;
                else
                    Object.Destroy(photo);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        public void Store(string name, Outfit outfit, bool fox)
        {
            name = name?.Trim() ?? "";
            if (name == Name && outfit == Look && fox == Fox)
                return;
            Name = name;
            Fox = fox;
            Look = fox ? outfit : Outfit.Dragon;
            if (temporary)
                return;
            PlayerPrefs.SetString(NameKey, Name);
            PlayerPrefs.SetInt(FoxKey, Fox ? 1 : 0);
            PlayerPrefs.SetInt(OutfitKey, Look == Outfit.Fox ? 1 : 0);
            PlayerPrefs.Save();
        }

        public void Mute()
        {
            Sound = !Sound;
            if (temporary)
                return;
            PlayerPrefs.SetInt(SoundKey, Sound ? 1 : 0);
            PlayerPrefs.Save();
        }

        public bool SetPhoto(Texture2D image)
        {
            if (photoPath != null)
            {
                try
                {
                    if (image)
                        File.WriteAllBytes(photoPath, image.EncodeToPNG());
                    else
                        File.Delete(photoPath);
                }
                catch (IOException) { return false; }
                catch (UnauthorizedAccessException) { return false; }
            }
            if (Photo)
                Object.Destroy(Photo);
            Photo = image;
            return true;
        }

        public void Dispose() { if (Photo) Object.Destroy(Photo); }
    }
}
