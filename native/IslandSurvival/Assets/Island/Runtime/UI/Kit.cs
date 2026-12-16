using System;
using UnityEngine;
using UnityEngine.TextCore.LowLevel;
using UnityEngine.TextCore.Text;
using UnityEngine.UIElements;
using static Island.Shared.Palette;
using Object = UnityEngine.Object;

namespace Island.UI
{
    // Elements are positioned in a safe, landscape canvas. Layout directions are explicit
    // because the map is geographic while all writing uses Hebrew bidi shaping.
    public sealed class Kit : IDisposable
    {
        public static readonly Color Ink = C(0x143c4d), Deep = C(0x10374e), Cream = C(0xfff6d9),
            Teal = C(0x008a91), Sun = C(0xff921c), Red = C(0xea5445), Pearl = C(0xfffdf2),
            Shade = new Color(.05f, .1f, .14f, .26f), Ocean = C(0x118ab3);

        readonly FontAsset bold, regular;
        readonly PanelSettings panel;
        readonly UIDocument doc;
        readonly VisualElement root;
        Rect lastArea;
        Rect viewport = new Rect(0, 0, 1, 1);
        public readonly VisualElement safe;
        public bool TouchUsed { get; private set; } = Application.isMobilePlatform;
        public Action<float, float> Layout;
        public Action Feedback;

        public void UseKeyboard() => TouchUsed = false;

        public Kit(GameObject host)
        {
            // Serialized panel settings carry Unity's ICU data into the standalone player.
            panel = Object.Instantiate(Resources.Load<PanelSettings>("UI/Landscape"));
            bold = LoadFont("Bold");
            regular = LoadFont("Medium");
            var owner = Group(host.transform, "Hebrew").gameObject;
            owner.SetActive(false);
            doc = owner.AddComponent<UIDocument>();
            doc.panelSettings = panel;
            owner.SetActive(true);
            root = doc.rootVisualElement;
            root.pickingMode = PickingMode.Ignore;
            safe = Make(root, "Safe area");
            safe.RegisterCallback<PointerDownEvent>(e => TouchUsed = e.pointerType == UnityEngine.UIElements.PointerType.touch,
                TrickleDown.TrickleDown);
            root.RegisterCallback<GeometryChangedEvent>(_ => Resize(Screen.safeArea));
            safe.RegisterCallback<GeometryChangedEvent>(e =>
            {
                if (e.newRect.width > 0)
                    Layout?.Invoke(e.newRect.width, e.newRect.height);
            });
            Resize(Screen.safeArea);
        }

        static FontAsset LoadFont(string weight)
        {
            var source = Resources.Load<Font>("Fonts/Fredoka-" + weight);
            var asset = FontAsset.CreateFontAsset(source, 90, 12, GlyphRenderMode.SDFAA, 2048, 2048,
                AtlasPopulationMode.Dynamic, true);
            asset.name = "Fredoka " + weight;
            return asset;
        }

        // Turning between landscape orientations can move an inset without
        // changing either dimension of the panel.
        public void RefreshInsets()
        {
            var area = Screen.safeArea;
            if (area != lastArea)
                Resize(area);
        }

        public void Resize(Rect area)
        {
            float w = root.layout.width;
            float h = root.layout.height;
            if (!(w > 0 && h > 0))
                return;
            lastArea = area;
            float sw = Mathf.Max(1, Screen.width), sh = Mathf.Max(1, Screen.height);
            viewport = area.width < 1 || area.height < 1
                ? new Rect(0, 0, 1, 1)
                : new Rect(area.x / sw, area.y / sh, area.width / sw, area.height / sh);
            Pos(safe, w * viewport.x, h * (1 - viewport.yMax), w * viewport.width, h * viewport.height);
        }

        // The camera fills the screen. Badges are drawn inside the safe area.
        public Vector3 BadgeAnchor(Vector3 p) => new Vector3(
            (p.x - viewport.x) / viewport.width, (p.y - viewport.y) / viewport.height, p.z);

        // Dim the entire scene to the edges, keeping tappable content inset.
        public VisualElement Backdrop(string name, Color color)
        {
            var layer = Make(root, name);
            layer.SendToBack();
            Fill(layer);
            layer.style.backgroundColor = color;
            Show(layer, false);
            return layer;
        }

        public static void Pos(VisualElement e, float x, float y, float w, float h)
        {
            e.style.left = x;
            e.style.top = y;
            e.style.width = w;
            e.style.height = h;
        }

