import { languages, translations, extraTranslations, type Language } from './locales.js';
export type KeyAction = 'playback' | 'repeatMoment' | 'undo' | 'redo';
export type WheelAction = 'division' | 'musicVolume' | 'clickVolume';
type Binding = { code: string; ctrl: boolean; alt: boolean; shift: boolean };
type Preferences = { language: Language; scale: number; keys: Record<KeyAction, Binding>;
  wheel: Record<WheelAction, string | Binding> };
const validKeyCode = (code: unknown): code is string => typeof code === 'string'
  && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(code) && code !== 'Unidentified';
const defaults: Preferences = { language: 'en', scale: 100,
  keys: { playback: { code: 'Space', ctrl: false, alt: false, shift: false },
    repeatMoment: { code: 'KeyR', ctrl: false, alt: false, shift: false },
    undo: { code: 'KeyZ', ctrl: true, alt: false, shift: false },
    redo: { code: 'KeyY', ctrl: true, alt: false, shift: false } },
  wheel: { division: 'Shift', musicVolume: 'Ctrl', clickVolume: 'Alt' } };
export const preferences: Preferences = structuredClone(defaults);
try {
  const saved = JSON.parse(localStorage.getItem('tempomark.settings') || 'null');
  if (languages.includes(saved?.language)) preferences.language = saved.language;
  if ([80, 90, 100, 110, 120].includes(saved?.scale)) preferences.scale = saved.scale;
  for (const action of Object.keys(defaults.keys) as KeyAction[]) {
    const b = saved?.keys?.[action];
    if (b && validKeyCode(b.code)
      && ['ctrl', 'alt', 'shift'].every(key => typeof b[key] === 'boolean')) preferences.keys[action] = b;
  }
  for (const action of Object.keys(defaults.wheel) as WheelAction[]) {
    const b = saved?.wheel?.[action];
    if (['Shift', 'Ctrl', 'Alt'].includes(b) || (b && validKeyCode(b.code)
      && ['ctrl', 'alt', 'shift'].every(key => typeof b[key] === 'boolean'))) preferences.wheel[action] = b;
  }
} catch { /* Keep defaults when storage is unavailable or invalid. */ }

