// @vitest-environment jsdom
/*
 * The translations and the helpers around them (client-src/i18n).
 *
 * Adding a language needs no change here: "every language" runs for each entry of
 * LANGUAGES. The other tests use English and German as examples, so rewording one of
 * the few texts they quote means updating it here too.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { en } from '../../client-src/i18n/en';
import { LANGUAGES, bookingTypeLabel, language, monthLabel, segmentRangeLabel, shortDate, t, weekdays } from '../../client-src/i18n';
import { renderOverview } from '../../client-src/views/overview';
import type { OverviewActions } from '../../client-src/views/overview';
import { MAX_TRIP_DAYS } from '../../src/shared/limits';
import type { OverviewPayload } from '../../src/shared/types';

const setLang = (lang: string) => document.documentElement.setAttribute('lang', lang);

afterEach(() => {
  setLang('en');
});

/**
 * Which of our languages is used for the one TREK sends. A regional variant without
 * texts of its own uses the main language; no language, or one we have no file for,
 * means English. `constructor` is in the list because every object has one, and it must
 * not pass for a language.
 */
describe('language', () => {
  it.each([
    ['de-AT', 'de'],
    ['', 'en'],
    ['xx', 'en'],
    ['constructor', 'en'],
  ])('reads <html lang="%s"> as %s', (lang, expected) => {
    setLang(lang);
    expect(language()).toBe(expected);
  });
});

/**
 * Checks the language files themselves, once for each entry of LANGUAGES.
 *
 * - Placeholders: a lost or misspelt one would show "{name}" to the user, or drop the
 *   name. Plural forms are compared with the English text they belong to and may do
 *   without the number, as in "one leg".
 * - Missing texts: never fails, only prints a warning, because a gap shows the English
 *   text and a new English text must not have to wait for translators. Texts with a
 *   count are expected in every plural form the language uses.
 */
describe('every language', () => {
  const placeholders = (text: string) => new Set(text.match(/\{\w+\}/g));
  const english: Record<string, string> = en;
  const baseOf = (key: string) => (key in english ? key : key.replace(/\.\w+$/, ''));

  it.each(Object.entries(LANGUAGES))('%s keeps the placeholders of the English texts', (_, messages) => {
    for (const [key, text] of Object.entries(messages)) {
      const expected = placeholders(english[baseOf(key)] ?? '');
      const actual = placeholders(text);
      if (/\.(zero|one|two|few|many)$/.test(key)) for (const set of [expected, actual]) set.delete('{count}');
      expect([key, actual]).toEqual([key, expected]);
    }
  });

  it.each(Object.entries(LANGUAGES))('%s lists its missing texts', (lang, messages) => {
    const rules = new Intl.PluralRules(lang);
    const forms = new Set(Array.from({ length: MAX_TRIP_DAYS + 1 }, (_, n) => rules.select(n)));
    const wanted = Object.keys(english).flatMap((key) => {
      if (key.endsWith('.one')) return [];
      return `${key}.one` in english ? [...forms].map((form) => (form === 'other' ? key : `${key}.${form}`)) : [key];
    });
    const gaps = wanted.filter((key) => !(key in messages));
    if (gaps.length > 0) console.warn(`${lang}: ${gaps.length} missing texts\n  ${gaps.join('\n  ')}`);
  });
});

/**
 * Cases English and German do not have, tried with two small made-up language files:
 * a regional variant with texts of its own (zh-TW), which another variant (zh-CN) must
 * not pick up, a file with gaps, which are shown in English with the English plural
 * form, and a language with more plural forms than English (pl).
 *
 * What the plural forms mean and which ones a language has:
 * https://cldr.unicode.org/index/cldr-spec/plural-rules
 */
