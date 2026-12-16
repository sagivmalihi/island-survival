using Island.Art;
using Island.Input;
using Island.Simulation;
using Island.UI;
using Island.World;
using UnityEngine;

namespace Island
{
    public sealed class IslandGame : MonoBehaviour
    {
        const float StepTime = 1f / Rules.Rate;
        readonly Runner runner = new Runner();
        readonly Intent?[] intents = new Intent?[2];
        readonly Point[] from = new Point[2];
        readonly Controls controls = new Controls();
        readonly FramePacing pacing = new FramePacing();
        LocalProfile profile;
        BadgeCamera portrait;
        Texture2D chart;
        Soundscape sound;
        float accumulator;
        int number;
        bool firstShop;
        bool review;
        bool photoFailed;

        public ForestView View { get; private set; }
        public GameState State { get; private set; }
        public Kit Kit { get; private set; }
        public Welcome Home { get; private set; }
        public Hud Hud { get; private set; }
        public Dialogs Dialogs { get; private set; }
        public Page ScreenPage { get; private set; }
        public Character Player => State.players[0];
#if ISLAND_REVIEW || UNITY_EDITOR
        internal float ReviewDelta { get; set; }
#endif

        void Start()
        {
            QualitySettings.vSyncCount = 0;
            Application.targetFrameRate = pacing.Target;
#if ISLAND_REVIEW
            review = true;
            Application.runInBackground = true;
#else
            review = Application.isEditor;
#endif
            profile = new LocalProfile(review);
            portrait = new BadgeCamera(this, review);
            State = Rules.Start(Hebrew.DefaultName, 72, profile.Fox, profile.Look);
            View = new ForestView(transform, GetComponentInChildren<Camera>(), State);
            chart = IslandMap.Chart(State);
            Kit = new Kit(gameObject);
            Home = new Welcome(Kit);
            Hud = new Hud(Kit, chart);
            Dialogs = new Dialogs(Kit, chart);
            Kit.Layout = (w, h) => { Home.Layout(w, h); Hud.Layout(w, h); Dialogs.Layout(w, h); };
            sound = new Soundscape(gameObject, review);
            sound.Enabled(profile.Sound);
            Kit.Feedback = sound.Tap;
            Wire();
            Home.Profile(profile.Name, profile.Look, profile.Fox);
            Home.SetSound(profile.Sound);
            ApplyPhoto();
            Navigate(Page.Home);
            View.Welcome(State, Home.Selected, 0, 0);
#if ISLAND_REVIEW
            if (!IslandPhotography.TryStart(this))
                StartCoroutine(new ReviewRoute(this).Run());
#endif
        }

        void Wire()
        {
            Home.Begin = Play;
            Home.Camera = () => Navigate(Page.Photo);
            Home.Keyboard = () => Navigate(Page.Keyboard);
            Home.ToggleSound = Toggle;
            Home.Preview = () => View.actors[0].React(Cue.Swap, Gear.Sword);
            Hud.Move = v => controls.stick = v;
            Hud.Sprint = held => controls.stickRun = held;
            Hud.Jump = controls.Jump;
            Hud.Look = d => controls.look += d;
            Hud.Strike = controls.Attack;
            Hud.Click = controls.Mouse;
            Hud.Shop = () => Navigate(Page.Shop);
            Hud.Pause = () => Navigate(Page.Pause);
            Hud.Map = () => Navigate(Page.Map);
            Hud.Equip = () => controls.Equip(Player.gear == Gear.Sword ? Gear.Hammer : Gear.Sword);
            Hud.Wear = () => controls.Wear(Player.outfit == Outfit.Fox ? Outfit.Dragon : Outfit.Fox);
            Dialogs.Navigate = Navigate;
            Dialogs.Back = Back;
            Dialogs.Again = Play;
            Dialogs.Mute = Toggle;
            Dialogs.SetName = text =>
            {
                Home.field.value = text;
                Navigate(Page.Home);
            };
            Dialogs.Purchase = item =>
            {
                Navigate(Page.Play);
                controls.Buy(item);
            };
            Dialogs.Warp = p =>
            {
                if (!Player.hasTeleport || Player.teleportCooldown > 0)
                    return;
                Navigate(Page.Play);
                controls.Warp(p);
            };
            Dialogs.Photo = () =>
            {
                var image = portrait.Take();
                if (!image)
                    return;
                if (StorePhoto(image))
                    return;
                Destroy(image);
            };
            Dialogs.Forget = () => StorePhoto(null);
        }

