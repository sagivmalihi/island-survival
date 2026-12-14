/**
 * Every piece of interface text the player sees, in one place. Hebrew, short, simple words
 * for an 8-year-old. Address the player in a neutral way where Hebrew allows (plural
 * "נסו", or no verb at all).
 *
 * Names of game content (weapons, outfits, worlds, NPC names) live next to their data in
 * src/sim/data/ as `nameHe`, because the sim and a future server need them too.
 */
export const STRINGS = {
  gameTitle: 'לשרוד באי',
  home: {
    nameLabel: 'איך קוראים לך?',
    namePlaceholder: 'השם שלי',
    start: 'התחל',
    nameMissing: 'קודם כותבים שם',
  },
  hud: {
    lives: 'חיים',
    coins: 'מטבעות',
  },
  controls: {
    joystick: 'ג׳ויסטיק: גוררים כדי ללכת',
    attack: 'להרביץ עם החרב',
  },
  gameOver: {
    title: 'נגמרו החיים!',
    body: 'מתחילים מחדש: בלי מטבעות ובלי נשקים.',
    coins: 'מטבעות שאספת',
    knockouts: 'כמה ניצחת',
    home: 'חזרה למסך הבית',
  },
  errors: {
    noWebglTitle: 'אוי! המשחק לא נפתח',
    noWebglBody:
      'המכשיר או הדפדפן הזה לא מצליחים להציג את העולם בתלת־ממד. נסו דפדפן אחר (ספארי או כרום) או מכשיר אחר.',
    backHome: 'חזרה למסך הבית',
  },
} as const;