        public static void Center(VisualElement e, float x, float y, float w, float h) => Pos(e, x - w / 2, y - h / 2, w, h);
        public static void Fill(VisualElement e)
        {
            e.style.left = 0;
            e.style.top = 0;
            e.style.right = 0;
            e.style.bottom = 0;
        }

        public static void Radius(VisualElement e, float r)
        {
            e.style.borderTopLeftRadius = e.style.borderBottomRightRadius = r;
            e.style.borderTopRightRadius = e.style.borderBottomLeftRadius = r;
        }
        public static void Edge(VisualElement e, float w, Color c)
        {
            e.style.borderTopWidth = e.style.borderBottomWidth = e.style.borderLeftWidth = e.style.borderRightWidth = w;
            e.style.borderTopColor = e.style.borderBottomColor = e.style.borderRightColor = e.style.borderLeftColor = c;
        }

        public static void Show(VisualElement e, bool on) => e.style.display = on ? DisplayStyle.Flex : DisplayStyle.None;
        public static void Scale(VisualElement e, float s) => e.style.scale = new Scale(new Vector3(s, s, 1));
        public static void Tilt(VisualElement e, float degrees) => e.style.rotate = new Rotate(new Angle(degrees));
        public static void Set(Label label, string value) { if (label.text != value) label.text = value; }

        public static VisualElement Make(VisualElement parent, string name)
        {
            var e = new VisualElement { name = name, pickingMode = PickingMode.Ignore };
            e.style.position = Position.Absolute;
            parent.Add(e);
            return e;
        }

        public static VisualElement Box(VisualElement parent, float x, float y, float w, float h, Color color, float radius = 0, string name = "Shape")
        {
            var e = Make(parent, name);
            Pos(e, x, y, w, h);
            e.style.backgroundColor = color;
            Radius(e, radius);
            return e;
        }

        public static Stamp IconAt(VisualElement parent, Icon kind, float x, float y, float size, Color color = default)
        {
            var e = new Stamp(kind, color) { name = kind.ToString() };
            parent.Add(e);
            e.style.position = Position.Absolute;
            Center(e, x, y, size, size);
            return e;
        }

        public void Letters(VisualElement e, float size, Color tint, bool heavy = true, bool rtl = true)
        {
            e.languageDirection = rtl ? LanguageDirection.RTL : LanguageDirection.LTR;
            var s = e.style;
            s.unityFontDefinition = FontDefinition.FromSDFFont(heavy ? bold : regular);
            s.unityTextGenerator = TextGeneratorType.Advanced;
            s.unityTextAlign = TextAnchor.MiddleCenter;
            s.fontSize = size;
            s.color = tint;
            s.marginTop = s.marginLeft = s.marginBottom = s.marginRight = 0;
            s.paddingTop = s.paddingLeft = s.paddingBottom = s.paddingRight = 0;
            s.whiteSpace = WhiteSpace.NoWrap;
        }

        public Label Text(VisualElement parent, string value, float x, float y, float w, float h, float size,
            Color tint, bool boldFace = true, bool rtl = true)
        {
            var label = new Label(value) { name = "Label", enableRichText = false, pickingMode = PickingMode.Ignore };
            parent.Add(label);
            label.style.position = Position.Absolute;
            Center(label, x, y, w, h);
            Letters(label, size, tint, boldFace, rtl);
            return label;
        }

        public static void Outline(VisualElement e, float width, Color tint)
        {
            e.style.unityTextOutlineWidth = width;
            e.style.unityTextOutlineColor = tint;
        }

        public static Action Hit(VisualElement e, Action press, Action onDown = null, Action onRelease = null)
        {
            int finger = -1;
            e.pickingMode = PickingMode.Position;
            void Release()
            {
                if (finger == -1)
                    return;
                int id = finger;
                finger = -1;
                if (e.HasPointerCapture(id))
                    e.ReleasePointer(id);
                Scale(e, 1);
                onRelease?.Invoke();
            }
            e.RegisterCallback<PointerDownEvent>(ev =>
            {
                if (finger != -1 || ev.button != 0)
                    return;
                finger = ev.pointerId;
                e.CapturePointer(finger);
                Scale(e, .94f);
                ev.StopPropagation();
                onDown?.Invoke();
            });
            e.RegisterCallback<PointerUpEvent>(ev =>
            {
                if (ev.pointerId != finger)
                    return;
                bool inside = e.ContainsPoint(ev.localPosition);
                Release();
                ev.StopPropagation();
                if (inside)
                    press?.Invoke();
            });
            e.RegisterCallback<PointerCancelEvent>(ev => { if (finger == ev.pointerId) Release(); });
            e.RegisterCallback<PointerCaptureOutEvent>(ev => { if (finger == ev.pointerId) Release(); });
            e.RegisterCallback<DetachFromPanelEvent>(_ => Release());
            return Release;
        }