        bool StorePhoto(Texture2D photo)
        {
            if (!profile.SetPhoto(photo))
            {
                portrait.Close();
                photoFailed = true;
                Dialogs.Preview(null, Hebrew.PhotoError);
                return false;
            }
            ApplyPhoto();
            Navigate(Page.Home);
            return true;
        }

        void ApplyPhoto()
        {
            Home.SetPhoto(profile.Photo);
            Hud.Photo(profile.Photo);
        }

        void Toggle()
        {
            profile.Mute();
            sound.Enabled(profile.Sound);
            Home.SetSound(profile.Sound);
            Dialogs.SetSound(profile.Sound);
        }

        void Play()
        {
            pacing.Reset();
            Application.targetFrameRate = pacing.Target;
            if (ScreenPage == Page.Home)
                profile.Store(Home.field.value, Home.Wearable, profile.Fox);
            State = Rules.Start(Home.PlayerName, (uint)(72 + number++), profile.Fox, profile.Look);
            for (int i = 0; i < from.Length; i++)
                from[i] = State.players[i].position;
            View.Reset(State);
            View.Show(State, from, 1, 0);
            firstShop = false;
            Hud.Reset();
            Navigate(Page.Play);
        }

        void Navigate(Page page)
        {
            if (!Player.Alive && (page == Page.Shop || page == Page.Map))
                return;
            if (ScreenPage == Page.Photo)
                portrait.Close();
            if (page == Page.Home && (ScreenPage == Page.Confirm || ScreenPage == Page.End))
            {
                Home.Profile(profile.Name, profile.Look, profile.Fox);
                State = Rules.Start(Home.PlayerName, 72, profile.Fox, profile.Look);
                View.Reset(State);
            }
            ScreenPage = page;
            Hud.CancelTouches();
            controls.Cancel();
            accumulator = 0;
            Kit.Show(Home.root, page == Page.Home);
            Kit.Show(Hud.root, page == Page.Play);
            Dialogs.Display(page, State, Home.field.value, profile.Sound, profile.Photo != null);
            if (page == Page.Photo)
            {
                photoFailed = false;
                portrait.Open();
            }
            if (page == Page.End)
                sound.End();
        }

        void Back()
        {
            switch (ScreenPage)
            {
                case Page.Map:
                case Page.Pause:
                case Page.Shop:
                    Navigate(Page.Play);
                    break;
                case Page.Confirm:
                    Navigate(Page.Pause);
                    break;
                case Page.Play:
                    Navigate(Page.Pause);
                    break;
                case Page.End:
                case Page.Keyboard:
                case Page.Photo:
                    Navigate(Page.Home);
                    break;
                case Page.Home:
                    Home.field.Blur();
                    break;
            }
        }

        void LateUpdate() => View?.water.Frame();