const ru: Record<string, string> = {
  'Beat': 'Доля',
  'Offsets': 'Оффсеты',
  'Drag offsets': 'Перетаскивание оффсетов мышью',
  'Beat grid': 'Сетка',
  'No reliable corrections': 'Нет подтверждённых сдвигов для коррекции',
  'Nearest attack only': 'Только ближайшая атака',
  "Auto offset": "Автокоррекция",
  "Offsets updated": "Оффсеты обновлены",
  "Matched beats": "Совпавшие доли",
  "Insufficient evidence": "Недостаточно данных",
  'Settings': 'Настройки', 'Close settings': 'Закрыть настройки',
  'Interface': 'Интерфейс', 'Language': 'Язык', 'Interface size': 'Размер интерфейса',
  'Keybinds': 'Горячие клавиши', 'Play / pause / repeat moment': 'Пуск / пауза / повтор момента',
  'Play / repeat moment': 'Пуск / повтор момента', 'Pause / resume': 'Пауза / продолжить',
  'Hold a key and turn the mouse wheel': 'Зажмите клавишу и крутите колесо мыши',
  'Undo': 'Отменить', 'Redo': 'Повторить', 'Beat divisor': 'Делитель доли',
  'Music volume': 'Громкость музыки', 'Metronome volume': 'Громкость метронома',
  'Mouse wheel': 'Колесо мыши', 'Reset settings': 'Сбросить настройки',
  'Press a key combination…': 'Нажмите сочетание клавиш…',
  'This combination is already used.': 'Это сочетание уже используется.',
  'Find the tempo. Follow every change.': 'Найди темп. Следи за каждым изменением.',
  'Drop your audio here': 'Перетащите аудио сюда', 'Choose file': 'Выбрать файл',
  'Export .osu': 'Экспорт .osu', 'Export .ini': 'Экспорт .ini', 'Export .rhm': 'Экспорт .rhm',
  'Import song': 'Открыть трек', 'Tempo sections': 'Участки темпа',
  'Start': 'Начало', 'End': 'Конец', 'Actions': 'Действия', 'ms': 'мс',
  'Metronome': 'Метроном', 'Volume': 'Громкость', 'Speed': 'Скорость',
  'Repeat moment': 'Повтор момента', 'Add timing': 'Добавить метку',
  'Position (ms)': 'Позиция (мс)', 'Cancel': 'Отмена', 'Add': 'Добавить',
  'Analyzing tempo…': 'Анализ темпа…', 'Analyzing ': 'Анализ ',
  'No tempo sections. Use + to add one.': 'Нет участков темпа. Нажмите +, чтобы добавить.',
  'Enter a positive BPM.': 'Введите положительный BPM.',
  'Enter a valid position within the song and a positive BPM.': 'Введите позицию внутри трека и положительный BPM.',
  'A timing already exists at this position.': 'В этой позиции уже есть метка.',
  'Time must be between adjacent markers.': 'Время должно быть между соседними метками.',
  'Drop one audio file.': 'Перетащите один аудиофайл.',
  'Could not process ': 'Не удалось обработать ',
  'Edit section BPM': 'Изменить BPM участка', 'Delete tempo section': 'Удалить участок темпа',
  'Go to section start': 'Перейти к началу участка',
  'Show in folder': 'Показать в папке', 'Play': 'Воспроизвести', 'Pause': 'Пауза',
  'Previous tempo section': 'Предыдущий участок', 'Current section start': 'Начало текущего участка',
  'Next tempo section': 'Следующий участок', 'Enable metronome': 'Включить метроном',
  'Show / hide additional panel': 'Показать / скрыть дополнительную панель',
  'Remember current position.': 'Запомнить текущую позицию.',
  'Play from saved position. Click to disable.': 'Пуск с сохранённой позиции. Нажмите, чтобы отключить.',
  'Drag a red marker to move its timing. Click elsewhere to seek.': 'Перетащите красную метку. Клик в другом месте — перемотка.',
  'Load audio': 'Открыть аудио', 'Song player': 'Плеер', 'Song position': 'Позиция в треке',
  'Analysis results': 'Результаты анализа', 'Waveform zoom': 'Масштаб волны',
  'Waveform and tempo changes': 'Волна и изменения темпа', 'Beat subdivision': 'Делитель доли',
  'Playback speed': 'Скорость воспроизведения', 'Add tempo timing': 'Добавить метку темпа',
  'Additional track panel': 'Дополнительная панель трека',
  'Additional track controls': 'Дополнительные настройки трека',
  'Repeat from current position': 'Повтор с текущей позиции', 'Section start: ': 'Начало участка: ',
  'sections': 'участков', 'BPM changes': 'изменений BPM', 'Space': 'Пробел',
  'Section': 'Участок', 'Section start': 'Начало участка', 'in milliseconds': 'в миллисекундах',
  'Delete timing at': 'Удалить метку в',
  'Mark position': 'Поставить метку', 'Add marker at current position': 'Добавить метку в текущей позиции',
  'Tap in time with the music': 'Нажимайте в ритм музыки', 'Markers': 'Метки', 'Marker': 'Метка',
  'Note': 'Заметка', 'No markers yet.': 'Меток пока нет.', 'Go to marker': 'Перейти к метке', 'Delete marker': 'Удалить метку',
  'Sound settings': 'Настройки звука', 'Bass': 'Бас', 'Mids': 'Средние частоты', 'Treble': 'Высокие частоты',
  'Reset sound': 'Сбросить звук', 'Close': 'Закрыть',
  'Equalizer': 'Эквалайзер', 'Enabled': 'Вкл.', 'Preset': 'Пресет', 'Preamp': 'Предусиление',
  'Flat': 'Нейтральный', 'Bass boost': 'Усиление баса', 'Treble boost': 'Усиление высоких',
  'Electronic': 'Электронная музыка', 'Custom': 'Свой',
  'Recent tracks': 'Последние треки',
};
export function t(text: string): string {
  if (preferences.language === 'ru') return ru[text] ?? text;
  const index = languages.indexOf(preferences.language) - 2;
  return (index >= 4 ? extraTranslations[text]?.[index - 4] : translations[text]?.[index]) ?? text;
}
function wheelBinding(action: WheelAction): Binding {
  const b = preferences.wheel[action];
  return typeof b === 'string' ? { code: b === 'Ctrl' ? 'ControlLeft' : b + 'Left',
    ctrl: b === 'Ctrl', alt: b === 'Alt', shift: b === 'Shift' } : b;
}
export function keyLabel(action: KeyAction | WheelAction): string {
  const b = action in preferences.keys ? preferences.keys[action as KeyAction] : wheelBinding(action as WheelAction);
  return [b.ctrl && !/^(Control|Meta)/.test(b.code) && 'Ctrl', b.alt && !b.code.startsWith('Alt') && 'Alt', b.shift && !b.code.startsWith('Shift') && 'Shift',
    b.code.replace(/^Key|^Digit/, '').replace('Space', t('Space'))].filter(Boolean).join(' + ');
}
export function matchesKey(action: KeyAction, event: KeyboardEvent): boolean {
  const b = preferences.keys[action];
  const exact = event.code === b.code && Boolean(event.ctrlKey || event.metaKey) === b.ctrl
    && Boolean(event.altKey) === b.alt && Boolean(event.shiftKey) === b.shift;
  if (exact) return true;
  return action === 'redo' && b.code === 'KeyY' && b.ctrl && !b.shift && !b.alt
    && event.code === 'KeyZ' && Boolean(event.ctrlKey || event.metaKey) && Boolean(event.shiftKey) && !event.altKey
    && !(['playback', 'undo'] as KeyAction[]).some(other => matchesKey(other, event));
}
export function matchesWheel(action: WheelAction, event: WheelEvent): boolean {
  const b = wheelBinding(action);
  const held = b.code.startsWith('Control') || b.code.startsWith('Meta') ? event.ctrlKey || event.metaKey
    : b.code.startsWith('Shift') ? event.shiftKey : b.code.startsWith('Alt') ? event.altKey : heldKeys.has(b.code);
  return Boolean(held) && Boolean(event.ctrlKey || event.metaKey) === b.ctrl
    && Boolean(event.altKey) === b.alt && Boolean(event.shiftKey) === b.shift;
}
const heldKeys = new Set<string>();
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', event => {
    heldKeys.add(event.code);
    if (document.querySelector('dialog[open]')) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input:not([type="range"]):not([type="checkbox"]), textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
    if ((Object.keys(defaults.wheel) as WheelAction[]).some(action => {
      const b = wheelBinding(action);
      return b.code.replace(/(Left|Right)$/, '') === event.code.replace(/(Left|Right)$/, '')
        && matchesWheel(action, event as unknown as WheelEvent);
    })) event.preventDefault();
  }, true);
  window.addEventListener('keyup', event => { heldKeys.delete(event.code); }, true);
  window.addEventListener('blur', () => heldKeys.clear());
}

