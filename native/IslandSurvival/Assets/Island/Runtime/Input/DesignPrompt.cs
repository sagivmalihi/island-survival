using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text;
using Island.Simulation;

namespace Island.Input
{
    // A small bilingual costume grammar. The output is a list of choices on
    // the shared rig, independent of the original sentence and the device.
    public static class DesignPrompt
    {
        public const int MaxLength = 100;
        enum Part { Skip, Break, No, Body, Coat, Trim, Belly, Eyes, Hat, Back, Pattern, Aura, Glasses, Theme, Color, Garment, Pale, Dark, Antennae, Tails, Light, Tail }
        enum Theme { Tiger, Leopard, Zebra, Mermaid, Princess, Royal, Wizard, Fairy, Astronaut, Knight, Ninja,
            Pirate, Angel, Superhero, Ocean, Ice, Flame, Forest, Candy, Space, Flower, Butterfly, Bee, Alien,
            Rainbow, Star, Heart, Music, Bat, Deer, Turtle, Shark, Sun, Moon, Bird, Lightning }

        readonly struct Word
        {
            public readonly Part part;
            public readonly int value;
            public readonly bool postfix;
            public Word(Part part, int value = 0, bool postfix = false)
            {
                this.part = part;
                this.value = value;
                this.postfix = postfix;
            }
        }

        // The vocabulary is built once. It has no references to a player or a game.
#if UNITY_EDITOR
        [Unity.Scripting.LifecycleManagement.NoAutoStaticsCleanup]
#endif
        static readonly Dictionary<string, Word> Words = Vocabulary();

