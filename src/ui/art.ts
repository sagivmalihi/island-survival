/**
 * Hand-drawn SVG art for the screens: outfit and world cards, icons, the default face.
 * Trusted static markup from this codebase, never user input, so it may go into innerHTML.
 *
 * Look-ups are keyed by OutfitId / WorldId, so adding an outfit or a world fails typecheck
 * until it has a drawing here.
 */
import type { OutfitId, WeaponId, WorldId } from '../sim';

const SKIN = '#f6c9a1';
const SKIN_LINE = '#c98f62';
const INK = '#2b3a4a';

/** Eyes and a smile, centred on (cx, cy). */
function face(cx: number, cy: number): string {
  return `<circle cx="${cx - 5}" cy="${cy - 1}" r="2.2" fill="${INK}"/><circle cx="${cx + 5}" cy="${cy - 1}" r="2.2" fill="${INK}"/><path d="M${cx - 4} ${cy + 5} Q ${cx} ${cy + 8.5} ${cx + 4} ${cy + 5}" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
}

function svg(viewBox: string, body: string, className = ''): string {
  const cls = className === '' ? '' : ` class="${className}"`;
  return `<svg${cls} xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" aria-hidden="true">${body}</svg>`;
}

const DRESS = svg(
  '0 0 120 120',
  `<path d="M44 30 C 40 12, 80 12, 76 30 L 80 52 L 70 46 L 50 46 L 40 52 Z" fill="#8a4b2a"/>
  <rect x="53" y="40" width="14" height="10" fill="${SKIN}"/>
  <path d="M42 56 L 30 80" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M78 56 L 90 80" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M50 96 L 50 110 M70 96 L 70 110" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <ellipse cx="48" cy="111" rx="7" ry="4" fill="#d6336c"/><ellipse cx="72" cy="111" rx="7" ry="4" fill="#d6336c"/>
  <path d="M46 48 L 74 48 L 78 64 L 92 98 L 28 98 L 42 64 Z" fill="#ff6fa8" stroke="#d6336c" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M42 66 L 78 66" stroke="#ffd1e3" stroke-width="5"/>
  <circle cx="50" cy="84" r="3" fill="#ffd1e3"/><circle cx="68" cy="88" r="3" fill="#ffd1e3"/><circle cx="60" cy="76" r="3" fill="#ffd1e3"/>
  <circle cx="60" cy="28" r="15" fill="${SKIN}" stroke="${SKIN_LINE}" stroke-width="1.5"/>
  <path d="M45 26 C 46 12, 74 12, 75 26 C 68 20, 54 20, 45 26 Z" fill="#8a4b2a"/>
  ${face(60, 29)}`,
);

const PANTS_SHIRT = svg(
  '0 0 120 120',
  `<path d="M44 52 L 30 78" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M76 52 L 90 78" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M46 74 L 74 74 L 74 106 L 62 106 L 60 84 L 58 106 L 46 106 Z" fill="#2f5fa8" stroke="#1d3f75" stroke-width="2.5" stroke-linejoin="round"/>
  <ellipse cx="51" cy="109" rx="8" ry="4" fill="${INK}"/><ellipse cx="69" cy="109" rx="8" ry="4" fill="${INK}"/>
  <path d="M44 46 L 76 46 L 86 58 L 79 64 L 75 60 L 75 76 L 45 76 L 45 60 L 41 64 L 34 58 Z" fill="#3fbf7f" stroke="#23885a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M54 46 L 60 54 L 66 46" stroke="#23885a" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
  <rect x="53" y="38" width="14" height="9" fill="${SKIN}"/>
  <circle cx="60" cy="28" r="15" fill="${SKIN}" stroke="${SKIN_LINE}" stroke-width="1.5"/>
  <path d="M45 26 C 46 11, 74 11, 75 26 C 66 18, 56 22, 45 26 Z" fill="#3b2a1a"/>
  ${face(60, 29)}`,
);

const KNIGHT = svg(
  '0 0 120 120',
  `<path d="M60 8 C 66 2, 76 4, 78 10 C 72 8, 66 10, 62 14 Z" fill="#e8453c"/>
  <path d="M44 50 L 32 76" stroke="#9aa7b4" stroke-width="8" stroke-linecap="round"/>
  <path d="M76 50 L 88 74" stroke="#9aa7b4" stroke-width="8" stroke-linecap="round"/>
  <path d="M90 74 L 90 30" stroke="#dfe6ee" stroke-width="5" stroke-linecap="round"/>
  <path d="M82 70 L 98 70" stroke="#8a5a2b" stroke-width="5" stroke-linecap="round"/>
  <rect x="47" y="76" width="11" height="30" rx="4" fill="#8996a3"/><rect x="62" y="76" width="11" height="30" rx="4" fill="#8996a3"/>
  <ellipse cx="52" cy="108" rx="8" ry="4" fill="#5d6873"/><ellipse cx="68" cy="108" rx="8" ry="4" fill="#5d6873"/>
  <path d="M44 46 L 76 46 L 78 80 L 42 80 Z" fill="#b8c4d0" stroke="#6b7884" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M60 50 L 60 76 M50 62 L 70 62" stroke="#6b7884" stroke-width="2"/>
  <path d="M24 56 L 44 56 L 44 74 C 44 84, 34 90, 34 90 C 34 90, 24 84, 24 74 Z" fill="#2f6fd0" stroke="#1d4a8f" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M34 60 L 34 84 M27 68 L 41 68" stroke="#ffd23f" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M43 40 C 41 14, 79 14, 77 40 Z" fill="#c9d3dd" stroke="#6b7884" stroke-width="2.5" stroke-linejoin="round"/>
  <rect x="47" y="26" width="26" height="6" rx="3" fill="${INK}"/>
  <path d="M60 14 L 60 40" stroke="#6b7884" stroke-width="2"/>`,
);

