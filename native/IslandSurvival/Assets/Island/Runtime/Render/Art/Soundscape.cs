using System;
using System.Collections.Generic;
using Island.Simulation;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Island.Art
{
    // A small original mallet tune and short synthesized cues. No audio download or microphone.
    public sealed class Soundscape : IDisposable
    {
        const int Hz = 22050;
        readonly AudioSource music, cues;
        readonly Dictionary<Cue, AudioClip> sounds = new Dictionary<Cue, AudioClip>();
        readonly AudioClip tap, ending;
        readonly AudioClip[] shots = new AudioClip[Weapons.Count];
        readonly AudioClip[] songs = new AudioClip[3];
        readonly bool quiet;

        public Soundscape(GameObject host, bool quiet)
        {
            this.quiet = quiet;
            music = host.AddComponent<AudioSource>();
            cues = host.AddComponent<AudioSource>();
            music.playOnAwake = cues.playOnAwake = false;
            music.loop = true;
            music.volume = .18f;
            cues.volume = .43f;
            music.clip = songs[(int)Realm.Forest] = Song();
            tap = Bell("Button", .18f, 638, 851);
            ending = Bell("See you again", 1.35f, 659, 587, 493, 392, 262);
            sounds[Cue.Coin] = Bell("Gold", .38f, 983, 1318);
            sounds[Cue.Hit] = Pop("Bonk", .20f, 273, 95);
            sounds[Cue.Impact] = Pop("Ping", .13f, 811, 232);
            sounds[Cue.Burst] = Pop("Confetti", .45f, 323, 45);
            shots[(int)Gear.Bow] = Pop("Twang", .185f, 477, 143);
            shots[(int)Gear.Wand] = Bell("Twinkle", .26f, 880, 1320);
            shots[(int)Gear.Rifle] = Pop("Dart", .116f, 807, 95);
            shots[(int)Gear.Bazooka] = Pop("Cork", .29f, 130, 427);
            sounds[Cue.Swing] = Pop("Swish", .14f, 179, 70);
            sounds[Cue.Poof] = Pop("Poof", .49f, 527, 56);
            sounds[Cue.Spawn] = Bell("Back", .56f, 392, 523, 659);
            sounds[Cue.Swap] = Bell("Costume", .35f, 659, 880);
            sounds[Cue.Magic] = Bell("Crystal", 1.1f, 587, 740, 880, 1174, 1480);
            sounds[Cue.Arrive] = Bell("Ripple", .7f, 1046, 784, 1174);
            sounds[Cue.Jump] = Pop("Hop", .20f, 180, 670);
            sounds[Cue.Land] = Pop("Landing", .12f, 159, 61);
            sounds[Cue.Purchase] = Bell("Shop", .7f, 523, 659, 784, 1046);
            sounds[Cue.Upgrade] = Bell("Found", .53f, 523, 784, 986);
            sounds[Cue.Treasure] = Bell("Treasure", .62f, 784, 1046, 1318, 1568);
            sounds[Cue.Slide] = Pop("Stones slide", .8f, 131, 49);
            sounds[Cue.Finish] = Bell("Fanfare", 1.5f, 523, 659, 784, 1046, 1318);
        }

        public void In(Realm realm)
        {
            if (!songs[(int)realm])
                songs[(int)realm] = TravelSong(realm == Realm.Reef);
            if (music.clip == songs[(int)realm]) return;
            music.Stop();
            music.clip = songs[(int)realm];
            if (!music.mute) music.Play();
        }

        public void Enabled(bool on)
        {
            music.mute = cues.mute = quiet || !on;
            if (on && !quiet && !music.isPlaying)
                music.Play();
        }

        public void Tap()
        {
            if (!cues.mute)
                cues.PlayOneShot(tap, .47f);
        }
        public void End()
        {
            if (!cues.mute)
                cues.PlayOneShot(ending, .75f);
        }
        public void Sound(Effect effect, float distance)
        {
            if (cues.mute) return;
            AudioClip sound;
            if (effect.cue == Cue.Shot) sound = shots[(int)effect.gear];
            else if (!sounds.TryGetValue(effect.cue, out sound)) return;
            float strength = effect.slot == 0 ? 1 : .61f * Mathf.InverseLerp(20, 3, distance);
            // The whole maze hears a push and the end of a round, and a rival's find is
            // news even from the far side.
            if (effect.cue is Cue.Slide or Cue.Finish) strength = 1;
            if (effect.cue == Cue.Treasure) strength = Mathf.Max(strength, .3f);
            if (effect.cue is Cue.Swing or Cue.Shot or Cue.Impact)
                strength *= .34f;
            if (effect.cue == Cue.Jump || effect.cue == Cue.Land)
                strength *= .5f;
            if (strength > .01f)
                cues.PlayOneShot(sound, strength);
        }

        static AudioClip Audio(string name, float[] samples)
        {
            var clip = AudioClip.Create(name, samples.Length, 1, Hz, false);
            clip.SetData(samples, 0);
            return clip;
        }

        static void Pluck(float[] buffer, float start, float duration, double frequency, double gain)
        {
            int begin = (int)(start * Hz);
            int length = Math.Min((int)(duration * Hz), buffer.Length - begin);
            if (length <= 0)
                return;
            double phase = 2 * Math.PI * frequency / Hz;
            for (int i = 0; i < length; i++)
            {
                double t = (double)i / length;
                double tone = Math.Sin(phase * i) + .23 * Math.Sin(phase * i * 2.004) + .11 * Math.Sin(phase * i * 4.02);
                double env = Math.Min(1, i / 95.0) * Math.Exp(-5.0 * t) * (1 - t);
                buffer[begin + i] += (float)(gain * tone * env);
            }
        }

        static AudioClip Bell(string name, float duration, params int[] tones)
        {
            var samples = new float[(int)(duration * Hz)];
            float step = duration * .55f / tones.Length;
            for (int i = 0; i < tones.Length; i++)
                Pluck(samples, i * step, duration * .69f, tones[i], .44);
            return Audio(name, samples);
        }

        static AudioClip Pop(string name, float duration, float high, float low)
        {
            var samples = new float[(int)(duration * Hz)];
            double phase = 0;
            for (int i = 0; i < samples.Length; i++)
            {
                double t = (double)i / samples.Length;
                phase += (low + (high - low) * (1 - t) * (1 - t)) * Math.PI * 2 / Hz;
                samples[i] = (float)(.53 * Math.Sin(phase) * Math.Exp(-4 * t) * (1 - t) * Math.Min(1, i / 83.0));
            }
            return Audio(name, samples);
        }

        static AudioClip Song()
        {
            // Eight pairs of bars. The melody leaves space for cues and the forest.
            const float beat = .586f;
            var samples = new float[(int)(Hz * beat * 64)];
            int[] bass = { 48, 53, 45, 43, 48, 53, 43, 48 };
            int[] motif = { 76, 79, 81, 84, 81, 79, 76, 72, 74, 76, 79, 76, 74, 72, 69, 67 };
            int[] rhythm = { 0, 3, 4, 7, 10, 12 };
            double Note(int midi) => 440 * Math.Pow(2, (midi - 69) / 12.0);
            for (int bar = 0; bar < 8; bar++)
            {
                int root = bass[bar];
                float start = bar * beat * 8;
                for (int i = 0; i < 4; i++)
                {
                    Pluck(samples, start + beat * 2 * i, 1.75f, Note(root + (i == 2 ? 7 : 0)), .24);
                    Pluck(samples, start + beat * (2 * i + .63f), .81f, Note(root + 19), .076);
                }
                for (int j = 0; j < rhythm.Length; j++)
                {
                    int n = motif[(bar * 5 + j) % motif.Length];
                    if (bar == 7)
                        n = new[] { 74, 76, 79, 76, 74, 72 }[j];
                    if (bar % 3 == 2 && j > 2)
                        break;
                    float when = start + rhythm[j] * beat * .5f;
                    Pluck(samples, when, 1.03f, Note(n), .178);
                    Pluck(samples, when + .22f, .78f, Note(n), .042);
                }
            }
            return Audio("On the way to the lagoon", samples);
        }

        static AudioClip TravelSong(bool reef)
        {
            // Six beats per phrase. In the reef the long notes overlap like
            // bells through water. The station answers a ticking two-note bass
            // with shorter, slightly swung notes on an old electric piano.
            float beat = reef ? .548f : .383f;
            var samples = new float[(int)(Hz * beat * 48)];
            int[] roots = reef ? new[] { 50, 48, 46, 45, 43, 46, 48, 45 } :
                new[] { 48, 45, 41, 43, 48, 45, 50, 43 };
            int[] melody = reef ? new[] { 74, 77, 81, 84, 81, 79, 76, 72, 70, 69, 72, 77, 76, 69, 72, 76 } :
                new[] { 76, 74, 72, 67, 69, 72, 76, 79, 77, 76, 72, 69, 71, 72, 74, 79 };
            double Note(int midi) => 440 * Math.Pow(2, (midi - 69) / 12.0);
            for (int bar = 0; bar < 8; bar++)
            {
                float t = 6 * bar * beat;
                int root = roots[bar];
                Pluck(samples, t, reef ? 2.81f : 1.48f, Note(root), .24);
                Pluck(samples, t + beat * 3, reef ? 1.97f : 1.22f, Note(root + 7), .16);
                for (int k = 0; k < 4; k++)
                {
                    if (bar == 7 && k > 1) continue;
                    int high = melody[(bar % 4) * 4 + k] + (bar >= 4 && k == 1 ? 12 : 0);
                    float when = t + beat * (reef ? k * 1.43f : k * 1.5f + (k % 2) * .23f);
                    Pluck(samples, when, reef ? 2.26f : .84f, Note(high), reef ? .125 : .162);
                    Pluck(samples, when + beat * .68f, .91f, Note(high), reef ? .054 : .027);
                    if (reef && k % 2 == 0)
                        Pluck(samples, when + beat * 1.21f, .72f, Note(high + 12), .036);
                    if (!reef && k % 2 == 1)
                        Pluck(samples, when, .73f, Note(root + 19), .068);
                }
            }
            return Audio(reef ? "Below the blue arch" : "Last tram home", samples);
        }

        public void Dispose()
        {
            foreach (var shot in shots) if (shot) Object.Destroy(shot);
            foreach (var pair in sounds)
                Object.Destroy(pair.Value);
            foreach (var song in songs)
                if (song) Object.Destroy(song);
            Object.Destroy(tap);
            Object.Destroy(ending);
        }
    }
}
