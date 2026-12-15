using System;
using System.Collections;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Island.Input
{
    public enum CameraState { Waiting, Preview, Missing, Denied, Failed }

    public sealed class BadgeCamera : IDisposable
    {
        const int Size = 240;
        readonly MonoBehaviour host;
        readonly bool review;
        WebCamTexture stream;
        Color32[] pixels;
        readonly Color32[] square = new Color32[Size * Size];
        Texture2D live;
        Coroutine pending;
        float next, deadline;
        public CameraState Status { get; private set; }
        public bool RequestingPermission { get; private set; }
        public Texture2D Texture => live;

        public BadgeCamera(MonoBehaviour host, bool review) { this.host = host; this.review = review; }
        public void Open()
        {
            Close();
            Status = CameraState.Waiting;
            if (review)
            {
                for (int y = 0; y < Size; y++)
                    for (int x = 0; x < Size; x++)
                    {
                        bool light = ((x / 40 + y / 40) & 1) == 1;
                        square[y * Size + x] = light ? new Color32(252, 182, 60, 255) : new Color32(0, 161, 181, 255);
                    }
                Paint();
                return;
            }
            pending = host.StartCoroutine(Authorize());
        }

        IEnumerator Authorize()
        {
            if (!Application.HasUserAuthorization(UserAuthorization.WebCam))
            {
                // The permission sheet itself can take focus. Never start the
                // camera until the game is in front again.
                RequestingPermission = true;
                yield return Application.RequestUserAuthorization(UserAuthorization.WebCam);
                while (!Application.isFocused)
                    yield return null;
                RequestingPermission = false;
            }
            if (!Application.HasUserAuthorization(UserAuthorization.WebCam))
            {
                Status = CameraState.Denied;
                yield break;
            }
            var cameras = WebCamTexture.devices;
            if (cameras.Length == 0)
            {
                Status = CameraState.Missing;
                yield break;
            }
            string device = cameras[0].name;
            foreach (var camera in cameras)
                if (camera.isFrontFacing)
                { device = camera.name; break; }
            stream = new WebCamTexture(device, 640, 480, 18);
            stream.Play();
            deadline = Time.realtimeSinceStartup + 8;
        }

        public void Read()
        {
            if (!stream)
                return;
            float now = Time.realtimeSinceStartup;
            if (now > deadline && !live)
            { Close(); Status = CameraState.Failed; return; }
            if (now < next || !stream.didUpdateThisFrame || stream.width < 64 || stream.height < 64)
                return;
            next = now + 1 / 15f;
            int w = stream.width, h = stream.height;
            if (pixels == null || pixels.Length != w * h)
                pixels = new Color32[w * h];
            stream.GetPixels32(pixels);
            Crop(pixels, w, h, stream.videoRotationAngle, stream.videoVerticallyMirrored, square, Size);
            Paint();
        }

        public static void Crop(Color32[] source, int width, int height, int rotation, bool flipped, Color32[] output, int size)
        {
            int span = Math.Min(width, height);
            for (int y = 0; y < size; y++)
                for (int x = 0; x < size; x++)
                {
                    int u = span - 1 - x * span / size, v = y * span / size;
                    switch (rotation)
                    {
                        case 90:
                            (u, v) = (span - 1 - v, u);
                            break;
                        case 180:
                            (u, v) = (span - 1 - u, span - 1 - v);
                            break;
                        case 270:
                            (u, v) = (v, span - 1 - u);
                            break;
                    }
                    if (flipped)
                        v = span - 1 - v;
                    output[y * size + x] = source[(v + (height - span) / 2) * width + u + (width - span) / 2];
                }
        }

        void Paint()
        {
            if (!live)
                live = new Texture2D(Size, Size, TextureFormat.RGBA32, false);
            live.SetPixels32(square);
            live.Apply(false);
            Status = CameraState.Preview;
        }

        public Texture2D Take()
        {
            if (Status != CameraState.Preview || !live)
                return null;
            var result = live;
            live = null;
            return result;
        }

        public void Close()
        {
            RequestingPermission = false;
            if (pending != null)
                host.StopCoroutine(pending);
            pending = null;
            if (stream)
            {
                stream.Stop();
                Object.Destroy(stream);
                stream = null;
            }
            if (live)
                Object.Destroy(live);
            live = null;
            Array.Clear(square, 0, square.Length);
            if (pixels != null)
                Array.Clear(pixels, 0, pixels.Length);
            pixels = null;
        }

        public void Dispose() => Close();
    }
}