const WOLF = svg(
  '0 0 120 120',
  `<path d="M26 54 L 30 14 L 52 36 Z" fill="#7d8794" stroke="#4f5964" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M94 54 L 90 14 L 68 36 Z" fill="#7d8794" stroke="#4f5964" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M32 46 L 34 24 L 46 37 Z M88 46 L 86 24 L 74 37 Z" fill="#f2b8c6"/>
  <path d="M60 30 C 86 30, 98 48, 94 68 C 90 86, 76 100, 60 104 C 44 100, 30 86, 26 68 C 22 48, 34 30, 60 30 Z" fill="#8f99a6" stroke="#4f5964" stroke-width="2.5"/>
  <path d="M60 58 C 74 58, 82 70, 80 82 C 78 94, 68 102, 60 104 C 52 102, 42 94, 40 82 C 38 70, 46 58, 60 58 Z" fill="#e9edf1"/>
  <path d="M38 66 L 30 78 M82 66 L 90 78" stroke="#e9edf1" stroke-width="4" stroke-linecap="round"/>
  <ellipse cx="46" cy="56" rx="5" ry="6" fill="#ffd23f" stroke="${INK}" stroke-width="2"/><circle cx="46" cy="57" r="2.4" fill="${INK}"/>
  <ellipse cx="74" cy="56" rx="5" ry="6" fill="#ffd23f" stroke="${INK}" stroke-width="2"/><circle cx="74" cy="57" r="2.4" fill="${INK}"/>
  <ellipse cx="60" cy="76" rx="7" ry="5" fill="${INK}"/>
  <path d="M60 81 L 60 88 M52 90 Q 60 96 68 90" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
);

const CAT = svg(
  '0 0 120 120',
  `<path d="M24 60 L 28 18 L 54 38 Z" fill="#f29a38" stroke="#b86514" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M96 60 L 92 18 L 66 38 Z" fill="#f29a38" stroke="#b86514" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M31 48 L 33 28 L 47 39 Z M89 48 L 87 28 L 73 39 Z" fill="#ffc2cf"/>
  <ellipse cx="60" cy="68" rx="38" ry="34" fill="#f6a845" stroke="#b86514" stroke-width="2.5"/>
  <path d="M60 36 L 60 46 M50 38 L 52 47 M70 38 L 68 47" stroke="#c9741f" stroke-width="3.5" stroke-linecap="round"/>
  <ellipse cx="60" cy="84" rx="16" ry="12" fill="#fff3e0"/>
  <ellipse cx="46" cy="64" rx="6" ry="7.5" fill="#7ed957" stroke="${INK}" stroke-width="2"/><ellipse cx="46" cy="65" rx="2" ry="5" fill="${INK}"/>
  <ellipse cx="74" cy="64" rx="6" ry="7.5" fill="#7ed957" stroke="${INK}" stroke-width="2"/><ellipse cx="74" cy="65" rx="2" ry="5" fill="${INK}"/>
  <path d="M55 76 L 65 76 L 60 82 Z" fill="#ff7aa2" stroke="#c94f74" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M60 82 Q 56 90 50 87 M60 82 Q 64 90 70 87" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>
  <path d="M40 80 L 16 76 M40 85 L 17 88 M80 80 L 104 76 M80 85 L 103 88" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`,
);

const DRAGON = svg(
  '0 0 120 120',
  `<path d="M14 40 L 34 52 L 26 66 Z M106 40 L 86 52 L 94 66 Z" fill="#9b6bd6" stroke="#5f3c94" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M40 34 L 34 8 L 52 28 Z M80 34 L 86 8 L 68 28 Z" fill="#ffd23f" stroke="#c99400" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M60 24 C 88 24, 98 46, 94 64 C 90 80, 78 86, 60 86 C 42 86, 30 80, 26 64 C 22 46, 32 24, 60 24 Z" fill="#4cc36b" stroke="#2a8545" stroke-width="2.5"/>
  <path d="M60 14 L 64 24 L 56 24 Z" fill="#ff8a1f" stroke="#c4600a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M38 70 C 38 62, 82 62, 82 70 C 84 90, 74 104, 60 104 C 46 104, 36 90, 38 70 Z" fill="#7fdc8f" stroke="#2a8545" stroke-width="2.5"/>
  <ellipse cx="52" cy="76" rx="3" ry="2.4" fill="#2a8545"/><ellipse cx="68" cy="76" rx="3" ry="2.4" fill="#2a8545"/>
  <path d="M48 92 Q 60 99 72 92" stroke="#2a8545" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  <path d="M52 94 L 54 99 L 56 95 M64 95 L 66 99 L 68 94" fill="#ffffff" stroke="#2a8545" stroke-width="1.2" stroke-linejoin="round"/>
  <circle cx="45" cy="50" r="8" fill="#ffffff" stroke="${INK}" stroke-width="2"/><circle cx="46" cy="51" r="4" fill="${INK}"/><circle cx="47.5" cy="49" r="1.4" fill="#ffffff"/>
  <circle cx="75" cy="50" r="8" fill="#ffffff" stroke="${INK}" stroke-width="2"/><circle cx="74" cy="51" r="4" fill="${INK}"/><circle cx="75.5" cy="49" r="1.4" fill="#ffffff"/>`,
);

const UNICORN = svg(
  '0 0 120 120',
  `<path d="M60 30 L 66 2 L 72 32 Z" fill="#ffd23f" stroke="#c99400" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M62 22 L 70 19 M61 14 L 68 11" stroke="#c99400" stroke-width="2" stroke-linecap="round"/>
  <path d="M40 34 L 42 16 L 54 30 Z M92 36 L 92 18 L 80 30 Z" fill="#ffffff" stroke="#9a8fb0" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M38 40 C 20 46, 18 70, 24 88 C 28 76, 30 66, 36 58 Z" fill="#ff6fa8"/>
  <path d="M40 34 C 26 34, 20 52, 22 66 C 28 54, 34 46, 44 40 Z" fill="#8fd3ff"/>
  <path d="M46 30 C 34 26, 28 34, 30 44 C 36 36, 42 34, 50 34 Z" fill="#ffd23f"/>
  <path d="M66 28 C 90 28, 100 46, 98 66 C 96 84, 86 98, 74 104 C 64 108, 50 108, 44 100 C 38 92, 40 76, 46 62 C 50 46, 52 28, 66 28 Z" fill="#ffffff" stroke="#9a8fb0" stroke-width="2.5"/>
  <ellipse cx="66" cy="96" rx="20" ry="12" fill="#ffe3f0"/>
  <ellipse cx="58" cy="94" rx="2.5" ry="3.5" fill="#c97aa0"/><ellipse cx="74" cy="94" rx="2.5" ry="3.5" fill="#c97aa0"/>
  <path d="M54 58 Q 60 52 66 58" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M74 58 Q 80 52 86 58" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="52" cy="70" r="5" fill="#ffc2dc" opacity="0.8"/><circle cx="90" cy="70" r="5" fill="#ffc2dc" opacity="0.8"/>`,
);

