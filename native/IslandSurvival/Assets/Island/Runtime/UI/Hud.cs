using System;
using Island.Simulation;
using UnityEngine;
using UnityEngine.UIElements;
using PointerType = UnityEngine.UIElements.PointerType;
using static Island.Shared.Palette;
using static Island.UI.Kit;

namespace Island.UI
{
    public sealed partial class Hud
    {
        public readonly VisualElement root;
        public readonly IslandMap mini;
        readonly VisualElement pad, thumb, attack, jump, hitArea, status, shop, pause, gear, wardrobe, warp;
        readonly VisualElement toast, respawning, impact, help, behind;
        readonly Stamp bearing;
        readonly Kit kit;
        readonly Action releaseAttack, releaseJump;
        readonly Stamp fast;
        static readonly Color PadEdge = new Color(1, .99f, .90f, .73f);
        static readonly Color ThumbFill = new Color(1, .97f, .83f, .65f);
        bool sprinting;
        readonly Stamp[] lives = new Stamp[Rules.Lives];
        readonly Stamp gearIcon;
        readonly Label balance, toastText, counter, cooldown, helpText;
        readonly Badge player;
        readonly Badge[] rivals = new Badge[Rules.Rivals];
        readonly Vector2[] visibleTags = new Vector2[Rules.Slots];
        readonly VisualElement[] slots = new VisualElement[Weapons.Count];
        int lastInventory = -1;
        Gear lastGear;
        public Action<Gear> SelectWeapon;
        float width, height;
        int stickId = -1, panId = -1;
        int cachedCoins = -1, cachedLives = -1;
        float toastClock, impactClock;
        Vector2 panOrigin;
        public Func<int, Vector2?> TouchStart;
        public Action<Vector2> Move, Look;
        public Action<bool> Strike, Click, Sprint, Jump;
        public Action Pause, Shop, Map, Equip, Wear;