function styleDropdowns(panel: HTMLElement): { refresh(): void; close(): void } {
  const controls: { refresh(): void; close(): void }[] = [];
  const closeAll = () => controls.forEach(control => control.close());
  for (const select of panel.querySelectorAll<HTMLSelectElement>('select')) {
    const wrapper = document.createElement('div');
    wrapper.className = 'settings-dropdown';
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'settings-select';
    trigger.id = select.id + '-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    const label = select.closest('.settings-row')?.querySelector<HTMLElement>('span');
    if (label) {
      label.id ||= select.id + '-label';
      trigger.setAttribute('aria-labelledby', label.id + ' ' + trigger.id + '-value');
    }
    const value = document.createElement('span');
    value.id = trigger.id + '-value';
    // Tabler Icons: chevron-down and check (MIT).
    trigger.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6l6 -6"/></svg>';
    trigger.prepend(value);
    const menu = document.createElement('div');
    menu.className = 'settings-options';
    menu.id = select.id + '-options';
    menu.hidden = true;
    menu.setAttribute('role', 'listbox');
    if (label) menu.setAttribute('aria-labelledby', label.id);
    trigger.setAttribute('aria-controls', menu.id);
    const options = [...select.options].map(option => {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.setAttribute('role', 'option');
      button.dataset.value = option.value;
      const text = document.createElement('span');
      text.textContent = option.textContent + (select.id === 'settings-scale' ? '%' : '');
      button.append(text);
      button.insertAdjacentHTML('beforeend', '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5l10 -10"/></svg>');
      button.onclick = () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change'));
        closeAll();
        trigger.focus();
      };
      menu.append(button);
      return button;
    });
    const close = () => { menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); };
    const show = () => {
      closeAll(); menu.hidden = false; trigger.setAttribute('aria-expanded', 'true');
      menu.classList.toggle('opens-up', wrapper.getBoundingClientRect().bottom + menu.offsetHeight + 5 > panel.getBoundingClientRect().bottom);
    };
    trigger.onclick = () => { if (menu.hidden) show(); else close(); };
    wrapper.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !menu.hidden) {
        event.preventDefault(); event.stopPropagation(); close(); trigger.focus(); return;
      }
      if (event.key === 'Tab') { close(); return; }
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault(); event.stopPropagation();
      const wasClosed = menu.hidden;
      if (wasClosed) show();
      const current = options.findIndex(option => option === document.activeElement);
      const selected = options.findIndex(option => option.dataset.value === select.value);
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
        : wasClosed ? selected : (Math.max(0, current) + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      options[index]?.focus();
    });
    wrapper.addEventListener('focusout', event => { if (!wrapper.contains(event.relatedTarget as Node | null)) close(); });
    select.hidden = true;
    select.after(wrapper);
    wrapper.append(trigger, menu);
    const refresh = () => {
      value.textContent = select.selectedOptions[0]?.textContent + (select.id === 'settings-scale' ? '%' : '');
      options.forEach((option, i) => {
        option.setAttribute('aria-selected', String(option.dataset.value === select.value));
        option.querySelector('span')!.textContent = select.options[i].textContent + (select.id === 'settings-scale' ? '%' : '');
      });
    };
    select.addEventListener('dropdown-refresh', refresh);
    controls.push({ close, refresh });
  }
  panel.addEventListener('pointerdown', event => {
    if (!(event.target as Element).closest('.settings-dropdown')) closeAll();
  });
  panel.addEventListener('scroll', closeAll);
  return { refresh: () => controls.forEach(control => control.refresh()), close: closeAll };
}