const PRINCESS = svg(
  '0 0 120 120',
  `<path d="M42 30 C 36 50, 34 66, 38 78 L 82 78 C 86 66, 84 50, 78 30 Z" fill="#ffd23f" stroke="#d9a400" stroke-width="2"/>
  <path d="M44 54 L 32 76" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M76 54 L 88 76" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M60 46 L 70 50 L 72 64 L 96 108 L 24 108 L 48 64 L 50 50 Z" fill="#c98bff" stroke="#8a4fd6" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M30 100 Q 42 94 52 100 Q 62 94 72 100 Q 82 94 92 100" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M48 64 L 72 64" stroke="#ffd23f" stroke-width="4" stroke-linecap="round"/>
  <path d="M50 48 C 50 44, 70 44, 70 48 L 70 56 L 50 56 Z" fill="#e2b8ff" stroke="#8a4fd6" stroke-width="2"/>
  <circle cx="44" cy="80" r="3" fill="#ffffff"/><circle cx="60" cy="86" r="3" fill="#ffffff"/><circle cx="76" cy="80" r="3" fill="#ffffff"/><circle cx="52" cy="96" r="2.5" fill="#ffffff"/><circle cx="68" cy="96" r="2.5" fill="#ffffff"/>
  <rect x="54" y="38" width="12" height="9" fill="${SKIN}"/>
  <circle cx="60" cy="28" r="14" fill="${SKIN}" stroke="${SKIN_LINE}" stroke-width="1.5"/>
  <path d="M46 28 C 44 12, 76 12, 74 28 C 70 20, 50 20, 46 28 Z" fill="#ffd23f" stroke="#d9a400" stroke-width="1.5"/>
  <path d="M47 14 L 50 4 L 55 11 L 60 2 L 65 11 L 70 4 L 73 14 Z" fill="#ffd23f" stroke="#c99400" stroke-width="2" stroke-linejoin="round"/>
  <circle cx="60" cy="10" r="2.4" fill="#ff4d8a"/><circle cx="51" cy="11" r="1.8" fill="#36c2ff"/><circle cx="69" cy="11" r="1.8" fill="#36c2ff"/>
  <circle cx="51" cy="33" r="2.6" fill="#ffb3c8" opacity="0.8"/><circle cx="69" cy="33" r="2.6" fill="#ffb3c8" opacity="0.8"/>
  ${face(60, 29)}`,
);

const PIRATE = svg(
  '0 0 120 120',
  `<path d="M44 52 L 32 76" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M76 52 L 90 70" stroke="${SKIN}" stroke-width="7" stroke-linecap="round"/>
  <path d="M92 70 L 104 46" stroke="#dfe6ee" stroke-width="4.5" stroke-linecap="round"/><path d="M86 66 L 96 74" stroke="#ffd23f" stroke-width="5" stroke-linecap="round"/>
  <path d="M46 76 L 74 76 L 74 98 L 62 98 L 60 84 L 58 98 L 46 98 Z" fill="#2b3a4a" stroke="#18222c" stroke-width="2.5" stroke-linejoin="round"/>
  <rect x="44" y="96" width="14" height="12" rx="3" fill="#7a4a24"/><rect x="62" y="96" width="14" height="12" rx="3" fill="#7a4a24"/>
  <path d="M44 46 L 76 46 L 84 58 L 78 62 L 75 58 L 75 78 L 45 78 L 45 58 L 42 62 L 36 58 Z" fill="#ffffff" stroke="#c23a3a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M46 54 L 74 54 M45 62 L 75 62 M45 70 L 75 70" stroke="#e8453c" stroke-width="4"/>
  <path d="M44 74 L 76 74" stroke="#8a5a2b" stroke-width="5"/><rect x="56" y="71" width="8" height="7" rx="1.5" fill="#ffd23f"/>
  <rect x="54" y="38" width="12" height="9" fill="${SKIN}"/>
  <circle cx="60" cy="29" r="14" fill="${SKIN}" stroke="${SKIN_LINE}" stroke-width="1.5"/>
  <path d="M30 22 C 40 6, 80 6, 90 22 C 80 18, 70 20, 60 20 C 50 20, 40 18, 30 22 Z" fill="#2b2b33" stroke="#111118" stroke-width="2" stroke-linejoin="round"/>
  <path d="M34 20 C 44 16, 76 16, 86 20" stroke="#ffd23f" stroke-width="2.2" fill="none"/>
  <circle cx="60" cy="12" r="3.2" fill="#ffffff"/>
  <path d="M46 24 L 74 32" stroke="${INK}" stroke-width="1.8"/>
  <ellipse cx="55" cy="28" rx="4.2" ry="3.6" fill="${INK}"/>
  <circle cx="65" cy="28" r="2.2" fill="${INK}"/>
  <path d="M55 35 Q 60 39 65 35" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>
  <path d="M50 36 Q 60 46 70 36" stroke="#8a4b2a" stroke-width="2.5" fill="none" stroke-linecap="round" opacity="0.5"/>`,
);

const NINJA = svg(
  '0 0 120 120',
  `<path d="M70 22 C 82 18, 92 24, 98 18 M70 26 C 84 26, 90 34, 98 30" stroke="#e8453c" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M44 52 L 30 72" stroke="#2b3550" stroke-width="8" stroke-linecap="round"/>
  <path d="M76 52 L 90 72" stroke="#2b3550" stroke-width="8" stroke-linecap="round"/>
  <circle cx="30" cy="74" r="4.5" fill="${SKIN}"/><circle cx="90" cy="74" r="4.5" fill="${SKIN}"/>
  <path d="M46 76 L 74 76 L 76 106 L 63 106 L 60 86 L 57 106 L 44 106 Z" fill="#2b3550" stroke="#151a2a" stroke-width="2.5" stroke-linejoin="round"/>
  <ellipse cx="50" cy="108" rx="7" ry="3.5" fill="#151a2a"/><ellipse cx="70" cy="108" rx="7" ry="3.5" fill="#151a2a"/>
  <path d="M44 44 L 76 44 L 78 80 L 42 80 Z" fill="#35406a" stroke="#151a2a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M50 44 L 66 62 M70 44 L 54 62" stroke="#151a2a" stroke-width="2" opacity="0.6"/>
  <rect x="42" y="66" width="36" height="7" rx="2" fill="#e8453c"/>
  <path d="M94 88 L 98 96 L 106 92 L 100 100 L 106 106 L 98 104 L 94 112 L 92 104 L 84 104 L 90 98 L 86 90 L 94 94 Z" fill="#c9d3dd" stroke="#6b7884" stroke-width="1.5" stroke-linejoin="round"/>
  <circle cx="60" cy="28" r="16" fill="#35406a" stroke="#151a2a" stroke-width="2"/>
  <rect x="45" y="22" width="30" height="11" rx="5.5" fill="${SKIN}"/>
  <path d="M44 20 L 76 20" stroke="#e8453c" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M50 27 L 56 28.5 M70 27 L 64 28.5" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>
  <ellipse cx="53.5" cy="29" rx="2.4" ry="2.2" fill="${INK}"/><ellipse cx="66.5" cy="29" rx="2.4" ry="2.2" fill="${INK}"/>`,
);