describe('a language that differs from English', () => {
  beforeEach(() => {
    LANGUAGES['zh-TW'] = { calendar: '日曆' };
    LANGUAGES.pl = { 'legs.one': '{count} etap', 'legs.few': '{count} etapy', 'legs.many': '{count} etapów' };
  });

  afterEach(() => {
    delete LANGUAGES['zh-TW'];
    delete LANGUAGES.pl;
  });

  it('can be a regional variant with texts of its own', () => {
    setLang('zh-TW');
    expect(t('calendar')).toBe('日曆');
    setLang('zh-CN');
    expect(t('calendar')).toBe('Calendar');
  });

  it('shows English where a text is missing', () => {
    setLang('zh-TW');
    expect(t('list')).toBe('List');
    expect(t('legs', { count: 1 })).toBe('1 leg');
  });

  it('can have more plural forms than English', () => {
    setLang('pl-PL');
    expect([1, 3, 5].map((count) => t('legs', { count }))).toEqual(['1 etap', '3 etapy', '5 etapów']);
  });
});

/**
 * Dates and day ranges in both languages. The names come from the browser, so this pins
 * which parts we ask for and their order, and that a range gets shorter when it has only
 * one day or when dates are missing.
 */
describe('dates', () => {
  it('formats them in English', () => {
    expect(shortDate('2026-04-12')).toBe('Apr 12');
    expect(shortDate('2026-09-01')).toBe('Sep 1');
    expect(monthLabel(2026, 4)).toBe('April 2026');
    expect(weekdays()).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(segmentRangeLabel(3, 7, '2026-04-12', '2026-04-16')).toBe('Day 3–7 · Apr 12 – Apr 16');
  });

  it('formats them in German', () => {
    setLang('de');
    expect(shortDate('2026-04-12')).toBe('12. Apr.');
    expect(monthLabel(2026, 3)).toBe('März 2026');
    expect(weekdays()).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    expect(segmentRangeLabel(3, 7, '2026-04-12', '2026-04-16')).toBe('Tag 3–7 · 12. Apr. – 16. Apr.');
  });

  it('collapses a range with one date, one day or none', () => {
    expect(segmentRangeLabel(3, 3, '2026-04-12', '2026-04-12')).toBe('Day 3 · Apr 12');
    expect(segmentRangeLabel(3, 7, null, '2026-04-16')).toBe('Day 3–7 · Apr 16');
    expect(segmentRangeLabel(3, 7, null, null)).toBe('Day 3–7');
    expect(shortDate('nonsense')).toBeNull();
  });
});

/**
 * How `t()` and the helpers fill in a text:
 *
 * - the singular and the plural
 * - a leg name typed by the user that looks like a placeholder, or contains `$&`, which
 *   has a special meaning in String.replace
 * - a booking type TREK does not know, which can turn up because it stores free text
 * - the one sentence joined from two counts, rendered through the view that joins them
 */
describe('texts', () => {
  it('picks the singular and the plural', () => {
    expect([t('legs', { count: 0 }), t('legs', { count: 1 }), t('legs', { count: 2 })]).toEqual(['0 legs', '1 leg', '2 legs']);
    setLang('de');
    expect([t('legs', { count: 1 }), t('legs', { count: 2 })]).toEqual(['1 Etappe', '2 Etappen']);
  });

  it('leaves a leg name that looks like a placeholder alone', () => {
    expect(t('travelDayTitle', { from: '{to}', to: '$& Kyoto' })).toBe('Travel day: {to} → $& Kyoto');
  });

  it('translates TREK booking types and shows anything else as it is', () => {
    expect(bookingTypeLabel('train')).toBe('train');
    setLang('de');
    expect(bookingTypeLabel('train')).toBe('Zug');
    expect(bookingTypeLabel('hovercraft')).toBe('hovercraft');
  });

  it('explains bookings and stays without a day', () => {
    const node = document.createElement('div');
    const segment = { id: 1, name: 'Tokyo', color: '#4F46E5', status: 'ok', effStart: 1, effEnd: 1, startDate: null, endDate: null };
    const data = { dayCount: 1, segments: [segment], uncovered: [], unassigned: { bookings: 2, stays: 1 } } as unknown as OverviewPayload;
    renderOverview(node, data, { id: null, detail: null }, {} as OverviewActions);
    expect(node.querySelector('.seg-hint')?.textContent).toBe(
      '2 bookings and 1 stay are not attached to a day, so they cannot belong to any leg.',
    );
  });
});