        public Hud(Kit kit, Texture2D chart)
        {
            this.kit = kit;
            root = Make(kit.safe, "Play");
            Fill(root);
            root.RegisterCallback<PointerDownEvent>(CheckFinger, TrickleDown.TrickleDown);
            impact = kit.Backdrop("Impact", new Color(1, .3f, .15f, .23f));
            hitArea = Make(root, "Orbit");
            Fill(hitArea);
            OrbitInput();

            for (int i = 0; i < rivals.Length; i++) rivals[i] = new Badge(kit, root, true, i);
            player = new Badge(kit, root, false);
            behind = Box(root, 0, 0, 57, 57, C(0x643987), 29, "Rival direction");
            Edge(behind, 3, Cream);
            IconAt(behind, Icon.Robot, 25, 25, 42, Cream);
            bearing = IconAt(root, Icon.Target, 0, 0, 30, Cream);

            mini = new IslandMap(root, chart, 182, false);
            kit.Tap(mini.root, () => Map?.Invoke());
            warp = Plate(mini.root, "Warp", 158, 157, 66, 66, Ocean, 33, 3);
            IconAt(warp, Icon.Diamond, 33, 33, 46);
            cooldown = kit.Text(warp, "", 33, 33, 50, 54, 32, Pearl, true, false);
            Outline(cooldown, 3, Deep);

            status = Make(root, "Status");
            for (int i = 0; i < Rules.Lives; i++)
                lives[i] = IconAt(status, Icon.Heart, 28 + 49 * i, 37, 53);
            var wallet = Box(status, 166, 10, 146, 54, new Color(.061f, .135f, .17f, .63f), 27);
            IconAt(wallet, Icon.Coin, 20, 25, 66);
            balance = kit.Text(wallet, "0", 93, 27, 99, 55, 40, Pearl, true, false);
            Outline(balance, 1.5f, C(0x60341e));
            pause = kit.Round(root, "Pause", 0, 0, 66, Icon.Pause, Teal, () => Pause?.Invoke(), .49f);
            shop = kit.Round(root, "Shop", 0, 0, 82, Icon.Shop, Teal, () => Shop?.Invoke(), .75f);
            pad = Box(root, 0, 0, 208, 208, new Color(.08f, .17f, .21f, .265f), 104, "Move");
            Edge(pad, 5, PadEdge);
            for (int i = 0; i < 4; i++)
            {
                float a = i * Mathf.PI * .5f;
                var marker = IconAt(pad, Icon.Right, 99 + 77 * Mathf.Cos(a), 99 + 77 * Mathf.Sin(a), 19, new Color(1, 1, 1, .59f));
                Tilt(marker, 90 * i);
            }
            thumb = Box(pad, 53, 53, 92, 92, ThumbFill, 46, "Thumb");
            Edge(thumb, 4, new Color(1, 1, .91f, .87f));
            fast = IconAt(thumb, Icon.Sprint, 42, 42, 51, Pearl);
            Show(fast, false);
            PadInput();

            attack = Plate(root, "Attack", 0, 0, 150, 150, Sun, 75, 6);
            var rim = Box(attack, 12, 12, 126, 126, Color.clear, 63);
            Edge(rim, 3, C(0xffc853));
            IconAt(attack, Icon.Star, 75, 74, 105, Pearl);
            releaseAttack = Hit(attack, null, () => Strike?.Invoke(true), () => Strike?.Invoke(false));
            jump = Plate(root, "Jump", 0, 0, 112, 112, Ocean, 56, 5);
            IconAt(jump, Icon.Jump, 56, 56, 74, Pearl);
            releaseJump = Hit(jump, null, () => Jump?.Invoke(true), () => Jump?.Invoke(false));
            gear = kit.Round(root, "Gear", 0, 0, 75, Icon.Sword, Teal, () => Equip?.Invoke(), .72f);
            gearIcon = gear.Q<Stamp>();
            for (int i = 0; i < slots.Length; i++)
            {
                var arm = (Gear)i;
                var tile = Box(root, 0, 0, 69, 69, Deep, 22, "Choose " + arm);
                IconAt(tile, Stamp.WeaponIcon(arm), 31, 31, 53);
                kit.Tap(tile, () => SelectWeapon?.Invoke(arm));
                Show(tile, false);
                slots[i] = tile;
            }
            wardrobe = kit.Round(root, "Wardrobe", 0, 0, 72, Icon.Shirt, Teal, () => Wear?.Invoke(), .68f);

            toast = Box(root, 0, 0, 500, 62, new Color(.035f, .2f, .275f, .91f), 33, "Toast");
            toastText = kit.Text(toast, "", 250, 30, 489, 60, 29, Pearl);
            Show(toast, false);
            help = Box(root, 0, 0, 490, 52, new Color(.024f, .136f, .165f, .68f), 26, "Help");
            helpText = kit.Text(help, "", 245, 26, 474, 50, 24, Pearl, false);
            respawning = Plate(root, "Respawn", 0, 0, 428, 146, Teal, 39);
            kit.Text(respawning, Hebrew.LifeLost, 214, 45, 417, 68, 32, Pearl);
            counter = kit.Text(respawning, "", 214, 102, 415, 68, 48, C(0xffdc69));
            MazeParts();
            Show(root, false);
        }

        public void Layout(float w, float h)
        {
            lastInventory = -1;
            width = w;
            height = h;
            Pos(mini.root, 26, 23, 182, 182);
            Center(pad, 147, h - 145, 208, 208);
            Center(attack, w - 122, h - 126, 150, 150);
            Center(jump, w - 122, h - 278, 112, 112);
            Center(gear, w - 256, h - 90, 75, 75);
            Center(wardrobe, w - 348, h - 90, 72, 72);
            Pos(status, w - 425, 20, 317, 74);
            Center(pause, w - 58, 55, 66, 66);
            Center(shop, w - 68, 158, 82, 82);
            Center(toast, Mathf.Min(w * .5f, w - 697), 69, 500, 62);
            Center(respawning, w * .5f, h * .44f, 428, 146);
            Center(help, w * .5f, h - 52, 490, 52);
            MazeLayout(w, h);
        }

        public void Notify(string text, float duration = 2.25f)
        {
            toastClock = duration;
            Set(toastText, text);
            Show(toast, true);
        }
        public void Hurt() => impactClock = .19f;

        public void Reset()
        {
            toastClock = impactClock = 0;
            cachedCoins = cachedLives = -1;
            Show(toast, false);
            CancelTouches();
        }

        public void Photo(Texture2D texture)
        {
            player.SetPhoto(texture);
            selfie = texture;
            // The photo belongs to this device's hunter and to nobody else's tag.
            for (int i = 0; i < tags.Length; i++)
                tags[i].SetPhoto(i == seat ? texture : null);
        }