        void Update()
        {
            if (View == null || Dialogs == null)
                return;
            if (Application.isMobilePlatform)
                Kit.RefreshInsets();
            float dt = Mathf.Min(Time.unscaledDeltaTime, .1f);
#if ISLAND_REVIEW || UNITY_EDITOR
            if (ReviewDelta > 0)
                dt = ReviewDelta;
#endif
            controls.Read(ScreenPage == Page.Play, Player.gear, Player.outfit, Player.hasFox);
            if (controls.keyboardUsed)
                Kit.UseKeyboard();
            if (controls.escape)
                Back();
            else if (controls.map && (ScreenPage == Page.Play || ScreenPage == Page.Map))
                Navigate(ScreenPage == Page.Play ? Page.Map : Page.Play);
            else if (controls.shop && (ScreenPage == Page.Play || ScreenPage == Page.Shop))
                Navigate(ScreenPage == Page.Play ? Page.Shop : Page.Play);
            else if (controls.accept && ScreenPage == Page.Home && !Home.Editing)
                Play();

            if (ScreenPage == Page.Photo && !photoFailed)
            {
                portrait.Read();
                string status = portrait.Status switch
                {
                    CameraState.Missing => Hebrew.CameraMissing,
                    CameraState.Denied => Hebrew.Denied,
                    CameraState.Failed => Hebrew.NoPhoto,
                    CameraState.Waiting => Hebrew.Opening,
                    _ => ""
                };
                Dialogs.Preview(portrait.Texture, status);
            }
            if (ScreenPage == Page.Home || ScreenPage == Page.Photo || ScreenPage == Page.Keyboard)
                View.Welcome(State, Home.Selected, Home.Spin, dt);
            if (ScreenPage != Page.Play)
                return;

            pacing.Observe(Time.unscaledDeltaTime);
            if (Application.targetFrameRate != pacing.Target)
                Application.targetFrameRate = pacing.Target;
            View.camera.Rotate(controls.TakeLook());
            accumulator += dt;
            while (accumulator >= StepTime && ScreenPage == Page.Play)
            {
                accumulator -= StepTime;
                Advance(controls.Take(View.camera.Yaw, Player, State.players[1]));
            }
            if (ScreenPage != Page.Play)
                return;
            View.Show(State, from, accumulator / StepTime, dt);
            Vector3 Anchor(int slot) => Kit.BadgeAnchor(
                View.camera.Camera.WorldToViewportPoint(View.actors[slot].Position + Vector3.up * 1.56f));
            Hud.Refresh(State, Anchor(0), Anchor(1), Surface.Direction(View.camera.Yaw), dt);
        }

        void Advance(Intent intent)
        {
            for (int i = 0; i < from.Length; i++)
                from[i] = State.players[i].position;
            intents[0] = intent;
            var events = runner.Step(State, intents);
            for (int i = 0; i < events.Count; i++)
            {
                var e = events[i];
                var c = State.players[e.slot];
                sound.Sound(e, (e.at - Player.position).Length);
                View.effects.Burst(e);
                View.actors[e.slot].React(e.cue, c.gear);
                if (e.slot != 0)
                {
                    if (e.cue == Cue.Poof)
                        Hud.Notify(Hebrew.Reward(c.name));
                    continue;
                }
                switch (e.cue)
                {
                    case Cue.Hit:
                        Hud.Hurt();
                        break;
                    case Cue.Poof:
                        if (c.lives == 0)
                            Hud.Notify(Hebrew.End, Rules.Respawn / (float)Rules.Rate);
                        break;
                    case Cue.Magic:
                        Hud.Notify(Hebrew.TeleportReady, 3.5f);
                        break;
                    case Cue.Arrive:
                        View.camera.Reset(c);
                        Hud.Notify(Hebrew.Jumped);
                        break;
                    case Cue.Spawn:
                        View.camera.Reset(c);
                        break;
                    case Cue.Upgrade:
                        if (intent.buy != Item.Hammer)
                            Hud.Notify(Hebrew.Found);
                        break;
                    case Cue.Swap:
                        profile.Store(profile.Name, c.outfit, c.hasFox);
                        break;
                    case Cue.Purchase:
                        Hud.Notify(intent.buy == Item.Fox ? Hebrew.FoxSaved : Hebrew.Bought);
                        break;
                }
            }
            if (!firstShop && Player.coins >= Rules.HammerCost && !Player.hasHammer)
            {
                firstShop = true;
                Hud.Notify(Hebrew.ReadyToShop, 3);
            }
            if (Player.lives == 0 && Player.respawn == 0)
                Navigate(Page.End);
        }

        void OnApplicationFocus(bool hasFocus)
        {
            if (Dialogs == null || hasFocus)
                return;
            controls.Cancel();
            Hud.CancelTouches();
            if (ScreenPage == Page.Photo && !portrait.RequestingPermission)
                Navigate(Page.Home);
            else if (ScreenPage == Page.Play && !review)
                Navigate(Page.Pause);
        }

        void OnApplicationPause(bool paused)
        {
            if (!paused || Dialogs == null)
                return;
            if (ScreenPage == Page.Photo && !portrait.RequestingPermission)
                Navigate(Page.Home);
            else if (ScreenPage == Page.Play)
                Navigate(Page.Pause);
        }

        void OnDestroy()
        {
            sound?.Dispose();
            portrait?.Dispose();
            profile?.Dispose();
            Kit?.Dispose();
            View?.Dispose();
            if (chart)
                Destroy(chart);
        }
    }
}