        static Dictionary<string, Word> Vocabulary()
        {
            var words = new Dictionary<string, Word>(StringComparer.Ordinal);
            void Add(Part key, int value, string names)
            {
                foreach (var w in names.Split(' '))
                    words.Add(w, new Word(key, value, w[0] >= 'א' && w[0] <= 'ת'));
            }
            void Body(Outfit id, string names) => Add(Part.Body, (int)id, names);
            void OutfitIdea(Theme id, string names) => Add(Part.Theme, (int)id, names);
            void H(Hat id, string names) => Add(Part.Hat, (int)id, names);
            void B(Back id, string names) => Add(Part.Back, (int)id, names);
            void Color(int rgb, string names) => Add(Part.Color, rgb, names);
            Add(Part.Break, 0, "עם וגם plus with and wearing carrying in");
            Add(Part.No, 0, "בלי ללא no without");
            Add(Part.Eyes, 0, "עין עיניים עינים עיני iris eyes eyed eye");
            Add(Part.Trim, 0, "צעיף סרט תכשיט שרשרת scarf ribbon trim belt necklace");
            Add(Part.Belly, 0, "בטן שיער שער רעמה אוזניים אזניים אוזנים hair mane tummy belly ears");
            Add(Part.Tail, 0, "זנב tail");
            Add(Part.Antennae, 1, "מחושים מחוש אנטנות antenna antennae antennas feelers");
            Add(Part.Tails, -1, "זנבות tails");
            Add(Part.Tails, 1, "זנבאחד זנבאחת onetail 1tail 1זנב");
            Add(Part.Tails, 2, "שניזנבות שתיזנבות twotails 2tails 2זנבות");
            Add(Part.Tails, 3, "שלושהזנבות שלושזנבות threetails 3tails 3זנבות");
            Add(Part.Tails, 4, "ארבעהזנבות ארבעזנבות fourtails 4tails 4זנבות");
            Add(Part.Tails, 5, "חמישהזנבות חמשזנבות fivetails 5tails 5זנבות");
            Add(Part.Light, (int)TailLight.Middle, "אמצעי אמצעיים אמצעית middletail middle");
            Add(Part.Light, (int)TailLight.All, "זוהרים זוהרות מאיר נדלק מאירים נדלקים lit illuminate jumpglow");
            Add(Part.Coat, 0, "גוף עור פרווה חולצה מעיל בגדים חליפה shirt suit coat body fur");
            Body(Outfit.Dragon, "דרקון דרקונית דרקונים דינוזאור דינו לטאה מפלצת מפלצון dragon drake lizard dino dinosaur monster");
            Body(Outfit.Fox, "שועל שועלה שועלי fox foxie vixen");
            Body(Outfit.Cat, "חתול חתולה חתלתול חתלתולה חתלתולי מיצי kitten kitty cat kittycat feline");
            Body(Outfit.Unicorn, "חדקרן חדקרנית סוס סוסה פוני פגסוס unicorn horse pony pegasus");
            Body(Outfit.Wolf, "זאב זאבה זאבון כלב כלבה כלבלב כלבלבה גור האסקי dog doggy puppy husky wolf werewolf");
            Body(Outfit.Axolotl, "אקסולוטל אקסטולוטל אכסולוטל אקסולוט סלמנדרה שממית axolotl salamander newt");
            Body(Outfit.Robot, "רובוט רובוטית רובוטון מכונה רובו robot bot droid android cyborg");
            Body(Outfit.Bunny, "ארנב ארנבת ארנבון ארנבונת שפן שפנה rabbit bunny hare");
            Body(Outfit.Panda, "פנדה דב דוב דובה דובון דובי קואלה panda bear teddy koala");
            Body(Outfit.Capybara, "קפיברה קפיבארה קפיברא קפברה קפיבארא קפיברות קפי capybara capibara capy capybaras");
            Body(Outfit.Penguin, "פינגווין פינגוין פנגווין פינגווינית פינגווינים penguin penguins");
            Body(Outfit.Explorer, "ילד ילדה איש אישה אשה נער נערה תינוק תינוקת בן בת חוקר חוקרת מטייל מטיילת הרפתקן הרפתקנית explorer girl boy human kid adventurer woman man child baby");
            H(Hat.Tangerine, "קלמנטינה קלמנטינות מנדרינה תפוזון clementine tangerine mandarin yuzu");
            H(Hat.Crown, "כתר נזר עטרה crown tiara royalty");
            H(Hat.Wizard, "מצנפת כובעמכשפה כובעקוסם כובעקוסמת witchhat wizardhat");
            H(Hat.Top, "כובעקסמים כובעגבוה צילינדר tophat");
            H(Hat.Pirate, "כובעפיראט כובעפיראטית piratehat");
            H(Hat.Space, "קסדתחלל spacehelmet");
            Add(Part.Garment, (int)Garment.Dress, "שמלה שמלת כותונת dress gown ballgown");
            Add(Part.Garment, (int)Garment.Skirt, "חצאית skirt");
            Add(Part.Garment, (int)Garment.Tutu, "טוטו בלרינה רקדנית בלט ballerina tutu ballet");
            Add(Part.Pale, 0, "בהיר בהירה בהירים בהירות פסטל light pale pastel");
            Add(Part.Dark, 0, "כהה כהים כהות dark deep");
            H(Hat.Flowers, "זר פרחים פרחוני פרחונית flowers floral flowercrown wreath");
            H(Hat.Bow, "פפיון bow bowtie");
            H(Hat.Horn, "קרן horn");
            H(Hat.Halo, "הילה halo");
            H(Hat.Antlers, "קרניים קרנים antlers horns");
            H(Hat.Headphones, "אוזניות אזניות headphones headset");
            H(Hat.Space, "קסדה helmet");
            H(Hat.Cap, "כובע כובעון כובעים מצחיה מצחייה hat cap beanie");
            H(Hat.Sprout, "נבט עלה צמח sprout leaf plant");
            B(Back.Butterfly, "כנפיפרפר butterflywings");
            B(Back.Feather, "נוצות נוצה כנפימלאך כנפימלאכית feather feathers feathered angelwings birdwings");
            B(Back.Bat, "כנפידרקון כנפיעטלף dragonwings batwings");
            B(Back.Jetpack, "סילון טיל jetpack rocket");
            B(Back.Shell, "שריון שריוןצב צדף shell");
            B(Back.Fin, "סנפיר סנפירים fins fin");
            B(Back.Cape, "גלימה cape cloak");
            B(Back.Fairy, "כנפיים כנפים כנף כנפי כנפיה wing wings winged");
            B(Back.Pack, "תיק תרמיל bag backpack");
            Add(Part.Glasses, (int)Eyewear.Glasses, "משקפיים משקפים glasses spectacles");
            Add(Part.Glasses, (int)Eyewear.Shades, "משקפישמש sunglasses shades");
            Add(Part.Glasses, (int)Eyewear.Mask, "מסכה מסיכה mask goggles");
            Add(Part.Pattern, (int)Pattern.Stripes, "פס פסי פסים מפוספס מפוספסת stripes striped");
            Add(Part.Pattern, (int)Pattern.Spots, "נקודות כתמים מנומרת מנומר מנוקד מנוקדת polka dots spots spotty spotted dotted");
            Add(Part.Pattern, (int)Pattern.Stars, "כוכבים כוכבי כוכבות stars starry");
            Add(Part.Pattern, (int)Pattern.Hearts, "לבבות hearts");
            Add(Part.Pattern, (int)Pattern.Galaxy, "גלקסיה גלקטי גלקטית גלקסיית galaxy galactic cosmic");
            Add(Part.Pattern, (int)Pattern.Scales, "קשקשים קשקשי scales scaly");
            Add(Part.Aura, (int)Aura.Stardust, "נצנצים זוהר זוהרת נוצץ נוצצת קסם קסום קסומה קסמים glitter sparkles sparkling glow glows glowing magic magical shiny sparkle");
            Add(Part.Aura, (int)Aura.Bubbles, "בועה בועות bubbles bubble");
            Add(Part.Aura, (int)Aura.Leaves, "עלים leaves");
            OutfitIdea(Theme.Princess, "נסיכה princess");
            OutfitIdea(Theme.Royal, "מלך מלכה נסיך prince king queen royal");
            OutfitIdea(Theme.Wizard, "מכשפה מכשף קוסמת קוסם witch wizard mage sorcerer sorceress");
            OutfitIdea(Theme.Fairy, "פיה פייה פיות fairy pixie elf");
            OutfitIdea(Theme.Astronaut, "אסטרונאוט אסטרונאוטית חללית חליפתחלל astronaut spaceman cosmonaut");
            OutfitIdea(Theme.Knight, "אביר אבירה לוחם לוחמת knight warrior");
            OutfitIdea(Theme.Pirate, "פיראט פיראטית שודד שודדת pirate sailor");
            OutfitIdea(Theme.Ninja, "נינגה נינגהית ninja");
            OutfitIdea(Theme.Superhero, "גיבור גיבורה גיבורעל גיבורתעל סופר hero superhero heroine super");
            OutfitIdea(Theme.Mermaid, "mermaid merman");
            OutfitIdea(Theme.Angel, "מלאך מלאכית מלאכים angel angelic");
            OutfitIdea(Theme.Tiger, "טיגריס טיגריסית נמר נמרה tiger tigress");
            OutfitIdea(Theme.Leopard, "ברדלס יגואר פנתר ציטה leopard jaguar cheetah panther");
            OutfitIdea(Theme.Zebra, "זברה zebra");
            OutfitIdea(Theme.Ocean, "ים מים ימי ימית אוקיינוס צולל צוללת דג דגה sea ocean water underwater diver fish");
            OutfitIdea(Theme.Shark, "כריש לוויתן דולפין shark whale dolphin");
            OutfitIdea(Theme.Ice, "קרח שלג קפוא קפואה חורף פתיתים שלגית snow ice icy frozen winter snowflake frost");
            OutfitIdea(Theme.Flame, "אש להבה להבות בוער בוערת לבה לוהט לוהטת fiery fire flame flames lava blazing phoenix");
            OutfitIdea(Theme.Forest, "עץ טבע יער גונגל גינה forest jungle garden nature tree");
            OutfitIdea(Theme.Candy, "ממתק ממתקים סוכריה סוכרייה גלידה סוכר מסטיק טופי candy sugar cottoncandy bubblegum lollipop");
            OutfitIdea(Theme.Space, "חלל אסטרו space cosmos nebula");
            OutfitIdea(Theme.Alien, "חייזר חייזרית יצור alien martian creature");
            OutfitIdea(Theme.Rainbow, "קשת צבעוני צבעונית צבעים rainbow colorful colourful multicolor multicolored");
            OutfitIdea(Theme.Star, "כוכב כוכבת star");
            OutfitIdea(Theme.Heart, "לב אהבה heart love");
            OutfitIdea(Theme.Music, "מוזיקה מוסיקה תקליטן תקליטנית זמר זמרת רוק dj music singer musician");
            OutfitIdea(Theme.Bee, "דבורה דבור bee bumblebee");
            OutfitIdea(Theme.Bat, "עטלף ערפד ערפדית bat vampire");
            OutfitIdea(Theme.Deer, "אייל איל איילה צבי צבייה צביה deer reindeer");
            OutfitIdea(Theme.Turtle, "צב צבה turtle tortoise");
            OutfitIdea(Theme.Flower, "פרח ורדים שושנה חמניה חמנייה flower daisy rose sunflower");
            OutfitIdea(Theme.Butterfly, "פרפר פרפרית butterfly moth");
            OutfitIdea(Theme.Sun, "שמש שמשית sun sunny sunshine");
            OutfitIdea(Theme.Moon, "ירח לילה moon night lunar midnight");
            OutfitIdea(Theme.Bird, "ציפור תוכי נשר עוף ינשוף bird parrot eagle owl");
            OutfitIdea(Theme.Lightning, "ברק ברקים חשמל חשמלי חשמלית electric lightning thunder bolt");

            Color(0xe33856, "אדום אדומה אדומים אדומות אדמדמה אדמדם red crimson ruby scarlet");
            Color(0xff8124, "כתום כתומה כתומים כתומות תפוז גזר orange ginger");
            Color(0xffdd23, "צהוב צהובה צהובים צהובות yellow lemon");
            Color(0xffda78, "בלונדיני בלונדינית בלונד blonde blond");
            Color(0xffb523, "זהב מוזהב מוזהבת זהוב זהובה זהובים זהובות gold golden");
            Color(0x43ce72, "ירוק ירוקה ירוקים ירוקות דשא green emerald");
            Color(0xb2e623, "ליים lime");
            Color(0x68f5c6, "מנטה נענע mint minty");
            Color(0x08caca, "טורקיז טורקיזי טורקיזית טורקיזים טורקיזיות teal aqua turquoise cyan");
            Color(0x55c5ff, "תכלת שמיים שמים sky azure");
            Color(0x3478fa, "כחול כחולה כחולים כחולות blue cobalt");
            Color(0x263168, "נייבי navy");
            Color(0x9846f4, "סגול סגולה סגולים סגולות purple violet");
            Color(0xc39cf7, "לילך לבנדר lavender lilac");
            Color(0xff68ae, "ורוד ורודה ורודות ורודים ורדרד ורדרדה וורוד וורודה pink rosy");
            Color(0xeb18ae, "פוקסיה מגנטה fuchsia magenta");
            Color(0xff9979, "אפרסק אלמוג coral peach");
            Color(0x925139, "חום חומה חומים חומות שוקולד brown chocolate");
            Color(0x242139, "שחור שחורה שחורים שחורות black obsidian");
            Color(0xfffcf5, "לבן לבנה לבנים לבנות white ivory");
            Color(0x878499, "אפור אפורה אפורים אפורות grey gray");
            Color(0x7b4433, "ברונטית ברונט brunette");
            Color(0xc0d5e8, "כסף כסוף כסופה כסופים כסופות silver metallic");
            return words;
        }