        public void Refresh(GameState state, Vector3[] anchors, Point forward, float dt)
        {
            var me = state.players[0];

            mini.Refresh(state);
            if (me.lives != cachedLives)
            {
                for (int i = 0; i < Rules.Lives; i++)
                    lives[i].Change(i < me.lives ? Icon.Heart : Icon.EmptyHeart);
                cachedLives = me.lives;
            }
            if (me.coins != cachedCoins)
            { Set(balance, me.coins.ToString()); cachedCoins = me.coins; }
            Show(warp, me.hasTeleport);
            if (me.hasTeleport)
                Set(cooldown, me.teleportCooldown > 0 ? Mathf.CeilToInt(me.teleportCooldown / (float)Rules.Rate).ToString() : "");
            if (lastInventory != me.weapons || lastGear != me.gear)
            {
                lastInventory = me.weapons;
                lastGear = me.gear;
                Show(gear, me.weapons != 0);
                gearIcon.Change(Stamp.WeaponIcon(me.gear));
                int n = 0;
                for (int i = 0; i < slots.Length; i++) if (Weapons.Owns(me, (Gear)i)) n++;
                // The round switch is enough for a pair. More choices get direct touch buttons.
                float space = Mathf.Clamp((width - 666) / n, 60, 80);
                int tile = 0;
                for (int i = 0; i < slots.Length; i++)
                {
                    bool show = n >= 3 && Weapons.Owns(me, (Gear)i);
                    Show(slots[i], show);
                    if (!show) continue;
                    bool selected = i == (int)me.gear;
                    float x = (width - 124) * .5f + (tile++ - (n - 1) * .5f) * space;
                    Center(slots[i], x, height - (width < 1030 ? 155 : 71), 69, 69);
                    Scale(slots[i], Mathf.Min(1, space / 76));
                    Edge(slots[i], 3, selected ? Cream : C(0x8cbbb7));
                    slots[i].style.backgroundColor = selected ? Teal : new Color(.043f, .134f, .197f, .85f);
                }
            }
            Show(respawning, !me.Alive && me.lives > 0);
            if (!me.Alive)
                Set(counter, Mathf.CeilToInt(me.respawn / (float)Rules.Rate).ToString());
            Vector3 human = anchors[0];
            player.Move(me, human, width, height, 1);
            int shown = 0;
            if (me.Alive) visibleTags[shown++] = new Vector2(human.x * width, human.y * height + 17);
            bool near = false, warn = false;
            Point delta = default;
            float closest = 9;
            for (int i = 0; i < rivals.Length; i++)
            {
                var other = state.players[i + 1];
                var d = other.position - me.position;
                float distance = d.Length;
                var screen = anchors[i + 1];
                bool outside = screen.z <= 0 || screen.y < .04f || screen.y > 1 || screen.x < .04f || screen.x > .96f;
                if (other.Alive && me.Alive)
                {
                    if (distance < 6.3f) near = true;
                    if (outside && distance < closest)
                    {
                        closest = distance;
                        delta = d;
                        warn = true;
                    }
                }
                bool visible = other.Alive && distance <= 25 && !outside && width > 0 && height > 0;
                if (visible)
                {
                    var tag = new Vector2(Mathf.Clamp(screen.x * width, 86, width - 86), screen.y * height);
                    // In a crowd, put the next badge above its neighbour. Hide
                    // labels that would otherwise cover health or map controls.
                    // Each pass clears at least one lower row. Leave a
                    // small margin for rounding at fractional UI scales.
                    for (int row = 0; row < shown; row++)
                    {
                        float next = tag.y;
                        for (int j = 0; j < shown; j++)
                            if (Mathf.Abs(visibleTags[j].x - tag.x) < 170 && Mathf.Abs(visibleTags[j].y - tag.y) < 55)
                                next = Mathf.Max(next, visibleTags[j].y + 58);
                        if (next <= tag.y) break;
                        tag.y = next;
                    }
                    visible = tag.y < height - 49 && (tag.x > 286 || tag.y < height - 190) &&
                        (tag.x < width - 465 || tag.y < height - 88);
                    if (visible)
                    {
                        visibleTags[shown++] = tag;
                        screen.x = tag.x / width;
                        screen.y = tag.y / height;
                    }
                }
                rivals[i].Move(other, screen, width, height,
                    visible ? Mathf.Lerp(.98f, .75f, Mathf.InverseLerp(5, 19, distance)) : 0);
            }
            Show(behind, warn);
            Show(bearing, warn);
            if (warn)
            {
                Vector2 toward = new Vector2(forward.Right.Dot(delta), -forward.Dot(delta)).normalized;
                Vector2 place = new Vector2(width * .53f, height * .52f) + Vector2.Scale(toward, new Vector2(width * .27f, height * .29f));
                Center(behind, place.x, place.y, 57, 57);
                Center(bearing, place.x + toward.x * 39, place.y + toward.y * 39, 30, 30);
                Tilt(bearing, Mathf.Atan2(toward.x, -toward.y) * Mathf.Rad2Deg);
            }

            Show(toast, toastClock > 0);
            if (toastClock > 0)
            {
                toastClock -= dt;
                toast.style.opacity = Mathf.Clamp01(toastClock * 5);
            }
            Show(impact, impactClock > 0);
            if (impactClock > 0)
            {
                impact.style.opacity = impactClock / .19f;
                impactClock -= dt;
            }
            // Players returning with the fox unlocked still need to see the new controls.
            Show(help, me.Alive && me.knockouts == 0 && me.weapons == 0 && (near || state.tick < Rules.Rate * 5));
            Set(helpText, kit.TouchUsed ? near ? Hebrew.Hold : Hebrew.TouchRun : near ? Hebrew.Fight : Hebrew.Keys);
        }

