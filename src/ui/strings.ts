/**
 * Every piece of interface text the player sees, in one place. Hebrew, short, simple words
 * for an 8-year-old.
 *
 * Address the player without gender where Hebrew allows, and stay consistent:
 * - buttons and instructions use the present plural ("מצלמים", "בוחרים", "ממשיכים"),
 * - things that happened to the player use the past tense, which is spelled the same for a
 *   boy and a girl ("נפלת", "ניצחת", "מצאת").
 *
 * Names of game content (weapons, outfits, worlds, NPC names) live next to their data in
 * src/sim/data/ as `nameHe`, because the sim and a future server need them too.
 */

/**
 * Wraps text in a left-to-right isolate, so "+5" stays "+5" inside a Hebrew sentence instead
 * of turning into "5+".
 */
export function ltr(text: string): string {
  return `⁦${text}⁩`;
}

export const STRINGS = {
  gameTitle: 'לשרוד באי',
  common: {
    back: 'חזרה',
    next: 'ממשיכים',
  },
  home: {
    tagline: 'אוספים מטבעות ושורדים באי!',
    start: 'מתחילים',
    hello: (name: string): string => `היי ${name}!`,
  },
  selfie: {
    title: 'התמונה והשם שלי',
    photoAlt: 'התמונה שלי',
    takePhoto: 'מצלמים תמונה',
    shutter: 'צילום!',
    cancel: 'ביטול',
    retake: 'מצלמים שוב',
    remove: 'מוחקים',
    pickPhoto: 'בוחרים תמונה',
    opening: 'פותחים את המצלמה…',
    noPhotoHint: 'אפשר גם בלי תמונה',
    privacy: 'התמונה נשמרת רק במכשיר הזה',
    cameraDenied: 'המצלמה לא קיבלה אישור.',
    cameraMissing: 'לא מצאנו מצלמה.',
    cameraFailed: 'המצלמה לא נפתחה.',
    fallbackHint: 'אפשר לבחור תמונה, או לשחק בלי.',
    photoFailed: 'התמונה הזאת לא נפתחה. אפשר לנסות תמונה אחרת.',
    notSaved: 'התמונה לא נשמרה במכשיר, אבל אפשר לשחק איתה עכשיו.',
    nameLabel: 'איך קוראים לך?',
    namePlaceholder: 'השם שלי',
    /** Used when the name field is left empty. */
    defaultName: 'שחקנית',
  },
  outfit: {
    title: 'בוחרים בגד',
    people: 'אנשים',
    animals: 'חיות',
    /** Under the preview of a locked outfit. */
    lockedNote: 'קונים אותו בחנות, בתוך המשחק, עם מטבעות.',
    /** Screen-reader text after a locked card's name. */
    lockedLabel: (price: number): string => `בחנות, ${price} מטבעות`,
  },
  world: {
    title: 'בוחרים עולם',
    soon: 'בקרוב',
    locked: 'העולם הזה עוד בבנייה. בקרוב!',
  },
  hud: {
    lives: 'חיים',
    hp: 'כוח',
    coins: 'מטבעות',
    knockouts: 'ניצחונות',
    map: 'מפה של כל האי',
    /** The corner map's label when tapping it can teleport. */
    mapTeleport: 'מפה: לוחצים כדי לקפוץ',
    pause: 'הפסקה',
    shop: 'חנות',
    weapons: 'הנשקים שלי',
  },
  shop: {
    title: 'חנות',
    close: 'סוגרים',
    myCoins: 'המטבעות שלי',
    lifeSection: 'לבבות',
    lifeName: 'עוד לב',
    lifeFull: 'כבר יש לך 3 לבבות',
    weapons: 'נשקים',
    outfits: 'בגדים',
    owned: 'יש לך',
    missing: (amount: number): string => (amount === 1 ? 'חסר עוד מטבע' : `חסרים עוד ${amount} מטבעות`),
    waiting: 'רגע…',
    refused: 'זה לא הצליח. אפשר לנסות שוב.',
  },
  bigMap: {
    title: 'המפה',
    close: 'סוגרים',
    teleportHint: 'לוחצים על מקום במפה וקופצים לשם!',
    lookHint: 'מוצאים שיגור, ואז אפשר לקפוץ לכל מקום במפה.',
    me: 'אני',
    opponents: 'יריבים',
    coins: 'מטבעות',
    weapons: 'נשקים',
    teleport: 'שיגור',
  },
  knockedOut: {
    title: 'נפלת!',
    body: 'חוזרים עוד רגע…',
    /** The last life is gone: shown a moment before the game-over card. */
    lastTitle: 'נגמרו החיים!',
    lastBody: 'זה היה הלב האחרון.',
  },
  toasts: {
    knockout: (name: string): string => `ניצחת את ${name}!`,
    coins: (amount: number): string => (amount === 1 ? `${ltr('+1')} מטבע` : `${ltr(`+${amount}`)} מטבעות`),
    respawn: 'חזרת למשחק!',
    /** A weapon picked up from the ground. */
    weapon: (weaponName: string): string => `מצאת ${weaponName}!`,
    /** A weapon won from someone (beat them and you get their weapon). */
    weaponGained: (weaponName: string): string => `קיבלת ${weaponName}!`,
    teleport: 'מצאת שיגור!',
    teleportHint: 'לוחצים על המפה',
    teleported: 'הופ! הגעת!',
    teleportWait: 'השיגור עוד לא מוכן',
    seconds: (count: number): string => (count === 1 ? 'עוד שנייה' : `עוד ${count} שניות`),
    bought: (itemName: string): string => `קנית ${itemName}!`,
    boughtLife: 'קנית עוד לב!',
  },
  pause: {
    title: 'הפסקה',
    question: 'יוצאים מהמשחק?',
    note: 'אם יוצאים, המשחק הבא מתחיל מההתחלה.',
    stay: 'ממשיכים לשחק',
    leave: 'יוצאים',
  },
  controls: {
    joystick: 'ג׳ויסטיק: גוררים כדי ללכת',
    /** The attack button's label, with the weapon in hand. */
    attackWith: (weaponName: string): string => `להרביץ עם ${weaponName}`,
  },
  gameOver: {
    title: 'נגמרו החיים!',
    body: 'במשחק הבא מתחילים מחדש: בלי מטבעות ובלי נשקים.',
    keeps: 'השם, התמונה והבגד נשארים.',
    coins: 'מטבעות',
    knockouts: 'ניצחונות',
    home: 'חזרה הביתה',
  },
  rotate: {
    title: 'מסובבים את המסך',
    body: 'המשחק עובד כשהמסך לרוחב.',
  },
  errors: {
    noWebglTitle: 'אוי! המשחק לא נפתח',
    noWebglBody:
      'המכשיר או הדפדפן הזה לא מצליחים להציג את העולם בתלת־ממד. נסו דפדפן אחר (ספארי או כרום) או מכשיר אחר.',
    backHome: 'חזרה למסך הבית',
  },
} as const;