const ASTRONAUT = svg(
  '0 0 120 120',
  `<rect x="36" y="44" width="48" height="36" rx="10" fill="#b8c4d0" stroke="#6b7884" stroke-width="2.5"/>
  <path d="M44 52 L 30 74" stroke="#f4f7fb" stroke-width="11" stroke-linecap="round"/>
  <path d="M76 52 L 90 74" stroke="#f4f7fb" stroke-width="11" stroke-linecap="round"/>
  <circle cx="29" cy="76" r="6" fill="#ff8a1f"/><circle cx="91" cy="76" r="6" fill="#ff8a1f"/>
  <rect x="45" y="78" width="13" height="26" rx="5" fill="#f4f7fb" stroke="#9aa7b4" stroke-width="2"/><rect x="62" y="78" width="13" height="26" rx="5" fill="#f4f7fb" stroke="#9aa7b4" stroke-width="2"/>
  <rect x="43" y="100" width="17" height="9" rx="4" fill="#5d6873"/><rect x="60" y="100" width="17" height="9" rx="4" fill="#5d6873"/>
  <path d="M44 44 L 76 44 L 78 82 L 42 82 Z" fill="#f4f7fb" stroke="#9aa7b4" stroke-width="2.5" stroke-linejoin="round"/>
  <rect x="52" y="54" width="16" height="12" rx="3" fill="#2f6fd0"/>
  <circle cx="56" cy="60" r="2" fill="#ff4d5e"/><circle cx="62" cy="60" r="2" fill="#ffd23f"/><rect x="55" y="70" width="10" height="4" rx="2" fill="#ff8a1f"/>
  <circle cx="60" cy="27" r="20" fill="#f4f7fb" stroke="#9aa7b4" stroke-width="2.5"/>
  <rect x="45" y="16" width="30" height="22" rx="11" fill="#3a7bd5"/>
  <circle cx="54" cy="27" r="9" fill="${SKIN}" opacity="0.92"/>
  <circle cx="51.5" cy="26" r="1.6" fill="${INK}"/><circle cx="57.5" cy="26" r="1.6" fill="${INK}"/>
  <path d="M51 30 Q 54.5 33 58 30" stroke="${INK}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
  <path d="M64 20 Q 71 22 72 30" stroke="#ffffff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.85"/>
  <circle cx="60" cy="6" r="3" fill="#ff4d5e"/><path d="M60 9 L 60 7" stroke="#9aa7b4" stroke-width="2"/>`,
);

const SUPERHERO = svg(
  '0 0 120 120',
  `<path d="M46 44 L 74 44 L 92 104 L 28 104 Z" fill="#e8453c" stroke="#a8242a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M44 50 L 28 36" stroke="#2f6fd0" stroke-width="8" stroke-linecap="round"/>
  <path d="M76 50 L 92 36" stroke="#2f6fd0" stroke-width="8" stroke-linecap="round"/>
  <circle cx="27" cy="34" r="5.5" fill="#e8453c"/><circle cx="93" cy="34" r="5.5" fill="#e8453c"/>
  <path d="M46 78 L 74 78 L 74 100 L 62 100 L 60 86 L 58 100 L 46 100 Z" fill="#2f6fd0" stroke="#1d4a8f" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M45 96 L 59 96 L 59 108 L 43 108 Z M61 96 L 75 96 L 77 108 L 61 108 Z" fill="#e8453c" stroke="#a8242a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M44 44 L 76 44 L 76 80 L 44 80 Z" fill="#3a7bd5" stroke="#1d4a8f" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M44 74 L 76 74" stroke="#ffd23f" stroke-width="5"/>
  <path d="M60 50 L 63 57 L 70.5 57.5 L 64.8 62.3 L 66.7 69.6 L 60 65.6 L 53.3 69.6 L 55.2 62.3 L 49.5 57.5 L 57 57 Z" fill="#ffd23f" stroke="#c99400" stroke-width="1.5" stroke-linejoin="round"/>
  <rect x="54" y="37" width="12" height="9" fill="${SKIN}"/>
  <circle cx="60" cy="27" r="14" fill="${SKIN}" stroke="${SKIN_LINE}" stroke-width="1.5"/>
  <path d="M46 25 C 46 10, 74 10, 74 25 C 68 16, 52 16, 46 25 Z" fill="#2b2b33"/>
  <path d="M46 24 C 52 21, 68 21, 74 24 L 73 31 C 68 33, 63 31, 60 29 C 57 31, 52 33, 47 31 Z" fill="#e8453c" stroke="#a8242a" stroke-width="1.5" stroke-linejoin="round"/>
  <ellipse cx="54" cy="27.5" rx="2.6" ry="2.2" fill="#ffffff"/><ellipse cx="66" cy="27.5" rx="2.6" ry="2.2" fill="#ffffff"/>
  <circle cx="54" cy="27.6" r="1.4" fill="${INK}"/><circle cx="66" cy="27.6" r="1.4" fill="${INK}"/>
  <path d="M55 35 Q 60 39 65 35" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
);

const BUNNY = svg(
  '0 0 120 120',
  `<path d="M40 50 C 28 30, 30 4, 42 4 C 54 4, 54 30, 50 48 Z" fill="#ffffff" stroke="#b9a7b4" stroke-width="2.5"/>
  <path d="M80 50 C 92 30, 90 4, 78 4 C 66 4, 66 30, 70 48 Z" fill="#ffffff" stroke="#b9a7b4" stroke-width="2.5"/>
  <path d="M42 44 C 36 30, 37 12, 42 11 C 48 12, 48 30, 46 44 Z M78 44 C 84 30, 83 12, 78 11 C 72 12, 72 30, 74 44 Z" fill="#ffb3c8"/>
  <ellipse cx="60" cy="72" rx="36" ry="32" fill="#ffffff" stroke="#b9a7b4" stroke-width="2.5"/>
  <circle cx="38" cy="80" r="7" fill="#ffc2dc" opacity="0.8"/><circle cx="82" cy="80" r="7" fill="#ffc2dc" opacity="0.8"/>
  <circle cx="47" cy="66" r="5.5" fill="${INK}"/><circle cx="73" cy="66" r="5.5" fill="${INK}"/>
  <circle cx="48.8" cy="64" r="1.8" fill="#ffffff"/><circle cx="74.8" cy="64" r="1.8" fill="#ffffff"/>
  <path d="M55 76 L 65 76 L 60 81 Z" fill="#ff7aa2" stroke="#c94f74" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M60 81 L 60 85 M52 86 Q 56 90 60 85 Q 64 90 68 86" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>
  <rect x="55.5" y="86" width="9" height="8" rx="1.5" fill="#ffffff" stroke="${INK}" stroke-width="1.5"/>
  <path d="M60 86 L 60 94" stroke="${INK}" stroke-width="1.2"/>
  <path d="M42 80 L 24 77 M42 85 L 25 88 M78 80 L 96 77 M78 85 L 95 88" stroke="#b9a7b4" stroke-width="1.8" stroke-linecap="round"/>`,
);

const PANDA = svg(
  '0 0 120 120',
  `<circle cx="30" cy="36" r="14" fill="#2b2b33"/><circle cx="90" cy="36" r="14" fill="#2b2b33"/>
  <circle cx="30" cy="36" r="6" fill="#5a5a66"/><circle cx="90" cy="36" r="6" fill="#5a5a66"/>
  <ellipse cx="60" cy="66" rx="40" ry="36" fill="#ffffff" stroke="#9a9aa6" stroke-width="2.5"/>
  <ellipse cx="44" cy="62" rx="10" ry="13" fill="#2b2b33" transform="rotate(-30 44 62)"/>
  <ellipse cx="76" cy="62" rx="10" ry="13" fill="#2b2b33" transform="rotate(30 76 62)"/>
  <circle cx="45" cy="61" r="4.5" fill="#ffffff"/><circle cx="75" cy="61" r="4.5" fill="#ffffff"/>
  <circle cx="46" cy="61" r="2.6" fill="${INK}"/><circle cx="74" cy="61" r="2.6" fill="${INK}"/>
  <ellipse cx="60" cy="82" rx="14" ry="11" fill="#f3f3f6"/>
  <ellipse cx="60" cy="77" rx="6.5" ry="4.5" fill="#2b2b33"/>
  <path d="M60 81 L 60 86 M53 88 Q 60 94 67 88" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
  <circle cx="36" cy="80" r="5.5" fill="#ffc2dc" opacity="0.7"/><circle cx="84" cy="80" r="5.5" fill="#ffc2dc" opacity="0.7"/>`,
);

const FOX = svg(
  '0 0 120 120',
  `<path d="M22 58 L 24 12 L 52 36 Z" fill="#f06a1d" stroke="#a8430a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M98 58 L 96 12 L 68 36 Z" fill="#f06a1d" stroke="#a8430a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M24 12 L 32 22 L 25 26 Z M96 12 L 88 22 L 95 26 Z" fill="#2b2b33"/>
  <path d="M30 48 L 30 28 L 44 38 Z M90 48 L 90 28 L 76 38 Z" fill="#fff0e0"/>
  <path d="M60 30 C 88 30, 102 46, 100 62 L 60 106 L 20 62 C 18 46, 32 30, 60 30 Z" fill="#f47b2a" stroke="#a8430a" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M22 64 C 34 66, 46 72, 60 106 C 74 72, 86 66, 98 64 L 60 106 Z" fill="#ffffff"/>
  <path d="M20 62 C 34 64, 48 74, 60 106 C 72 74, 86 64, 100 62" stroke="#a8430a" stroke-width="2" fill="none" stroke-linejoin="round"/>
  <ellipse cx="45" cy="58" rx="5" ry="6" fill="#ffb02e" stroke="${INK}" stroke-width="2"/><ellipse cx="45" cy="59" rx="1.8" ry="4" fill="${INK}"/>
  <ellipse cx="75" cy="58" rx="5" ry="6" fill="#ffb02e" stroke="${INK}" stroke-width="2"/><ellipse cx="75" cy="59" rx="1.8" ry="4" fill="${INK}"/>
  <ellipse cx="60" cy="96" rx="6" ry="4.5" fill="${INK}"/>
  <path d="M50 86 Q 55 90 60 88 Q 65 90 70 86" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
);

