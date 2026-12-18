using System.Collections;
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
        readonly Intent?[] intents = new Intent?[Rules.Slots];
        readonly Point[] from = new Point[Rules.Slots];
        readonly Vector3[] anchors = new Vector3[Rules.Slots];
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
        Page albumOrigin;
        // The maze: what the person asked for since the last tick, and the pause
        // between the last treasure and the scores.
        Plan plan;
        Push? shove;
        float finale;
        // The slot this device plays in a maze. One person plays today and Maze.Start seats
        // them first. A shared game gives each device its own.
        int seat;
        bool travelling;
        bool Hunting => State.mode == Mode.Maze;

        public IslandView View { get; private set; }
        public GameState State { get; private set; }
        public Kit Kit { get; private set; }
        public Welcome Home { get; private set; }
        public Studio Studio { get; private set; }
        public Hud Hud { get; private set; }
        public Dialogs Dialogs { get; private set; }
        public Page ScreenPage { get; private set; }
        public Character Player => State.players[Hunting ? seat : 0];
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
            State = Rules.Start(Hebrew.DefaultName, 72, profile.Fox, profile.Look, design: profile.Latest);
            View = new IslandView(transform, GetComponentInChildren<Camera>(), State);
            chart = IslandMap.Chart(State);
            Kit = new Kit(gameObject);
            Home = new Welcome(Kit);
            Studio = new Studio(Kit, DesignPrompt.MaxLength);
            Hud = new Hud(Kit, chart);
            Dialogs = new Dialogs(Kit, chart);
            Kit.Layout = (w, h) => { Home.Layout(w, h); Studio.Layout(w, h); Hud.Layout(w, h); Dialogs.Layout(w, h); };
            sound = new Soundscape(gameObject, review);
            sound.Enabled(profile.Sound);
            Kit.Feedback = sound.Tap;
            Wire();
            Home.Profile(profile.Name, profile.Look, profile.Fox, profile.Latest.Valid);
            Home.SetSound(profile.Sound);
            ApplyPhoto();
            Navigate(Page.Home);
            View.Welcome(State, Home.Selected, 0, 0, profile.Latest);
#if ISLAND_REVIEW
            if (System.Array.IndexOf(System.Environment.GetCommandLineArgs(), "-islandFree") < 0 &&
                !IslandPhotography.TryStart(this))
                StartCoroutine(new ReviewRoute(this).Run());
