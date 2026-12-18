using System;
using System.IO;
using System.Collections.Generic;
using Island.Simulation;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Island
{
    // The photo never enters the simulation, a build directory, a network request, or the logs.
    public sealed class LocalProfile : IDisposable
    {
        const string NameKey = "forest.name", FoxKey = "forest.fox", OutfitKey = "forest.outfit", SoundKey = "forest.audio";
        const string LibraryKey = "island.designs", LookKey = "island.look";
        const int Capacity = 6;
        readonly List<Design> designs = new List<Design>(Capacity);
        public IReadOnlyList<Design> Designs => designs;
        public Design Latest => designs.Count == 0 ? default : designs[0];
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
            if (!temporary)
            {
                RestoreDesigns(PlayerPrefs.GetString(LibraryKey, ""));
                var saved = ReadLook(PlayerPrefs.GetString(LookKey, ""), PlayerPrefs.GetInt(OutfitKey));
                if (Outfits.CanWear(saved, Fox, Latest.Valid))
                    Look = saved;
            }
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

        // The first studio build serialized Custom as slot 10. Named choices
        // keep the album selected even when a new animal is added to the grid.
        public static Outfit ReadLook(string stored, int oldSlot)
        {
            if (string.IsNullOrEmpty(stored))
                return oldSlot == 10 ? Outfit.Custom :
                    oldSlot >= 0 && oldSlot < 10 ? (Outfit)oldSlot : Outfit.Dragon;
            return Enum.TryParse(stored, out Outfit value) && value.ToString() == stored &&
                Enum.IsDefined(typeof(Outfit), value) ? value : Outfit.Dragon;
        }

        [Serializable]
        sealed class Album
        {
            public Design[] items;
        }

        public void RestoreDesigns(string json)
        {
            if (string.IsNullOrEmpty(json) || json.Length > 10000) return;
            try
            {
                var data = JsonUtility.FromJson<Album>(json);
                if (data?.items == null) return;
                designs.Clear();
                foreach (var item in data.items)
                    if (item.Valid && designs.Count < Capacity && !designs.Contains(item))
                        designs.Add(item);
            }
            catch (ArgumentException) { }
        }

        public string EncodeDesigns() => JsonUtility.ToJson(new Album { items = designs.ToArray() });

        // Keep the six most recent creations. Selecting a saved design moves it
        // to the front. A new game or a change of world never consumes a slot.
        public void Keep(Design design)
        {
            if (!design.Valid) return;
            designs.Remove(design);
            designs.Insert(0, design);
            if (designs.Count > Capacity)
                designs.RemoveAt(Capacity);
            SaveAlbum();
        }

        // Match the confirmed design, never the position of a shifting thumbnail.
        public bool RemoveDesign(Design design)
        {
            if (!design.Valid || !designs.Remove(design)) return false;
            if (Look == Outfit.Custom && designs.Count == 0)
                Look = Outfit.Dragon;
            SaveAlbum();
            return true;
        }

        void SaveAlbum()
        {
            if (temporary) return;
            PlayerPrefs.SetString(LibraryKey, EncodeDesigns());
            PlayerPrefs.SetString(LookKey, Look.ToString());
            PlayerPrefs.Save();
        }

        public void Store(string name, Outfit outfit, bool fox)
        {
            name = name?.Trim() ?? "";
            if (name == Name && outfit == Look && fox == Fox)
                return;
            Name = name;
            Fox = fox;
            Look = Outfits.CanWear(outfit, fox, Latest.Valid) ? outfit : Outfit.Dragon;
            if (temporary)
                return;
            PlayerPrefs.SetString(NameKey, Name);
            PlayerPrefs.SetInt(FoxKey, Fox ? 1 : 0);
            PlayerPrefs.SetString(LookKey, Look.ToString());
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