const PENGUIN = svg(
  '0 0 120 120',
  `<ellipse cx="60" cy="64" rx="40" ry="40" fill="#2b3346" stroke="#151a26" stroke-width="2.5"/>
  <path d="M60 46 C 52 34, 30 38, 30 60 C 30 82, 46 96, 60 98 C 74 96, 90 82, 90 60 C 90 38, 68 34, 60 46 Z" fill="#ffffff"/>
  <circle cx="47" cy="58" r="6" fill="${INK}"/><circle cx="73" cy="58" r="6" fill="${INK}"/>
  <circle cx="49" cy="56" r="2" fill="#ffffff"/><circle cx="75" cy="56" r="2" fill="#ffffff"/>
  <path d="M48 70 Q 60 64 72 70 Q 66 82 60 84 Q 54 82 48 70 Z" fill="#ff9a1f" stroke="#c9690a" stroke-width="2" stroke-linejoin="round"/>
  <path d="M50 71 Q 60 75 70 71" stroke="#c9690a" stroke-width="1.8" fill="none"/>
  <circle cx="38" cy="74" r="6" fill="#ffb3c8" opacity="0.75"/><circle cx="82" cy="74" r="6" fill="#ffb3c8" opacity="0.75"/>
  <path d="M60 24 C 56 16, 60 10, 66 12 C 62 14, 62 20, 64 24 Z" fill="#2b3346"/>`,
);

const LION = svg(
  '0 0 120 120',
  `<path d="M60 8 L 70 18 L 84 12 L 88 26 L 102 28 L 98 42 L 110 52 L 100 62 L 108 76 L 94 80 L 94 94 L 80 92 L 72 104 L 60 96 L 48 104 L 40 92 L 26 94 L 26 80 L 12 76 L 20 62 L 10 52 L 22 42 L 18 28 L 32 26 L 36 12 L 50 18 Z" fill="#c9661f" stroke="#8a4210" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="38" cy="36" r="8" fill="#f2b23a" stroke="#8a4210" stroke-width="2"/><circle cx="82" cy="36" r="8" fill="#f2b23a" stroke="#8a4210" stroke-width="2"/>
  <circle cx="38" cy="36" r="3.5" fill="#d98a2b"/><circle cx="82" cy="36" r="3.5" fill="#d98a2b"/>
  <ellipse cx="60" cy="60" rx="30" ry="29" fill="#f6c24a" stroke="#b9781a" stroke-width="2.5"/>
  <ellipse cx="60" cy="74" rx="15" ry="11" fill="#fff0c8"/>
  <circle cx="49" cy="55" r="4.5" fill="${INK}"/><circle cx="71" cy="55" r="4.5" fill="${INK}"/>
  <circle cx="50.5" cy="53.5" r="1.5" fill="#ffffff"/><circle cx="72.5" cy="53.5" r="1.5" fill="#ffffff"/>
  <path d="M54 66 L 66 66 L 60 72 Z" fill="#8a4210" stroke="#5e2c08" stroke-width="1.5" stroke-linejoin="round"/>
  <path d="M60 72 L 60 76 M53 78 Q 56.5 82 60 76 Q 63.5 82 67 78" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>
  <path d="M46 72 L 30 70 M46 76 L 31 79 M74 72 L 90 70 M74 76 L 89 79" stroke="#8a4210" stroke-width="1.6" stroke-linecap="round"/>`,
);

export const OUTFIT_ART: Record<OutfitId, string> = {
  dress: DRESS,
  pantsShirt: PANTS_SHIRT,
  knight: KNIGHT,
  wolf: WOLF,
  cat: CAT,
  dragon: DRAGON,
  unicorn: UNICORN,
  princess: PRINCESS,
  pirate: PIRATE,
  ninja: NINJA,
  astronaut: ASTRONAUT,
  superhero: SUPERHERO,
  bunny: BUNNY,
  panda: PANDA,
  fox: FOX,
  penguin: PENGUIN,
  lion: LION,
};

/**
 * One icon per weapon, for the attack button, the weapon bar and the shop. Drawn in a
 * 64x64 box, pointing up and to the right, bold enough to read at 36 px.
 */