        // Token boundaries matter. "red" in "scared" must never change the coat.
        static List<Word> Read(string text)
        {
            var line = new StringBuilder();
            foreach (char c in text)
            {
                if (char.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark ||
                    c == '\'' || c == '׳' || c == '’')
                    continue;
                line.Append(char.IsLetterOrDigit(c) ? char.ToLowerInvariant(c) : ' ');
            }
            var words = new List<Word>();
            // Adjacent count + noun stays one feature in both languages.
            line.Replace("glowing tails", "tails glowing").Replace("glowing tail", "tail glowing");
            var tokens = line.ToString().Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
            for (int i = 0; i < tokens.Length; i++)
            {
                var token = tokens[i];
                bool separate = false;
                for (int skip = 0; ; skip++)
                {
                    // Look for a compound before taking a single noun, even
                    // after a prefix, e.g. ומשקפי שמש or בכנפי פרפר.
                    Word word = default;
                    bool compound = false;
                    if (i + 1 < tokens.Length)
                    {
                        string pair = token + tokens[i + 1];
                        if (token == "בת" && tokens[i + 1] == "ים")
                            pair = "mermaid";
                        else if (pair == "חדהקרן") pair = "חדקרן";
                        else if (pair == "משקפיהשמש") pair = "משקפישמש";
                        compound = Words.TryGetValue(pair, out word);
                    }
                    if (compound || Words.TryGetValue(token, out word))
                    {
                        if (separate) words.Add(new Word(Part.Break));
                        words.Add(word);
                        if (compound) i++;
                        break;
                    }
                    // Full words such as ורוד and לבן win over a prefix.
                    if (skip == 3 || token.Length < 3 || !"והבלכמ".Contains(token[0])) break;
                    separate |= token[0] == 'ו';
                    token = token.Substring(1);
                }
            }
            // Resolve "dark green" and "ירוק כהה" before assigning colors.
            for (int i = words.Count - 1; i >= 0; i--)
            {
                var tone = words[i];
                if (tone.part != Part.Pale && tone.part != Part.Dark) continue;
                int j = tone.postfix ? i - 1 : i + 1;
                if (j >= 0 && j < words.Count && words[j].part == Part.Color)
                {
                    var color = words[j];
                    int Mix(int channel)
                    {
                        int value = (color.value >> channel) & 255;
                        return (tone.part == Part.Dark ? value * 55 / 100 : 255 - (255 - value) * 57 / 100) << channel;
                    }
                    words[j] = new Word(Part.Color, Mix(16) | Mix(8) | Mix(0), color.postfix);
                }
                words.RemoveAt(i);
            }
            return words;
        }

