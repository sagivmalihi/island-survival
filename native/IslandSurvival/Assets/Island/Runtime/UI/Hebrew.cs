using Island.Simulation;

namespace Island.UI
{
    // Short, gender-neutral labels. Keep numerals together in mixed-direction sentences.
    public static class Hebrew
    {
        public static readonly string[] KeysLayout = { "1234567890", "קראטוןםפ!", "שדגכעיחלךף", "זסבהנמצתץ?." };
        public const string Full = "כבר מלא";
        public static string Missing(int n) => n == 1 ? "חסר מטבע אחד" : "חסרים עוד " + Number(n);
        public const string Title = "לשרוד", Island = "באי", Start = "מתחילים";
        public const string Name = "השם שלי", DefaultName = "שחקנית", Fox = "שועל", Dragon = "דרקון";
        public const string PickWorld = "לאן יוצאים?", Cast = "בוחרים דמות", Mine = "הדמות שלי";
        public const string Forest = "היער", Reef = "מתחת לים", City = "העיר הנטושה";
        public const string Create = "יוצרים דמות", Describe = "איך הדמות תיראה?", Prompt = "למשל, חתול סגול עם כתר";
        public const string NoMatch = "נסו חיה, צבע או כובע", More = "עוד רעיונות", Choose = "זו הדמות שלי!";
        public const string Recent = "היצירות האחרונות שלי", TryOne = "אפשר גם לנסות";
        public const string DeleteDesign = "מחיקת דמות", PickDelete = "איזו דמות למחוק?";
        public const string ConfirmDelete = "למחוק את הדמות?", Cancel = "ביטול";
        public const string GoneForever = "אי אפשר להחזיר אותה אחרי המחיקה";
        public const string Change = "מה נשנה בדמות?", ChangeHint = "למשל, גלימה אדומה";
        public const string Saved = "מהאלבום שלי • ";
        public const string Other = "עוד גרסה", DefaultLook = "ננסה את זה על ";
        public const string Sketch = "לצייר מחושים", StrokeHint = "מושכים קו מאחת הנקודות הצהובות";
        public const string Example = "דוגמה", ClearInk = "למחוק", Undo = "לבטל";
        public const string Tails = "זנבות", JumpLight = "אור בקפיצה";
        public const string Unlit = "בלי אור", Middle = "באמצע", All = "בכולם";
        public const string ApplySketch = "ככה אהבתי!", TryJump = "לקפוץ!", Turn = "לסובב";
        public const string MyDrawing = "היצירה שלי • ";
        public const string Loading = "כבר מגיעים...";
        public static readonly string[] Ideas = {
            "חתולה סגולה עם כתר זהב וכנפי פרפר",
            "רובוט תכלת עם אוזניות וברקים",
            "חד קרן בצבעי קשת עם נצנצים",
            "קפיברה סגולה עם מחושים ושלושה זנבות זוהרים",
            "פנדה פיראטית עם גלימה אדומה",
            "דרקון קרח עם כוכבים וכנפיים",
            "ארנבת ורודה עם זר פרחים ולבבות",
            "זאב שחור עם פסים כחולים וקרניים",
            "ילדה אסטרונאוטית עם עיניים ירוקות",
            "אקסולוטל כתום עם משקפיים ובועות",
            "דרקונית עם כובע מכשפה סגול וגלימה",
            "ארנב עם שריון של צב ועלה ירוק",
            "ילדה אבירה עם גלימה סגולה וכוכבים",
            "נסיכה בשמלה ורודה ושיער סגול",
            "חתול עם כובע צילינדר ומשקפי שמש",
            "פנדה בלרינה עם כנפיים בצבע תכלת",
            "קפיברה עם קלמנטינה על הראש",
            "פינגווין עם גלימה סגולה ולבבות",
            "קפיברה עם משקפי שמש ושריון צב"
        };
        public static string WorldName(Realm realm) => realm switch
        {
            Realm.Reef => Reef,
            Realm.City => City,
            _ => Forest
        };
        // The treasure maze.
        public const string Islands = "איים", Mazes = "מבוכי אוצרות";
        public static string MazeName(Realm realm) => realm switch
        {
            Realm.Reef => "מבוך הים",
            Realm.City => "מבוך העיר",
            _ => "מבוך היער"
        };
        public const string PushTitle = "דוחפים שורה", TurnSpare = "סיבוב", SpareTile = "החלק הנוסף";
        public const string PushHow = "מזיזים שורה או טור", PushTap = "או לוחצים על חץ";
        public const string MazeMoves = "המבוך זז...";
        public static string Reach(int treasures) => treasures == 0 ? "לא מגיעים לאף אוצר" :
            treasures == 1 ? "מגיעים לאוצר אחד" : "מגיעים ל־" + Number(treasures) + " אוצרות";
        public static string TimeLeft(int seconds) => seconds == 1 ? "נשארה שנייה" : "נשארו " + Number(seconds) + " שניות";
        public static string Left(int treasures) => treasures == 1 ? "נשאר אוצר אחד" : "נשארו " + Number(treasures) + " אוצרות";
        public const string Treasures = "אוצרות";
        public static string LootName(Loot loot) => loot switch
        {
            Loot.Gem => "יהלום",
            Loot.Crown => "כתר",
            Loot.Ring => "טבעת",
            Loot.Goblet => "גביע",
            Loot.Pearl => "פנינה",
            _ => "אוצר"
        };
        public static string Found(Loot loot) => "מצאת " + LootName(loot) + "!";
        // No verb, so the line is right for every hunter's name.
        public static string FoundBy(string hunter, Loot loot) => LootName(loot) + " ל" + hunter + "!";
        public const string MeterReady = "המד מלא! אפשר לדחוף שורה";
        public const string SpareHolds = "יש אוצר בחלק הנוסף. דחיפה מחזירה אותו!";
        public const string MazeHelp = "רצים לאוצרות שיש מעליהם אור";
        public const string MazeHow = "אוספים אוצרות לפני כולם", MazePush = "כשהמד מלא, דוחפים שורה במבוך";
        public const string MazeLight = "אור מעל אוצר אומר שאפשר להגיע אליו";
        public const string MazeKeys = "חצים לזוז, רווח לקפוץ, \u2066E\u2069 לדחוף";
        public const string MazeReset = "האוצרות יתחילו מאפס";
        public const string YouWon = "ניצחת!", Tie = "תיקו!";
        public static string Winner(string hunter) => "הניצחון של " + hunter;
        public const string PlayDragon = "משחקים עם הדרקון";
        public const string Shop = "חנות", Pause = "הפסקה", Resume = "ממשיכים", Home = "חזרה הביתה";
        public const string Hammer = "פטיש", Life = "עוד חיים", Owned = "שלי";
        public const string Rivals = "נגד מי משחקים?", Returning = "עוד רגע חוזרים";
        public const string Map = "מפת האי", MapHelp = "לשיגור, מחפשים את היהלום הכחול";
        public const string Teleport = "לוחצים על מקום במפה ומשתגרים לשם!";
        public const string TeleportReady = "מצאת שיגור! לוחצים על המפה";
        public const string Jumped = "הופ! הגעת!", Bought = "תתחדשו!";
        public const string End = "נגמרו החיים", Again = "משחקים שוב", Bye = "חזרה למסך הבית";
        public const string Coins = "מטבעות", Wins = "ניצחונות";
        public const string Camera = "מצלמים תמונה", Take = "צילום!", Remove = "מוחקים";
        public const string Privacy = "התמונה נשמרת רק במכשיר הזה";
        public const string PhotoError = "לא הצלחנו לשמור את התמונה";
        public const string CameraMissing = "לא מצאנו מצלמה", Denied = "המצלמה לא קיבלה אישור";
        public const string Opening = "פותחים את המצלמה…", NoPhoto = "אפשר גם בלי תמונה";
        public const string Done = "סיימתי", Space = "רווח", Erase = "מחיקה";
        public const string Keys = "חצים לזוז, \u2066Shift\u2069 לרוץ, רווח לקפוץ";
        public const string Fight = "תוקפים עם \u2066F\u2069 או בלחיצה בעכבר";
        public const string Aim = "גוררים על המסך כדי להסתכל סביב";
        public const string MouseLook = "מסתכלים סביב בגרירה עם הכפתור הימני";
        public const string TouchRun = "גוררים עד הקצה לריצה, נוגעים בחץ לקפיצה";
        public const string Confirm = "לחזור הביתה?", Reset = "המטבעות והניצחונות יתחילו מאפס";
        public const string Hold = "לוחצים על הכוכב כדי לתקוף";
        public const string LifeLost = "נפלת! עוד רגע חוזרים";
        public const string Locked = "קונים בחנות בזמן המשחק";
        public const string ReadyToShop = "אפשר לקנות פטיש בחנות!";
        public const string FoxSaved = "השועל שלך נשאר גם למשחק הבא";
        public static string Number(int value) => "\u2066" + value + "\u2069";
        public static string Delay(int seconds) => seconds == 1 ? "אפשר להשתגר שוב בעוד שנייה" : "אפשר להשתגר שוב בעוד " + Number(seconds) + " שניות";
        public static string Reward(string rival) => "ניצחת את " + rival + "!  \u2066+" + Rules.Reward + "\u2069";
        public static string FoundWeapon(Gear gear) => "מצאת " + WeaponName(gear) + "!";
        public static string WeaponName(Gear gear) => gear switch
        {
            Gear.Sword => "חרב",
            Gear.Hammer => Hammer,
            Gear.Bow => "קשת",
            Gear.Wand => "שרביט קסם",
            Gear.Rifle => "רובה",
            Gear.Bazooka => "בזוקה",
            _ => throw new System.ArgumentOutOfRangeException(nameof(gear))
        };

        public static string OutfitName(Outfit outfit) => outfit switch
        {
            Outfit.Fox => Fox,
            Outfit.Cat => "חתול",
            Outfit.Unicorn => "חד קרן",
            Outfit.Wolf => "זאב",
            Outfit.Axolotl => "אקסולוטל",
            Outfit.Robot => "רובוט",
            Outfit.Bunny => "ארנב",
            Outfit.Panda => "פנדה",
            Outfit.Explorer => "הרפתקנית",
            Outfit.Capybara => "קפיברה",
            Outfit.Penguin => "פינגווין",
            Outfit.Custom => Mine,
            _ => Dragon
        };
    }
}