export const WEAPON_ICONS: Record<WeaponId, string> = {
  sword: svg(
    '0 0 64 64',
    `<path d="M50 6 L58 6 L58 14 L30 42 L22 34 Z" fill="#eef3f8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M16 34 L30 48" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/>
    <path d="M22 42 L10 54" stroke="#8a5a2b" stroke-width="7" stroke-linecap="round"/>
    <circle cx="9" cy="55" r="5" fill="#f5c542" stroke="${INK}" stroke-width="2"/>`,
  ),
  hammer: svg(
    '0 0 64 64',
    `<path d="M14 54 L 36 30" stroke="#8a5a2b" stroke-width="8" stroke-linecap="round"/>
    <path d="M14 54 L 36 30" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" opacity="0.25"/>
    <g transform="rotate(-45 40 24)"><rect x="24" y="14" width="32" height="20" rx="5" fill="#9aa7b4" stroke="${INK}" stroke-width="3"/>
    <rect x="24" y="14" width="8" height="20" rx="3" fill="#c9d3dd"/><rect x="48" y="14" width="8" height="20" rx="3" fill="#c9d3dd"/></g>
    <circle cx="12" cy="56" r="4.5" fill="#f5c542" stroke="${INK}" stroke-width="2"/>`,
  ),
  bow: svg(
    '0 0 64 64',
    `<path d="M14 8 C 44 8, 58 22, 56 50" stroke="#a0612b" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M14 8 C 44 8, 58 22, 56 50" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.35"/>
    <path d="M14 8 L 56 50" stroke="#eef3f8" stroke-width="2"/>
    <path d="M10 54 L 44 20" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M50 14 L 38 18 L 46 26 Z" fill="#c9d3dd" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M10 54 L 8 46 L 14 50 Z M10 54 L 18 56 L 14 50 Z" fill="#ff4d5e" stroke="#b8243a" stroke-width="1.5" stroke-linejoin="round"/>`,
  ),
  wand: svg(
    '0 0 64 64',
    `<path d="M12 54 L 38 28" stroke="#7a3fc2" stroke-width="7" stroke-linecap="round"/>
    <path d="M12 54 L 18 48" stroke="#ffd23f" stroke-width="7" stroke-linecap="round"/>
    <path d="M44 6 L 48 16 L 58 17 L 50 24 L 53 34 L 44 28 L 35 34 L 38 24 L 30 17 L 40 16 Z" fill="#ffd23f" stroke="#c99400" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M18 18 L 18 26 M14 22 L 22 22" stroke="#ff6fa8" stroke-width="3" stroke-linecap="round"/>
    <path d="M54 44 L 54 50 M51 47 L 57 47" stroke="#36c2ff" stroke-width="3" stroke-linecap="round"/>
    <circle cx="28" cy="12" r="2.5" fill="#36c2ff"/>`,
  ),
  rifle: svg(
    '0 0 64 64',
    `<path d="M22 36 L 18 54 L 28 56 L 32 40 Z" fill="#ff8a1f" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="6" y="20" width="44" height="18" rx="9" fill="#36c2a8" stroke="${INK}" stroke-width="3"/>
    <rect x="12" y="25" width="20" height="8" rx="4" fill="#9ff0de"/>
    <path d="M14 20 L 18 12 L 26 12 L 26 20" fill="#ff6fa8" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="48" y="23" width="8" height="12" rx="2" fill="#ffd23f" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="58" cy="29" r="4.5" fill="#ff4d5e" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="40" cy="29" r="3" fill="#ffd23f"/>`,
  ),
  bazooka: svg(
    '0 0 64 64',
    `<path d="M26 38 L 24 52 L 32 52 L 34 38 Z" fill="#5b6b2e" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <rect x="4" y="22" width="44" height="16" rx="4" fill="#6f8a3a" stroke="${INK}" stroke-width="3"/>
    <rect x="4" y="22" width="7" height="16" rx="2" fill="#4c5f24"/>
    <rect x="22" y="14" width="10" height="8" rx="2" fill="#4c5f24" stroke="${INK}" stroke-width="2"/>
    <path d="M48 24 L 54 24 C 58 24, 62 27, 62 30 C 62 33, 58 36, 54 36 L 48 36 Z" fill="#ff4d5e" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M16 26 L 16 34 M36 26 L 36 34" stroke="#ffd23f" stroke-width="3"/>`,
  ),
};

const NATURE = svg(
  '0 0 240 150',
  `<defs><linearGradient id="sky-n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#dff4ff"/></linearGradient></defs>
  <rect width="240" height="150" fill="url(#sky-n)"/>
  <circle cx="196" cy="30" r="16" fill="#ffd84a"/>
  <ellipse cx="60" cy="122" rx="110" ry="44" fill="#6cc04a"/>
  <ellipse cx="190" cy="128" rx="100" ry="40" fill="#5bb13d"/>
  <rect y="118" width="240" height="32" fill="#5bb13d"/>
  <path d="M0 140 Q 120 128 240 142 L 240 150 L 0 150 Z" fill="#b98a55"/>
  <rect x="44" y="70" width="8" height="42" rx="3" fill="#8a5a2b"/><circle cx="48" cy="62" r="20" fill="#2f8f3a"/><circle cx="36" cy="72" r="13" fill="#3faa4a"/><circle cx="60" cy="70" r="14" fill="#3faa4a"/>
  <rect x="150" y="62" width="9" height="52" rx="3" fill="#8a5a2b"/><circle cx="154" cy="52" r="24" fill="#2f8f3a"/><circle cx="140" cy="64" r="15" fill="#3faa4a"/><circle cx="170" cy="62" r="16" fill="#3faa4a"/>
  <rect x="100" y="88" width="6" height="28" rx="2" fill="#8a5a2b"/><circle cx="103" cy="82" r="14" fill="#3faa4a"/>
  <ellipse cx="208" cy="118" rx="14" ry="8" fill="#9a958c"/><ellipse cx="204" cy="115" rx="8" ry="4" fill="#b5b0a6"/>
  <circle cx="84" cy="128" r="3" fill="#ff6fa8"/><circle cx="92" cy="132" r="3" fill="#ffd23f"/><circle cx="124" cy="126" r="3" fill="#ffffff"/>`,
  'world-art',
);