        public void Tap(VisualElement e, Action press) => Hit(e, () => { Feedback?.Invoke(); press(); });

        public static VisualElement Plate(VisualElement parent, string name, float x, float y, float w, float h,
            Color color, float radius, float stroke = 4)
        {
            var e = Make(parent, name);
            Center(e, x, y, w, h);
            float drop = Mathf.Clamp(.073f * h, 5, 9);
            Box(e, -2, drop + 3, w + 4, h, Shade, radius + 2);
            Box(e, 0, drop, w, h, Dye(color, .67f), radius);
            var face = Box(e, 0, 0, w, h, color, radius, "Face");
            Edge(face, stroke, Cream);
            return e;
        }

        public VisualElement Button(VisualElement parent, string name, float x, float y, float w, float h, string title,
            Color color, Action press, float size = 37, Icon? symbol = null)
        {
            var e = Plate(parent, name, x, y, w, h, color, h / 2);
            var gleam = Box(e, h * .4f, 6, w - h * .8f, h * .21f, new Color(1, 1, 1, .13f), h * .135f);
            gleam.style.opacity = .85f;
            var label = Text(e, title, w * .5f + (symbol.HasValue ? h * .19f : 0), h * .485f, w - 16, h - 7, size, Pearl);
            Outline(label, 1.4f, Dye(color, .68f));
            if (symbol.HasValue)
                IconAt(e, symbol.Value, h * .59f, h * .51f, h * .45f);
            Tap(e, press);
            return e;
        }

        public VisualElement Round(VisualElement parent, string name, float x, float y, float size,
            Icon symbol, Color color, Action press, float iconFraction = .54f)
        {
            var e = Plate(parent, name, x, y, size, size, color, size * .5f, size > 90 ? 5 : 3);
            IconAt(e, symbol, size * .5f, size * .5f, iconFraction * size, Pearl);
            Tap(e, press);
            return e;
        }


        public static void Turntable(VisualElement rotate, Action<float> turn)
        {
            rotate.pickingMode = PickingMode.Position;
            int active = -1;
            rotate.RegisterCallback<PointerDownEvent>(e =>
            {
                if (active != -1)
                    return;
                active = e.pointerId;
                rotate.CapturePointer(active);
            });
            rotate.RegisterCallback<PointerMoveEvent>(e =>
            {
                if (e.pointerId == active)
                    turn(-e.deltaPosition.x * .54f);
            });
            rotate.RegisterCallback<PointerUpEvent>(e =>
            {
                if (e.pointerId != active)
                    return;
                rotate.ReleasePointer(active);
                active = -1;
            });
            rotate.RegisterCallback<PointerCaptureOutEvent>(_ => active = -1);
            rotate.RegisterCallback<PointerCancelEvent>(e =>
            {
                if (e.pointerId != active)
                    return;
                rotate.ReleasePointer(active);
                active = -1;
            });
        }

        public TextField Entry(VisualElement parent, string name, string placeholder, int limit,
            float x, float y, float w, float h, float size)
        {
            var field = new TextField { name = name, maxLength = limit, multiline = false };
            parent.Add(field);
            field.style.position = Position.Absolute;
            Pos(field, x, y, w, h);
            field.textEdition.placeholder = placeholder;
            field.textEdition.autoCorrection = false;
            field.textEdition.hidePlaceholderOnFocus = false;
            field.textEdition.hideSoftKeyboard = false;
            var inner = field.Q("unity-text-input");
            if (inner == null)
                inner = field.Q(className: "unity-base-field__input");
            foreach (var element in new VisualElement[] { field, inner, field.Q<UnityEngine.UIElements.TextElement>() })
            {
                if (element == null)
                    continue;
                Letters(element, size, Ink);
                element.style.backgroundColor = Color.clear;
                element.style.backgroundImage = StyleKeyword.None;
                Edge(element, 0, Color.clear);
                element.style.unityTextAlign = TextAnchor.MiddleRight;
            }
            return field;
        }

        public void Dispose()
        {
            if (doc)
                Object.Destroy(doc.gameObject);
            Object.Destroy(panel);
            Object.Destroy(bold);
            Object.Destroy(regular);
        }
    }
}
