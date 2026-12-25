import { test } from 'node:test';
import assert from 'node:assert/strict';
import { languages, translations, extraTranslations } from '../dist/locales.js';
import { preferences, t } from '../dist/settings.js';

test('new languages cover every existing translation including EQ and timing controls', () => {
  for (const key of Object.keys(translations)) {
    assert.equal(extraTranslations[key]?.length, 4, 'missing translation: ' + key);
    assert.ok(extraTranslations[key].every(value => typeof value === 'string' && value.trim().length > 0), key);
  }
});

test('language lookup keeps the correct dictionary for all new languages and English', () => {
  const original = preferences.language;
  try {
    for (const [code, title] of [['es', 'Ajustes'], ['pt-BR', 'Configurações'], ['it', 'Impostazioni'], ['ja', '設定']]) {
      assert.ok(languages.includes(code));
      preferences.language = code;
      assert.equal(t('Settings'), title);
      assert.notEqual(t('Sound settings'), 'Sound settings');
      assert.notEqual(t('This combination is already used.'), 'This combination is already used.');
    }
    preferences.language = 'en';
    assert.equal(t('Settings'), 'Settings');
    assert.equal(t('Unknown label'), 'Unknown label');
  } finally { preferences.language = original; }
});