        static readonly int[] Swatches = { 0x2dc997, 0xe5467b, 0x765df8, 0xff9623, 0x7dd0f0, 0xb4d640, 0x21adbc, 0xff81ac };

        public static bool TryCreate(string prompt, Outfit fallback, int variant, out Design result, out bool named,
            Design saved = default)
        {
            result = default;
            named = false;
            if (string.IsNullOrWhiteSpace(prompt) || prompt.Length > MaxLength)
                return false;
            var words = Read(prompt);
            int seed = variant * 59;
            int features = 0;
            bool hasBody = false;
            foreach (var word in words)
            {
                if (word.part == Part.Break || word.part == Part.No) continue;
                seed = unchecked(seed * 31 + word.value + (int)word.part * 7);
                features++;
                if (word.part == Part.Body && !hasBody)
                {
                    fallback = (Outfit)word.value;
                    hasBody = named = true;
                }
            }
            if (features == 0)
                return false;

            // An album entry is a starting point, never mutated in place.
            // A named body starts a new design. A short change like "gold
            // wings" or "בלי כתר" preserves everything else, including the
            // placement of the existing markings.
            bool revising = saved.Valid && !hasBody;
            var d = revising ? saved : new Design { version = 1, body = fallback, variation = seed & 255 };
            if (!revising && d.body == Outfit.Capybara)
                d.hat = Hat.Tangerine;
            if (revising)
            {
                hasBody = true;
                d.variation = (saved.variation + variant * 59) & 255;
                if (variant != 0) d.trim = 0;
            }
            // Themes supply defaults. An explicit piece or color always wins,
            // even if the theme comes last in the sentence.
            bool negative = false;
            foreach (var word in words)
            {
                if (word.part == Part.No) { negative = true; continue; }
                if (word.part == Part.Break) { negative = false; continue; }
                if (word.part != Part.Theme || negative) continue;
                var idea = (Theme)word.value;
                var suggested = Apply(idea, ref d);
                if (suggested.HasValue && !hasBody)
                {
                    hasBody = named = true;
                    d.body = suggested.Value;
                }
            }

            negative = false;
            int colors = 0;
            bool customCoat = false;
            bool middle = words.Exists(w => w.part == Part.Light && w.value == (int)TailLight.Middle);
            bool tails = words.Exists(w => w.part == Part.Tails || w.part == Part.Light);
            // "A glowing tail" needs a single light. A plain colored tail
            // still uses the original body's markings, as do hair and ears.
            bool single = !middle && words.Exists(w => w.part == Part.Tail) &&
                !words.Exists(w => w.part == Part.Tails) &&
                words.Exists(w => w.part == Part.Light || (w.part == Part.Aura && w.value == (int)Aura.Stardust));
            tails |= single;
            for (int i = 0; i < words.Count; i++)
            {
                Word w = words[i];
                if (w.part == Part.No) { negative = true; continue; }
                if (w.part == Part.Break) { negative = false; continue; }
                int value = negative ? 0 : w.value;
                switch (w.part)
                {
                    case Part.Hat:
                        if ((Hat)value != Hat.Cap || d.hat == Hat.None || d.hat == Hat.Tangerine || (revising && d.hat == saved.hat))
                            d.hat = (Hat)value;
                        break;
                    case Part.Back:
                        if ((Back)value != Back.Fairy || d.back == Back.None || (revising && d.back == saved.back))
                            d.back = (Back)value;
                        break;
                    case Part.Garment:
                        d.garment = (Garment)value;
                        if (!hasBody && !negative)
                        {
                            hasBody = named = true;
                            d.body = Outfit.Explorer;
                        }
                        break;
                    case Part.Glasses: d.glasses = (Eyewear)value; break;
                    case Part.Pattern: d.pattern = (Pattern)value; break;
                    case Part.Antennae:
                        if (negative) d.antennae = null;
                        else if (!d.HasAntennae) d.antennae = Sketch.Curl;
                        break;
                    case Part.Tail:
                        if (negative) d.tailCount = 0;
                        else if (single) d.tailCount = 1;
                        break;
                    case Part.Tails:
                        d.tailCount = value < 0 ? d.tailCount > 0 ? d.tailCount : 3 : value;
                        break;
                    case Part.Light:
                        if (d.tailCount == 0 && !negative) d.tailCount = 3;
                        d.tailLight = negative ? TailLight.Off : middle ? TailLight.Middle : TailLight.All;
                        break;
                    case Part.Aura:
                        if (tails && w.value == (int)Aura.Stardust)
                            d.tailLight = negative ? TailLight.Off : middle ? TailLight.Middle : TailLight.All;
                        else d.aura = (Aura)value;
                        break;
                    case Part.Color:
                        if (negative) break;
                        colors++;
                        switch (PlaceColor(words, i))
                        {
                            case Part.Hat: d.hatColor = value; break;
                            case Part.Back: d.backColor = value; break;
                            case Part.Garment: d.garmentColor = value; break;
                            case Part.Pattern: d.patternColor = value; break;
                            case Part.Eyes: d.eyes = value; break;
                            case Part.Trim:
                            case Part.Glasses: d.trim = value; break;
                            case Part.Belly: d.belly = value; break;
                            default:
                                if (!customCoat) { d.coat = value; customCoat = true; }
                                else if (d.belly == 0) d.belly = value;
                                else d.trim = value;
                                break;
                        }
                        break;
                }
            }
            if (d.garmentColor != 0 && !customCoat && !revising)
                d.coat = d.garmentColor;
            if (d.body < Outfit.Dragon || d.body >= Outfit.Custom)
                d.body = Outfit.Dragon;
            int swatch = d.variation % Swatches.Length;
            bool keepCoat = variant == 0 && (d.body == Outfit.Capybara || d.body == Outfit.Penguin);
            if (!revising && !keepCoat && d.coat == 0 && colors == 0 && d.pattern != Pattern.Rainbow)
                d.coat = Swatches[swatch];
            if (d.trim == 0 && (!revising || variant != 0)) d.trim = Swatches[(swatch + 3) % Swatches.Length];
            if (d.belly == 0 && (variant != 0 || (!revising && features == 1 && hasBody && d.coat == Swatches[swatch])))
                d.belly = Swatches[(swatch + 5) % Swatches.Length];
            if (d.tailCount == 0) d.tailLight = TailLight.Off;
            if (d.hat == Hat.None) d.hatColor = 0;
            if (d.back == Back.None) d.backColor = 0;
            if (d.garment == Garment.None) d.garmentColor = 0;
            if (d.pattern == Pattern.None) d.patternColor = 0;
            if (!d.Valid) return false;
            result = d;
            return true;
        }

