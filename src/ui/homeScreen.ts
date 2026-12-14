import { h } from './dom';
import type { Screen } from './dom';
import { STRINGS } from './strings';

export const MAX_NAME_LENGTH = 12;

const ISLAND_ART = `
<svg class="home-art" viewBox="0 0 240 120" aria-hidden="true">
  <ellipse cx="120" cy="104" rx="110" ry="12" fill="#2f9fd0"/>
  <ellipse cx="120" cy="98" rx="70" ry="16" fill="#f3d58a"/>
  <path d="M118 96 C 116 70, 122 50, 132 34" stroke="#8a5a2b" stroke-width="7" fill="none" stroke-linecap="round"/>
  <path d="M132 34 C 112 22, 96 28, 88 40 C 104 34, 118 34, 132 34 Z" fill="#2f8f3a"/>
  <path d="M132 34 C 150 18, 170 22, 178 34 C 162 30, 146 30, 132 34 Z" fill="#3faa4a"/>
  <path d="M132 34 C 128 14, 140 4, 152 4 C 144 12, 138 22, 132 34 Z" fill="#2f8f3a"/>
  <path d="M132 34 C 120 40, 112 56, 114 66 C 120 54, 126 44, 132 34 Z" fill="#3faa4a"/>
  <circle cx="190" cy="22" r="12" fill="#ffd84a"/>
</svg>`;

/** The first screen: title, name field and a big start button. */
export function createHomeScreen(options: {
  initialName: string;
  onStart: (name: string) => void;
}): Screen {
  const input = h('input', {
    className: 'name-input',
    testId: 'name-input',
    attrs: {
      id: 'player-name',
      type: 'text',
      maxlength: String(MAX_NAME_LENGTH),
      autocomplete: 'off',
      autocapitalize: 'words',
      spellcheck: 'false',
      enterkeyhint: 'go',
      placeholder: STRINGS.home.namePlaceholder,
    },
  });
  input.value = options.initialName;

  const hint = h('p', { className: 'name-hint', testId: 'name-hint', text: STRINGS.home.nameMissing });
  hint.hidden = true;

  const startButton = h('button', {
    className: 'big-button start-button',
    testId: 'start-button',
    text: STRINGS.home.start,
    attrs: { type: 'submit' },
  });

  const form = h(
    'form',
    { className: 'home-card', attrs: { autocomplete: 'off', novalidate: '' } },
    h('h1', { className: 'game-title', text: STRINGS.gameTitle }),
    h('label', { className: 'name-label', text: STRINGS.home.nameLabel, attrs: { for: 'player-name' } }),
    input,
    hint,
    startButton,
  );
  form.insertAdjacentHTML('afterbegin', ISLAND_ART);

  const onSubmit = (e: SubmitEvent): void => {
    e.preventDefault();
    const name = input.value.trim().slice(0, MAX_NAME_LENGTH);
    if (name === '') {
      hint.hidden = false;
      input.focus();
      return;
    }
    input.blur();
    options.onStart(name);
  };
  const onInput = (): void => {
    hint.hidden = true;
  };
  form.addEventListener('submit', onSubmit);
  input.addEventListener('input', onInput);

  const element = h('section', { className: 'screen home-screen', attrs: { 'data-screen': 'home' } }, form);
  return {
    element,
    dispose() {
      form.removeEventListener('submit', onSubmit);
      input.removeEventListener('input', onInput);
      element.remove();
    },
  };
}