const UNDERWATER = svg(
  '0 0 240 150',
  `<defs><linearGradient id="sea-u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ec3e8"/><stop offset="1" stop-color="#11679a"/></linearGradient></defs>
  <rect width="240" height="150" fill="url(#sea-u)"/>
  <path d="M60 0 L 84 0 L 64 130 L 30 130 Z M130 0 L 146 0 L 150 130 L 118 130 Z M196 0 L 210 0 L 236 120 L 210 120 Z" fill="#ffffff" opacity="0.1"/>
  <path d="M0 20 Q 30 12 60 20 T 120 20 T 180 20 T 240 20" stroke="#bfefff" stroke-width="3" fill="none" opacity="0.6"/>
  <path d="M150 128 L 156 104 L 214 98 L 226 112 L 218 128 Z" fill="#2f5f78" opacity="0.75"/><path d="M178 100 L 180 76 M180 80 L 196 88" stroke="#2f5f78" stroke-width="3" opacity="0.75"/>
  <path d="M0 134 Q 60 120 120 132 T 240 128 L 240 150 L 0 150 Z" fill="#f1d58e"/>
  <g transform="translate(62 118)"><rect x="0" y="6" width="26" height="16" rx="2" fill="#a0612b" stroke="#6b3d14" stroke-width="1.5"/><path d="M0 8 C 0 -2, 26 -2, 26 8 Z" fill="#c07a36" stroke="#6b3d14" stroke-width="1.5"/><rect x="11" y="8" width="4" height="6" fill="#ffd23f"/><path d="M4 6 L 22 6" stroke="#ffd23f" stroke-width="2"/></g>
  <path d="M40 132 C 34 110, 46 96, 40 76 M40 132 C 48 112, 38 100, 48 84" stroke="#2f9a5a" stroke-width="6" fill="none" stroke-linecap="round"/>
  <path d="M190 130 C 180 116, 186 104, 176 92 M190 130 C 192 112, 200 104, 196 88 M190 130 C 198 120, 210 116, 212 104" stroke="#ff7a8a" stroke-width="8" fill="none" stroke-linecap="round"/>
  <g transform="translate(96 62)"><ellipse rx="22" ry="13" fill="#ffb02e"/><path d="M18 0 L 34 -11 L 34 11 Z" fill="#ff8a1f"/><path d="M-6 -12 L -6 12" stroke="#ffffff" stroke-width="4"/><circle cx="-12" cy="-3" r="3" fill="${INK}"/></g>
  <g transform="translate(160 44) scale(0.7)"><ellipse rx="22" ry="13" fill="#b47bff"/><path d="M18 0 L 34 -11 L 34 11 Z" fill="#8d4fe0"/><circle cx="-12" cy="-3" r="3" fill="${INK}"/></g>
  <circle cx="70" cy="40" r="5" fill="none" stroke="#e6fbff" stroke-width="2"/><circle cx="76" cy="26" r="3.5" fill="none" stroke="#e6fbff" stroke-width="2"/><circle cx="134" cy="96" r="4" fill="none" stroke="#e6fbff" stroke-width="2"/><circle cx="140" cy="84" r="2.5" fill="none" stroke="#e6fbff" stroke-width="2"/>
  <path d="M120 140 l 6 -10 l 6 10 l 10 -4 l -6 8 z" fill="#ff6fa8"/>`,
  'world-art',
);

const CITY = svg(
  '0 0 240 150',
  `<defs><linearGradient id="sky-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a6d9"/><stop offset="1" stop-color="#f6d3b0"/></linearGradient></defs>
  <rect width="240" height="150" fill="url(#sky-c)"/>
  <circle cx="44" cy="34" r="14" fill="#fff1c9" opacity="0.9"/>
  <path d="M20 128 L 20 64 L 42 56 L 58 70 L 58 128 Z" fill="#7a7486"/>
  <path d="M70 128 L 70 30 L 110 30 L 110 60 L 100 72 L 110 84 L 110 128 Z" fill="#5f5a6b"/>
  <path d="M120 128 L 120 52 L 150 52 L 162 44 L 162 128 Z" fill="#8a8396"/>
  <path d="M172 128 L 172 70 L 196 62 L 220 74 L 220 128 Z" fill="#6c6679"/>
  <g fill="#3d394a"><rect x="78" y="40" width="9" height="11"/><rect x="94" y="40" width="9" height="11"/><rect x="78" y="62" width="9" height="11"/><rect x="78" y="86" width="9" height="11"/><rect x="94" y="96" width="9" height="11"/>
  <rect x="128" y="62" width="9" height="11"/><rect x="144" y="62" width="9" height="11"/><rect x="128" y="88" width="9" height="11"/>
  <rect x="28" y="78" width="9" height="11"/><rect x="42" y="96" width="9" height="11"/><rect x="182" y="84" width="9" height="11"/><rect x="200" y="98" width="9" height="11"/></g>
  <path d="M144 88 l 9 0 l 0 11 l -9 0 z" fill="#f2c94c" opacity="0.8"/>
  <path d="M100 30 L 104 44 L 98 52" stroke="#3d394a" stroke-width="2" fill="none"/>
  <path d="M0 128 L 240 128 L 240 150 L 0 150 Z" fill="#8f8a80"/>
  <path d="M30 140 l 40 -2 M110 142 l 30 0 M180 138 l 36 3" stroke="#6f6a61" stroke-width="3" stroke-linecap="round"/>
  <path d="M60 128 l 6 -8 l 8 3 l 5 5 z M164 128 l 4 -6 l 7 2 l 2 4 z" fill="#7a7486"/>
  <path d="M226 128 L 226 92 Q 226 86 232 86" stroke="#4a4656" stroke-width="3" fill="none"/>
  <path d="M60 120 C 64 110, 70 116, 66 104 M124 124 C 128 114, 132 118, 130 108" stroke="#5f9a4a" stroke-width="3" fill="none" stroke-linecap="round"/>
  <path d="M110 40 C 104 52, 112 60, 106 72 C 102 80, 108 88, 104 96" stroke="#5f9a4a" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="108" cy="56" r="3" fill="#6fae55"/><circle cx="104" cy="78" r="3" fill="#6fae55"/>
  <g transform="translate(130 122)"><path d="M0 14 L 4 4 L 14 0 L 34 0 L 42 6 L 50 8 L 50 16 L 0 16 Z" fill="#c0703a" stroke="#7a4220" stroke-width="1.5" stroke-linejoin="round"/><path d="M15 2 L 22 2 L 22 7 L 10 7 Z M25 2 L 33 2 L 38 7 L 25 7 Z" fill="#5a7486"/><circle cx="11" cy="16" r="4.5" fill="#3d394a"/><circle cx="40" cy="16" r="4.5" fill="#3d394a"/><circle cx="26" cy="10" r="2" fill="#8a4a20"/></g>
  <path d="M150 26 q 4 -4 8 0 q 4 -4 8 0 M176 38 q 3 -3 6 0 q 3 -3 6 0" stroke="#4a4656" stroke-width="2" fill="none" stroke-linecap="round"/>`,
  'world-art',
);

export const WORLD_ART: Record<WorldId, string> = {
  nature: NATURE,
  underwater: UNDERWATER,
  city: CITY,
};

export const ISLAND_ART = svg(
  '0 0 240 120',
  `<ellipse cx="120" cy="104" rx="110" ry="12" fill="#2f9fd0"/>
  <ellipse cx="120" cy="98" rx="70" ry="16" fill="#f3d58a"/>
  <path d="M118 96 C 116 70, 122 50, 132 34" stroke="#8a5a2b" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M132 34 C 112 22, 96 28, 88 40 C 104 34, 118 34, 132 34 Z" fill="#2f8f3a"/>
  <path d="M132 34 C 150 18, 170 22, 178 34 C 162 30, 146 30, 132 34 Z" fill="#3faa4a"/>
  <path d="M132 34 C 128 14, 140 4, 152 4 C 144 12, 138 22, 132 34 Z" fill="#2f8f3a"/>
  <path d="M132 34 C 120 40, 112 56, 114 66 C 120 54, 126 44, 132 34 Z" fill="#3faa4a"/>
  <circle cx="190" cy="22" r="12" fill="#ffd84a"/>
  <circle cx="74" cy="94" r="4" fill="#ffd23f" stroke="#c99400" stroke-width="1.5"/><circle cx="160" cy="96" r="4" fill="#ffd23f" stroke="#c99400" stroke-width="1.5"/>`,
  'home-art',
);