        // Handle both noun-adjective (עיניים כחולות) and adjective-noun (blue eyes).
        static Part PlaceColor(List<Word> words, int i)
        {
            Word left = i > 0 ? words[i - 1] : default;
            Word right = i + 1 < words.Count ? words[i + 1] : default;
            static Part Field(Word w) => w.part == Part.Theme ? (Theme)w.value switch
            {
                Theme.Butterfly or Theme.Bird or Theme.Fairy => Part.Back,
                Theme.Star or Theme.Heart => Part.Pattern,
                Theme.Flower => Part.Hat,
                _ => Part.Body
            } : w.part == Part.Tails || w.part == Part.Tail ? Part.Belly : w.part;
            var a = Field(left);
            var b = Field(right);
            static bool Feature(Part p) => p == Part.Trim || p == Part.Belly || p == Part.Eyes || p == Part.Hat ||
                p == Part.Back || p == Part.Pattern || p == Part.Glasses || p == Part.Garment;
            var first = words[i].postfix ? a : b;
            var second = words[i].postfix ? b : a;
            if (first == Part.Body || first == Part.Coat) return Part.Coat;
            if (Feature(first)) return first;
            if (Feature(second)) return second;
            return Part.Coat;
        }

        static Outfit? Apply(Theme idea, ref Design d)
        {
            switch (idea)
            {
                case Theme.Tiger:
                    d.coat = 0xff9023; d.pattern = Pattern.Stripes; d.patternColor = 0x502036;
                    return Outfit.Cat;
                case Theme.Leopard:
                    d.coat = 0xffbf55; d.pattern = Pattern.Spots; d.patternColor = 0x4b272a;
                    return Outfit.Cat;
                case Theme.Zebra:
                    d.coat = 0xfffdf7; d.pattern = Pattern.Stripes; d.patternColor = 0x251e35;
                    return Outfit.Unicorn;
                case Theme.Mermaid:
                    d.back = Back.Fin; d.coat = 0x27cbbd; d.pattern = Pattern.Scales; d.aura = Aura.Bubbles;
                    d.hat = Hat.Crown;
                    return Outfit.Explorer;
                case Theme.Princess:
                    d.garment = Garment.Dress;
                    goto case Theme.Royal;
                case Theme.Royal:
                    d.hat = Hat.Crown; d.back = Back.Cape; d.aura = Aura.Stardust;
                    return Outfit.Explorer;
                case Theme.Wizard:
                    d.hat = Hat.Wizard; d.back = Back.Cape; d.aura = Aura.Stardust;
                    return Outfit.Explorer;
                case Theme.Fairy:
                    d.back = Back.Fairy; d.aura = Aura.Stardust; d.hat = Hat.Flowers;
                    return Outfit.Explorer;
                case Theme.Astronaut:
                    d.hat = Hat.Space; d.back = Back.Jetpack; d.coat = 0xfafaff; d.trim = 0x1675df;
                    return Outfit.Explorer;
                case Theme.Knight:
                    d.hat = Hat.Knight; d.back = Back.Cape; d.coat = 0x9aaac9; d.backColor = 0xd53d51;
                    return Outfit.Explorer;
                case Theme.Ninja:
                    d.glasses = Eyewear.Mask; d.coat = 0x1a1840; d.trim = 0xff4054;
                    return Outfit.Explorer;
                case Theme.Pirate:
                    d.hat = Hat.Pirate; d.trim = 0xde1745; d.pattern = Pattern.Stripes;
                    return Outfit.Explorer;
                case Theme.Superhero:
                    d.glasses = Eyewear.Mask; d.back = Back.Cape; d.coat = 0x3068db; d.backColor = 0xed3741;
                    return Outfit.Explorer;
                case Theme.Angel:
                    d.hat = Hat.Halo; d.back = Back.Feather; d.backColor = 0xfff8d7; d.coat = 0xfffcf5;
                    return Outfit.Explorer;
                case Theme.Ice:
                    d.coat = 0x6aceff; d.aura = Aura.Frost; d.belly = 0xecfcff;
                    break;
                case Theme.Flame:
                    d.coat = 0xf43526; d.belly = 0xffcc22; d.aura = Aura.Fire;
                    break;
                case Theme.Ocean:
                    d.coat = 0x0ec8c5; d.aura = Aura.Bubbles; d.back = Back.Fin;
                    return Outfit.Axolotl;
                case Theme.Shark:
                    d.coat = 0x377cbd; d.back = Back.Fin; d.belly = 0xf4fcff;
                    return Outfit.Axolotl;
                case Theme.Turtle:
                    d.back = Back.Shell; d.backColor = 0x126c5b; d.coat = 0x8fce3d;
                    return Outfit.Axolotl;
                case Theme.Forest:
                    d.coat = 0x67c842; d.aura = Aura.Leaves; d.hat = Hat.Sprout;
                    break;
                case Theme.Candy:
                    d.coat = 0xff7daa; d.pattern = Pattern.Stripes; d.patternColor = 0xb7ffff;
                    break;
                case Theme.Space:
                    d.aura = Aura.Stardust; d.pattern = Pattern.Galaxy;
                    break;
                case Theme.Alien:
                    d.hat = Hat.Sprout; d.coat = 0xaae241; d.back = Back.Jetpack;
                    return Outfit.Robot;
                case Theme.Sun:
                    d.aura = Aura.Stardust; d.coat = 0xffc82f; d.hat = Hat.Halo;
                    break;
                case Theme.Moon:
                    d.aura = Aura.Stardust; d.coat = 0x332586; d.pattern = Pattern.Stars;
                    break;
                case Theme.Lightning:
                    d.aura = Aura.Lightning; d.coat = 0x3e45b6; d.trim = 0xffda2b;
                    break;
                case Theme.Rainbow: d.pattern = Pattern.Rainbow; break;
                case Theme.Star: d.pattern = Pattern.Stars; d.aura = Aura.Stardust; break;
                case Theme.Heart: d.pattern = Pattern.Hearts; d.aura = Aura.Hearts; break;
                case Theme.Music: d.hat = Hat.Headphones; d.glasses = Eyewear.Shades; break;
                case Theme.Bee:
                    d.coat = 0xffc900; d.pattern = Pattern.Stripes; d.patternColor = 0x171833;
                    d.back = Back.Fairy; d.backColor = 0xc5f2ff;
                    return Outfit.Panda;
                case Theme.Bat:
                    d.coat = 0x422176; d.back = Back.Bat;
                    return Outfit.Cat;
                case Theme.Deer:
                    d.hat = Hat.Antlers; d.coat = 0xb0643c; d.pattern = Pattern.Spots;
                    return Outfit.Wolf;
                case Theme.Bird: d.back = Back.Feather; break;
                case Theme.Butterfly: d.back = Back.Butterfly; break;
                case Theme.Flower: d.hat = Hat.Flowers; break;
            }
            return null;
        }
    }
}
