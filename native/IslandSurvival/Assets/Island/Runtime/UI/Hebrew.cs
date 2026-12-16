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
        public const string PlayDragon = "משחקים עם הדרקון";
        public const string Shop = "חנות", Pause = "הפסקה", Resume = "ממשיכים", Home = "חזרה הביתה";
        public const string Hammer = "פטיש", Life = "עוד חיים", Owned = "שלי";
        public const string Map = "מפת האי", MapHelp = "לשיגור, מחפשים את היהלום הכחול";
        public const string Teleport = "לוחצים על מקום במפה ומשתגרים לשם!";
        public const string TeleportReady = "מצאת שיגור! לוחצים על המפה";
        public const string Jumped = "הופ! הגעת!", Bought = "תתחדשו!", Found = "מצאת פטיש!";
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
        public static string OutfitName(Outfit outfit) => outfit == Outfit.Fox ? Fox : Dragon;
    }
}