        // The input provider caches a position per touchscreen. When a tap
        // repeats in a stationary slot, its press may arrive at the moving
        // thumb instead. Route that press to its own start coordinate once.
        void CheckFinger(PointerDownEvent e)
        {
            if (e.pointerType != PointerType.touch) return;
            int slot = e.pointerId - PointerId.touchPointerIdBase;
            var start = TouchStart?.Invoke(slot);
            if (!start.HasValue) return;
            var point = start.Value;
            point.y = Screen.height - point.y;
            point = RuntimePanelUtils.ScreenToPanel(root.panel, point);
            if ((point - (Vector2)e.position).sqrMagnitude < 4) return;
            var target = root.panel.Pick(point);
            if (target == null || target == e.target || !root.Contains(target)) return;
            e.StopImmediatePropagation();
            var touch = new Touch { fingerId = slot, position = point, phase = TouchPhase.Began, pressure = 1, maximumPossiblePressure = 1 };
            using var down = PointerDownEvent.GetPooled(touch, e.modifiers);
            target.SendEvent(down);
        }

        void PadInput()
        {
            pad.pickingMode = PickingMode.Position;
            pad.RegisterCallback<PointerDownEvent>(e =>
            {
                if (stickId != -1 || e.button != 0)
                    return;
                stickId = e.pointerId;
                pad.CapturePointer(stickId);
                UpdatePad(e.localPosition);
                e.StopPropagation();
            });
            pad.RegisterCallback<PointerMoveEvent>(e => { if (e.pointerId == stickId) UpdatePad(e.localPosition); });
            pad.RegisterCallback<PointerUpEvent>(e => ReleaseStick(e.pointerId));
            pad.RegisterCallback<PointerCancelEvent>(e => ReleaseStick(e.pointerId));
            pad.RegisterCallback<PointerCaptureOutEvent>(e => ReleaseStick(e.pointerId));
        }
        void UpdatePad(Vector2 local)
        {
            var delta = local - new Vector2(104, 104);
            // Leave a gap between entering and leaving the sprint zone so a
            // thumb near the edge doesn't alternate speeds while steering.
            float threshold = sprinting ? 68 : 82;
            bool run = delta.sqrMagnitude >= threshold * threshold;
            if (run != sprinting)
            {
                sprinting = run;
                Edge(pad, 5, run ? C(0xffcf50) : PadEdge);
                thumb.style.backgroundColor = run ? Sun : ThumbFill;
                Show(fast, run);
                Sprint?.Invoke(run);
            }
            // A thumb resting a few points off-centre should still follow a straight trail.
            // Otherwise the camera follows the tiny angle again on every frame.
            if (Mathf.Abs(delta.x) < .14f * Mathf.Abs(delta.y))
                delta.x = 0;
            if (Mathf.Abs(delta.y) < .14f * Mathf.Abs(delta.x))
                delta.y = 0;
            var offset = Vector2.ClampMagnitude(delta, run ? 77 : 61);
            thumb.style.translate = new Translate(offset.x, offset.y, 0);
            Move?.Invoke(delta.sqrMagnitude < 30 ? default : Vector2.ClampMagnitude(new Vector2(delta.x, -delta.y) / 61, 1));
        }
        void ReleaseStick(int id)
        {
            if (id == -1 || id != stickId)
                return;
            stickId = -1;
            if (pad.HasPointerCapture(id))
                pad.ReleasePointer(id);
            UpdatePad(new Vector2(104, 104));
        }