export function initSettings(onChange: () => void): void {
  const panel = document.getElementById('settings-panel') as HTMLDialogElement;
  const open = document.getElementById('open-settings') as HTMLButtonElement;
  const close = document.getElementById('close-settings') as HTMLButtonElement;
  const language = document.getElementById('settings-language') as HTMLSelectElement;
  const scale = document.getElementById('settings-scale') as HTMLSelectElement;
  const message = document.getElementById('settings-message')!;
  const dropdowns = styleDropdowns(panel);
  const audioDropdowns = styleDropdowns(document.getElementById('audio-panel')!);
  type Action = KeyAction | WheelAction;
  const actions = [...Object.keys(defaults.keys), ...Object.keys(defaults.wheel)] as Action[];
  let recording: Action | undefined;
  let modifierPress: { action: Action; event: KeyboardEvent } | undefined;
  const textNodes = [...document.querySelectorAll<HTMLElement>('[data-i18n]')];
  const titles = [...document.querySelectorAll<HTMLElement>('[title]')]
    .filter(node => !['restart-moment', 'division-label'].includes(node.id))
    .map(node => [node, node.title] as const);
  const labels = [...document.querySelectorAll<HTMLElement>('[aria-label]')].map(node => [node, node.getAttribute('aria-label')!] as const);
  const refresh = () => {
    document.documentElement.lang = preferences.language;
    panel.dataset.recording = String(Boolean(recording));
    const bridge = (window as unknown as { interfaceSettings?: { setScale(scale: number): void } }).interfaceSettings;
    bridge?.setScale(preferences.scale);
    for (const node of textNodes) node.textContent = t(node.dataset.i18n!);
    for (const [node, title] of titles) node.title = t(title);
    for (const [node, label] of labels) node.setAttribute('aria-label', t(label));
    open.setAttribute('aria-label', t('Settings'));
    close.setAttribute('aria-label', t('Close settings'));
    language.value = preferences.language;
    scale.value = String(preferences.scale);
    for (const action of actions) {
      const button = document.getElementById('key-' + action);
      if (button) button.textContent = recording === action ? t('Press a key combination…') : keyLabel(action);
    }
    dropdowns.refresh();
    audioDropdowns.refresh();
    onChange();
  };
  const save = () => {
    try { localStorage.setItem('tempomark.settings', JSON.stringify(preferences)); } catch { /* Remain usable. */ }
    refresh();
  };
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  const dismiss = () => {
    if (closeTimer) return;
    dropdowns.close();
    panel.classList.add('closing');
    closeTimer = setTimeout(() => { panel.close(); panel.classList.remove('closing'); closeTimer = undefined; }, 160);
  };
  open.onclick = () => { panel.showModal(); open.setAttribute('aria-expanded', 'true'); };
  close.onclick = dismiss;
  panel.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  panel.addEventListener('click', event => { if (event.target === panel) dismiss(); });
  panel.addEventListener('close', () => { recording = undefined; message.textContent = ''; open.setAttribute('aria-expanded', 'false'); refresh(); });
  language.onchange = () => { if (languages.includes(language.value as Language)) preferences.language = language.value as Language; save(); };
  scale.onchange = () => { preferences.scale = Number(scale.value); save(); };
  for (const action of actions) {
    const button = document.getElementById('key-' + action);
    if (button) button.onclick = () => { recording = recording === action ? undefined : action; message.textContent = ''; refresh(); };
  }
  const assignKey = (event: KeyboardEvent) => {
    if (!recording) return;
    if (recording !== 'playback' && event.code === 'Space' && !event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey) {
      message.textContent = t('This combination is already used.'); return;
    }
    if (actions.some(action => {
      if (action === recording) return false;
      if (action in preferences.keys) return matchesKey(action as KeyAction, event);
      const b = wheelBinding(action as WheelAction);
      return b.code.replace(/(Left|Right)$/, '') === event.code.replace(/(Left|Right)$/, '')
        && b.ctrl === Boolean(event.ctrlKey || event.metaKey) && b.alt === event.altKey && b.shift === event.shiftKey;
    })) {
      message.textContent = t('This combination is already used.'); return;
    }
    const binding = { code: event.code, ctrl: event.ctrlKey || event.metaKey, alt: event.altKey, shift: event.shiftKey };
    if (recording in preferences.keys) preferences.keys[recording as KeyAction] = binding;
    else preferences.wheel[recording as WheelAction] = binding;
    recording = undefined; message.textContent = ''; save();
  };
  window.addEventListener('keydown', event => {
    if (!recording || !panel.open) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (event.repeat || !validKeyCode(event.code)) return;
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) {
      modifierPress = { action: recording, event }; return;
    }
    modifierPress = undefined;
    assignKey(event);
  }, true);
  window.addEventListener('keyup', event => {
    if (!modifierPress || !recording || !panel.open) return;
    if (modifierPress.action === recording && modifierPress.event.code === event.code) {
      event.preventDefault(); event.stopImmediatePropagation();
      assignKey(modifierPress.event);
      modifierPress = undefined;
    }
  }, true);
  document.getElementById('reset-settings')!.onclick = () => { Object.assign(preferences, structuredClone(defaults)); recording = undefined; message.textContent = ''; save(); };
  refresh();
}