/** The face used on a badge when the player has no photo. */
const DEFAULT_FACE = svg(
  '0 0 128 128',
  `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffd37a"/><stop offset="1" stop-color="#ff9fb6"/></linearGradient></defs>
  <rect width="128" height="128" fill="url(#bg)"/>
  <path d="M18 128 C 20 98, 40 86, 64 86 C 88 86, 108 98, 110 128 Z" fill="#ffffff" opacity="0.9"/>
  <circle cx="64" cy="54" r="28" fill="#ffffff" opacity="0.95"/>
  <circle cx="54" cy="52" r="3.5" fill="${INK}"/><circle cx="74" cy="52" r="3.5" fill="${INK}"/>
  <path d="M54 64 Q 64 72 74 64" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`,
);

/** The default face as an image URL (data:, never fetched from anywhere). */
export const DEFAULT_FACE_URL = `data:image/svg+xml,${encodeURIComponent(DEFAULT_FACE)}`;

export const ICONS = {
  back: svg(
    '0 0 24 24',
    '<path d="M9 5 L 16 12 L 9 19" stroke="currentColor" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  next: svg(
    '0 0 24 24',
    '<path d="M15 5 L 8 12 L 15 19" stroke="currentColor" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  camera: svg(
    '0 0 24 24',
    '<path d="M4 8 L 7 8 L 9 5 L 15 5 L 17 8 L 20 8 C 21 8, 22 9, 22 10 L 22 18 C 22 19, 21 20, 20 20 L 4 20 C 3 20, 2 19, 2 18 L 2 10 C 2 9, 3 8, 4 8 Z" fill="currentColor"/><circle cx="12" cy="13.5" r="4" fill="none" stroke="#ffffff" stroke-width="2"/>',
  ),
  image: svg(
    '0 0 24 24',
    '<rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="9" cy="10" r="2" fill="currentColor"/><path d="M4 18 L 10 13 L 14 16 L 17 13 L 20 16" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linejoin="round"/>',
  ),
  retake: svg(
    '0 0 24 24',
    '<path d="M19 12 A 7 7 0 1 1 16.5 6.6" stroke="currentColor" stroke-width="2.8" fill="none" stroke-linecap="round"/><path d="M14 3 L 18 6.5 L 13.6 9" stroke="currentColor" stroke-width="2.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  trash: svg(
    '0 0 24 24',
    '<path d="M4 7 L 20 7 M9 7 L 9 4 L 15 4 L 15 7 M6 7 L 7 20 L 17 20 L 18 7" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  lock: svg(
    '0 0 24 24',
    '<rect x="5" y="10" width="14" height="11" rx="3" fill="currentColor"/><path d="M8 10 L 8 7.5 A 4 4 0 0 1 16 7.5 L 16 10" stroke="currentColor" stroke-width="2.6" fill="none"/>',
  ),
  shield: svg(
    '0 0 24 24',
    '<path d="M12 2.5 L 20 5.5 L 20 11 C 20 16, 16.5 19.5, 12 21.5 C 7.5 19.5, 4 16, 4 11 L 4 5.5 Z" fill="currentColor"/><path d="M9 11.5 L 11.2 13.8 L 15.5 9.2" stroke="#ffffff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  check: svg(
    '0 0 24 24',
    '<path d="M5 12.5 L 10 17.5 L 19 7" stroke="currentColor" stroke-width="3.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
  pause: svg(
    '0 0 24 24',
    '<rect x="6" y="5" width="4.2" height="14" rx="1.6" fill="currentColor"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.6" fill="currentColor"/>',
  ),
  heart: svg(
    '0 0 24 22',
    '<path d="M12 21 C 5 15, 1 11, 1 6.5 C 1 3.4, 3.4 1, 6.5 1 C 8.6 1, 10.6 2.2, 12 4 C 13.4 2.2, 15.4 1, 17.5 1 C 20.6 1, 23 3.4, 23 6.5 C 23 11, 19 15, 12 21 Z"/>',
  ),
  coin: svg(
    '0 0 24 24',
    '<circle cx="12" cy="12" r="10" fill="#ffd23f" stroke="#c99400" stroke-width="2"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#c99400" stroke-width="2"/>',
  ),
  star: svg(
    '0 0 24 24',
    '<path d="M12 2.5 L 14.8 8.6 L 21.4 9.3 L 16.4 13.8 L 17.9 20.4 L 12 17 L 6.1 20.4 L 7.6 13.8 L 2.6 9.3 L 9.2 8.6 Z" fill="#ff8a1f" stroke="#c4600a" stroke-width="1.6" stroke-linejoin="round"/>',
  ),
  /** A shopping bag with a coin on it: the shop button. */
  shop: svg(
    '0 0 24 24',
    '<path d="M8 8 L 8 6.5 A 4 4 0 0 1 16 6.5 L 16 8" stroke="#8a4a08" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M4.5 8 L 19.5 8 L 20.5 21 C 20.5 21.6, 20 22, 19.4 22 L 4.6 22 C 4 22, 3.5 21.6, 3.5 21 Z" fill="#ff8a1f" stroke="#c4600a" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="15" r="4.4" fill="#ffd23f" stroke="#c99400" stroke-width="1.5"/><circle cx="12" cy="15" r="2" fill="none" stroke="#c99400" stroke-width="1.2"/>',
  ),
  /** The teleport: a swirling portal. */
  teleport: svg(
    '0 0 24 24',
    '<ellipse cx="12" cy="12.5" rx="10" ry="9.5" fill="#7a3fc2"/><ellipse cx="12" cy="12.5" rx="7.2" ry="6.8" fill="#36c2ff"/><ellipse cx="12" cy="12.5" rx="4.4" ry="4.1" fill="#bff1ff"/><path d="M12 3 C 18 3, 21 8, 19 12 M12 22 C 6 22, 3 17, 5 13" stroke="#ffffff" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M12 9.5 L 12.9 11.6 L 15 12.5 L 12.9 13.4 L 12 15.5 L 11.1 13.4 L 9 12.5 L 11.1 11.6 Z" fill="#ffffff"/>',
  ),
  close: svg(
    '0 0 24 24',
    '<path d="M6 6 L 18 18 M18 6 L 6 18" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>',
  ),
  rotate: svg(
    '0 0 64 64',
    '<rect x="20" y="6" width="24" height="40" rx="4" fill="none" stroke="currentColor" stroke-width="4"/><rect x="10" y="38" width="44" height="22" rx="4" fill="currentColor" opacity="0.35"/><path d="M50 14 A 18 18 0 0 1 56 30" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M52 30 L 56 34 L 60 29" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  ),
} as const;