        void OrbitInput()
        {
            hitArea.pickingMode = PickingMode.Position;
            hitArea.RegisterCallback<PointerDownEvent>(e =>
            {
                if (panId != -1)
                    return;
                panId = e.pointerId;
                panOrigin = e.position;
                hitArea.CapturePointer(panId);
                if (e.pointerType == PointerType.mouse && e.button == 0)
                    Click?.Invoke(true);
            });
            hitArea.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (e.pointerId != panId)
                    return;
                Vector2 delta = (Vector2)e.position - panOrigin;
                panOrigin = e.position;
                Look?.Invoke(new Vector2(delta.x * .225f, delta.y * .148f));
            });
            hitArea.RegisterCallback<PointerUpEvent>(e => ReleasePan(e.pointerId));
            hitArea.RegisterCallback<PointerCancelEvent>(e => ReleasePan(e.pointerId));
            hitArea.RegisterCallback<PointerCaptureOutEvent>(e => ReleasePan(e.pointerId));
        }
        void ReleasePan(int id)
        {
            if (id == -1 || panId != id)
                return;
            panId = -1;
            if (hitArea.HasPointerCapture(id))
                hitArea.ReleasePointer(id);
            Click?.Invoke(false);
        }
        public void CancelTouches()
        {
            Show(impact, false);
            ReleaseStick(stickId);
            ReleasePan(panId);
            releaseAttack();
            releaseJump();
            releasePush();
            Strike?.Invoke(false);
        }

        sealed class Badge
        {
            readonly VisualElement badge, bar, portrait;
            readonly Label name;
            readonly bool computer;
            int health = -1;
            public Badge(Kit kit, VisualElement parent, bool npc, int index = 0)
            {
                computer = npc;
                badge = Box(parent, 0, 0, 164, 47, new Color(.043f, .139f, .193f, .88f), 24, npc ? "Rival badge" : "Player badge");
                var ring = Box(badge, 118, -3, 53, 53, npc ? IslandMap.RivalColor(index) : Teal, 27);
                Edge(ring, 3, Cream);
                IconAt(badge, npc ? Icon.Robot : Icon.Person, 144.5f, 23, 39, Cream);
                portrait = Box(badge, 121, 0, 47, 47, Color.clear, 24);
                name = kit.Text(badge, "", 63, 16, 110, 32, 21, Pearl);
                name.style.overflow = Overflow.Hidden;
                name.style.textOverflow = TextOverflow.Ellipsis;
                Box(badge, 18, 32, 90, 8, C(0x21303a), 4);
                bar = Box(badge, 18, 32, 90, 8, npc ? C(0xff6559) : C(0x65ea83), 4);
            }
            public void SetPhoto(Texture2D photo)
            {
                if (photo)
                    portrait.style.backgroundImage = photo;
                Show(portrait, photo != null);
            }
            public void Hide() => Show(badge, false);
            public void Move(Character c, Vector3 screen, float w, float h, float size)
            {
                bool visible = c.Alive && screen.z > 0 && screen.x > 0 && screen.x < 1 && screen.y > 0 && screen.y < 1 && size > 0;
                Show(badge, visible);
                if (!visible)
                    return;
                if (name.text != c.name)
                {
                    Set(name, c.name);
                    name.style.fontSize = c.name.Length > 10 ? 15 : c.name.Length > 7 ? 17 : 21;
                }
                if (health != c.hp)
                {
                    health = c.hp;
                    bar.style.width = 90 * c.hp / (float)Rules.FullHp;
                }
                Scale(badge, size);
                float x = Mathf.Clamp(screen.x * w, 88, w - 88);
                float y = Mathf.Max(30, (1 - screen.y) * h - (computer ? 35 : 52));
                badge.style.translate = new Translate(x - 82, y - 23.5f, 0);
            }
        }
    }
}