#endif
        }

        void Wire()
        {
            Home.Begin = () => Navigate(Page.Worlds);
            Home.Browse = () => Navigate(Page.Cast);
            Home.Create = () => Navigate(Page.Studio);
            Studio.Back = Back;
            Studio.ManageAlbum = () => Navigate(Page.Album);
            Dialogs.DeleteDesign = DeleteDesign;
            Studio.Keyboard = () => Navigate(Page.PromptKeys);
            Studio.Describe = (line, variant) =>
            {
                Outfit body = Home.Selected == Outfit.Custom ? profile.Latest.body : Home.Wearable;
                DesignPrompt.TryCreate(line, body, variant, out var draft, out bool named, Studio.Original);
                if (draft.Valid && !Studio.Preview.Equals(draft))
                    View.actors[0].React(Cue.Swap, Gear.Sword);
                Studio.Present(draft, named);
            };
            Studio.Keep = d =>
            {
                profile.Keep(d);
                profile.Store(Home.field.value, Outfit.Custom, profile.Fox);
                Home.Profile(profile.Name, profile.Look, profile.Fox, true);
                State = Rules.Start(Home.PlayerName, 72, profile.Fox, profile.Look, State.realm, profile.Latest);
                Navigate(Page.Home);
            };
            Dialogs.SetPrompt = line =>
            {
                Navigate(Page.Studio);
                Studio.Propose(line, fromKeyboard: true);
            };
            Dialogs.Dress = outfit =>
            {
                Home.Select(outfit);
                Navigate(Page.Home);
            };
            Dialogs.Travel = Travel;
            Dialogs.Hunt = Hunt;
            Dialogs.Shove = push => shove = push;
            Hud.Push = () => plan = Plan.Open;
            Home.Camera = () => Navigate(Page.Photo);
            Home.Keyboard = () => Navigate(Page.Keyboard);
            Home.ToggleSound = Toggle;
            Home.Preview = () => View.actors[0].React(Cue.Swap, Gear.Sword);
            Hud.TouchStart = Controls.TouchStart;
            Hud.Move = v => controls.stick = v;
            Hud.Sprint = held => controls.stickRun = held;
            Hud.Jump = controls.Jump;
            Hud.Look = d => controls.look += d;
            Hud.Strike = controls.Attack;
            Hud.Click = controls.Mouse;
            Hud.Shop = () => Navigate(Page.Shop);
            Hud.Pause = () => Navigate(Page.Pause);
            Hud.Map = () => Navigate(Page.Map);
            Hud.Equip = () => controls.Equip(Weapons.Cycle(Player, 1));
            Hud.SelectWeapon = controls.Equip;
            Hud.Wear = () => controls.Wear(Outfits.Next(Player.outfit, Player.hasFox, Player.design.Valid));
            Dialogs.Navigate = Navigate;
            Dialogs.Back = Back;
            Dialogs.Again = () =>
            {
                // Every maze round has a new board, so its landscape is built again.
                if (Hunting) StartCoroutine(ChangeWorld(State.realm, Mode.Maze));
                else Play(State.realm);
            };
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

        Design StudioBasis => Home.Wearable == Outfit.Custom ? profile.Latest :
            new Design { version = 1, body = Home.Wearable };

        void DeleteDesign(Design design)
        {
            if (ScreenPage != Page.Album || !profile.RemoveDesign(design)) return;
            var selected = Home.Selected == Outfit.Custom && !profile.Latest.Valid ? Outfit.Dragon : Home.Selected;
            Home.Profile(Home.field.value, selected, profile.Fox, profile.Latest.Valid);
            State = Rules.Start(Home.PlayerName, 72, profile.Fox, profile.Look, State.realm, profile.Latest);
            // Discard an unchanged preview of the deleted character. Keep unsaved edits.
            if (Studio.Preview.Equals(design)) Studio.Clear();
            Studio.RefreshAlbum(profile.Designs, View.portraits.Album(profile.Designs), StudioBasis);
            Navigate(albumOrigin);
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

        void Travel(Realm realm)
        {
            if (ScreenPage != Page.Worlds) return;
            profile.Store(Home.field.value, Home.Wearable, profile.Fox);
            if (realm == State.realm && !View.Maze)
                Play(realm);
            else
                StartCoroutine(ChangeWorld(realm));
        }

        void Hunt(Realm realm)
        {
            if (ScreenPage != Page.Worlds) return;
            profile.Store(Home.field.value, Home.Wearable, profile.Fox);
            StartCoroutine(ChangeWorld(realm, Mode.Maze));
        }

        IEnumerator ChangeWorld(Realm realm, Mode mode = Mode.Survival)
        {
            // Two fingers on two buttons ask for two worlds. The first one wins.
            if (travelling) yield break;
            travelling = true;
            try
            {
                // Show the destination change before generating the new terrain.
                // At most one set of landscape meshes is retained between visits.
                Navigate(Page.Loading);
                yield return null;
                yield return null;
                Play(realm, mode);
            }
            finally
            {
                travelling = false;
            }
        }

        void Play(Realm realm, Mode mode = Mode.Survival)
        {
            pacing.Reset();
            Application.targetFrameRate = pacing.Target;
            uint seed = (uint)(72 + number++);
            State = mode == Mode.Maze
                ? Maze.Start(Home.PlayerName, seed, realm, profile.Fox, profile.Look, profile.Latest)
                : Rules.Start(Home.PlayerName, seed, profile.Fox, profile.Look, realm, profile.Latest);
            for (int i = 0; i < State.players.Length; i++)
                from[i] = State.players[i].position;
            if (!Hunting && !View.Maze && View.Realm == realm)
                View.Reset(State);
            else
                Rebuild();
            seat = 0;
            View.Seat = Hud.Seat = Dialogs.Seat = Hunting ? seat : 0;
            sound.In(realm);
            View.Show(State, from, 1, 0);
            firstShop = false;
            plan = Plan.None;
            shove = null;
            finale = 0;
            Hud.Maze(Hunting);
            Hud.Reset();
            Navigate(Page.Play);
        }

        void Rebuild()
        {
            var lens = View.camera.Camera;
            View.Dispose();
            View = new IslandView(transform, lens, State);
            // The island map is drawn from an island. A maze draws its own board.
            if (Hunting) return;
            Destroy(chart);
            chart = IslandMap.Chart(State);
            Hud.mini.SetChart(chart);
            Dialogs.Map.SetChart(chart);
        }

        IEnumerator LeaveMaze()
        {
            if (travelling) yield break;
            travelling = true;
            try
            {
                // The home screen stands on an island, so the island comes back first.
                Navigate(Page.Loading);
                yield return null;
                yield return null;
                Home.Profile(profile.Name, profile.Look, profile.Fox, profile.Latest.Valid);
                State = Rules.Start(Home.PlayerName, 72, profile.Fox, profile.Look, State.realm, profile.Latest);
                Hud.Maze(false);
                Rebuild();
                View.actors[0].ResetPose(Forest.Start, 153 + Home.Spin, Home.Selected, profile.Latest);
                Navigate(Page.Home);
            }
            finally
            {
                travelling = false;
            }
        }

        void Navigate(Page page)
        {
            if (!Player.Alive && (page == Page.Shop || page == Page.Map))
                return;
            if (Hunting && (page == Page.Shop || page == Page.Map))
                return;
            if (page == Page.Home && View.Maze)
            {
                StartCoroutine(LeaveMaze());
                return;
            }
            if (ScreenPage == Page.Photo)
                portrait.Close();
            if (page == Page.Home && (ScreenPage == Page.Confirm || ScreenPage == Page.End))
            {
                Home.Profile(profile.Name, profile.Look, profile.Fox, profile.Latest.Valid);
                State = Rules.Start(Home.PlayerName, 72, profile.Fox, profile.Look, State.realm, profile.Latest);
                View.Reset(State);
                View.actors[0].ResetPose(Forest.Start, 153 + Home.Spin, Home.Selected, profile.Latest);
            }
            if (page == Page.Album)
            {
                if ((ScreenPage != Page.Cast && ScreenPage != Page.Studio) || !profile.Latest.Valid) return;
                albumOrigin = ScreenPage;
            }
            if (page == Page.Worlds || page == Page.Cast || page == Page.Album)
                foreach (var actor in View.actors)
                    actor.root.gameObject.SetActive(false);
            if (page == Page.Studio && ScreenPage != Page.PromptKeys && ScreenPage != Page.Album)
                Studio.Open(profile.Designs, View.portraits.Album(profile.Designs), StudioBasis);
            if (page == Page.Home && ScreenPage == Page.Studio)
                Studio.Clear();
            // A tap on the push button that no step has taken yet does not wait out a pause.
            if (page != Page.Play && page != Page.Plan)
                plan = Plan.None;
            ScreenPage = page;
            Hud.CancelTouches();
            controls.Cancel();
            accumulator = 0;
            Kit.Show(Home.root, page == Page.Home);
            Kit.Show(Studio.root, page == Page.Studio);
            Kit.Show(Hud.root, page == Page.Play);
            Dialogs.Display(page, State, page == Page.PromptKeys ? Studio.field.value : Home.field.value,
                profile.Sound, profile.Photo != null, profile.Designs,
                page == Page.Album ? View.portraits.Album(profile.Designs) : null);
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
            if (ScreenPage == Page.Studio && Studio.Drawing)
            {
                Studio.CancelSketch();
                return;
            }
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
                case Page.Plan:
                    // Backing out keeps the push. The maze decides when the view closes.
                    if (State.maze.phase == Phase.Planning) plan = Plan.Close;
                    break;
                case Page.Finish:
                    Navigate(Page.Home);
                    break;
                case Page.Play:
                    Navigate(Page.Pause);
                    break;
                case Page.PromptKeys:
                    Navigate(Page.Studio);
                    break;
                case Page.Album:
                    Navigate(albumOrigin);
                    break;
                case Page.Cast:
                case Page.Studio:
                case Page.Worlds:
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

        void LateUpdate() => View?.water?.Frame();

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
            controls.Read(ScreenPage == Page.Play, Player);
            if (controls.keyboardUsed)
                Kit.UseKeyboard();
            if (controls.escape)
                Back();
            else if (controls.map && (ScreenPage == Page.Play || ScreenPage == Page.Map))
                Navigate(ScreenPage == Page.Play ? Page.Map : Page.Play);
            else if (controls.shop && (ScreenPage == Page.Play || ScreenPage == Page.Shop))
                Navigate(ScreenPage == Page.Play ? Page.Shop : Page.Play);
            else if (controls.accept && ScreenPage == Page.Home && !Home.Editing)
                Home.Begin();
            else if (ScreenPage == Page.Worlds && controls.hunt.HasValue)
                Hunt(controls.hunt.Value);
            else if (ScreenPage == Page.Worlds && (controls.accept || controls.world.HasValue))
                Travel(controls.world ?? Realm.Forest);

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
                View.Welcome(State, Home.Selected, Home.Spin, dt, profile.Latest);
            else if (ScreenPage == Page.Studio || ScreenPage == Page.PromptKeys)
            {
                if (controls.previewJump && ScreenPage == Page.Studio && !Studio.Editing) Studio.Jump();
                if (Studio.Advance(dt)) View.actors[0].React(Cue.Land, Gear.Sword);
                var d = Studio.Preview;
                View.Welcome(State, d.Valid ? Outfit.Custom : Home.Wearable,
                    Studio.Spin, dt, d.Valid ? d : profile.Latest, true, Studio.JumpTick);
            }
            if (Hunting)
            {
                if (ScreenPage == Page.Play || ScreenPage == Page.Plan) Seek(dt);
                return;
            }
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
                Advance(controls.Take(View.camera.Yaw, State));
            }
            if (ScreenPage != Page.Play)
                return;
            View.Show(State, from, accumulator / StepTime, dt);
            for (int i = 0; i < anchors.Length; i++)
            {
                var actor = View.actors[i];
                anchors[i] = Kit.BadgeAnchor(View.camera.Camera.WorldToViewportPoint(actor.Position + Vector3.up * actor.Height));
            }
            Hud.Refresh(State, anchors, Surface.Direction(View.camera.Yaw), dt);
        }

        // One frame of a maze round. The maze keeps its clock while the push view is open:
        // that is where the countdown of a shared game and the slide of the tiles run.
        void Seek(float dt)
        {
            pacing.Observe(Time.unscaledDeltaTime);
            if (Application.targetFrameRate != pacing.Target)
                Application.targetFrameRate = pacing.Target;
            if (ScreenPage == Page.Play)
            {
                View.camera.Rotate(controls.TakeLook());
                if (controls.push) plan = Plan.Open;
            }
            accumulator += dt;
            while (accumulator >= StepTime && (ScreenPage == Page.Play || ScreenPage == Page.Plan))
            {
                accumulator -= StepTime;
                Step();
            }
            if (ScreenPage != Page.Play && ScreenPage != Page.Plan)
                return;
            View.Show(State, from, accumulator / StepTime, dt);
            if (ScreenPage == Page.Plan)
            {
                Dialogs.Planning(State, dt);
                return;
            }
            for (int i = 0; i < View.actors.Length; i++)
            {
                var actor = View.actors[i];
                anchors[i] = Kit.BadgeAnchor(View.camera.Camera.WorldToViewportPoint(actor.Position + Vector3.up * actor.Height));
            }
            Hud.Hunt(State, anchors, dt);
            if (State.maze.phase != Phase.Over) return;
            // Let the last treasure sparkle before the scores cover it.
            finale += dt;
            if (finale > 1.5f) Navigate(Page.Finish);
        }

        void Step()
        {
            var board = State.maze;
            for (int i = 0; i < State.players.Length; i++)
                from[i] = State.players[i].position;
            Intent intent = default;
            if (ScreenPage == Page.Play)
            {
                intent = controls.Take(View.camera.Yaw, Player, Player);
                intent.attack = false;
            }
            intent.plan = plan;
            intent.push = shove;
            plan = Plan.None;
            shove = null;
            intents[seat] = intent;
            var events = runner.Step(State, intents);
            for (int i = 0; i < events.Count; i++)
            {
                var e = events[i];
                sound.Sound(e, (e.at - Player.position).Length);
                if (e.cue == Cue.Slide || e.cue == Cue.Finish) continue;
                if ((e.at - Player.position).LengthSquared < 34 * 34) View.effects.Burst(e);
                View.actors[e.slot].React(e.cue, e.gear);
                if (e.cue == Cue.Treasure)
                    Hud.Notify(e.slot == seat ? Hebrew.Found(e.loot) : Hebrew.FoundBy(State.players[e.slot].name, e.loot), 1.6f);
            }
            // The screen follows the maze: frozen for a push, back when the tiles settle.
            if (board.phase == Phase.Planning && board.planner == seat && ScreenPage == Page.Play)
                Navigate(Page.Plan);
            else if (board.phase != Phase.Planning && board.phase != Phase.Sliding && ScreenPage == Page.Plan)
                Navigate(Page.Play);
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
                if ((e.at - Player.position).LengthSquared < 34 * 34) View.effects.Burst(e);
                View.actors[e.slot].React(e.cue, e.gear);
                if (e.slot != 0)
                {
                    if (e.cue == Cue.Poof && e.winner == 0)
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
                        if (Weapons.For(intent.buy) != e.gear)
                            Hud.Notify(Hebrew.FoundWeapon(e.gear));
                        break;
                    case Cue.Swap:
                        if (intent.equip.HasValue) Hud.Notify(Hebrew.WeaponName(c.gear), 1);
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
