/*
 * Everything the views need to show text in the user's language:
 *
 * - `language()` and `t()` find the language and look up a text.
 * - The `...Label` and `...Text` helpers turn a value such as a day range or an
 *   error code into words, so that every view words it the same way.
 * - The date helpers get month and weekday names from the browser's `Intl`.
 *
 * A new language only needs its file and an entry in LANGUAGES. Nothing else here
 * has to change for it (see README.md).
 */
import { dateParts } from '../../src/shared/format';
import { MAX_SEGMENTS_PER_TRIP, NAME_MAX } from '../../src/shared/limits';
import type { IssueCode } from '../../src/shared/validate';
import { de } from './de';
import { en } from './en';
import type { MessageKey, Messages } from './en';

/**
 * Every language, under the tag TREK sends for it. That is not always TREK's own
 * short code: Brazilian Portuguese is `pt-BR`, not `br` (see README.md).
 */
export const LANGUAGES: Record<string, Messages> = { en, de };

/**
 * The user's language, or English when we have no translation for it.
 *
 * The design kit puts TREK's locale on <html lang> before it calls any context
 * handler. Read at render time rather than cached, so a language switched
 * mid-session takes effect on the next paint. An exact match wins, so `zh-TW` can
 * have texts of its own; otherwise `de-AT` reads the German ones.
 */
export function language(): string {
  const tag = document.documentElement.lang;
  return [tag, tag.split('-')[0] ?? ''].find((code) => Object.hasOwn(LANGUAGES, code)) ?? 'en';
}

/**
 * The text one language has for a key, or undefined when it has none. With a count,
 * the plural form the language uses for that number comes first (`legs.one`), then
 * the plain key (`legs`).
 *
 * What the plural forms mean and which ones a language has:
 * https://cldr.unicode.org/index/cldr-spec/plural-rules
 */
function lookup(lang: string, key: MessageKey, count: unknown): string | undefined {
  const messages = LANGUAGES[lang];
  const form = typeof count === 'number' ? new Intl.PluralRules(lang).select(count) : 'other';
  return (form === 'other' ? undefined : messages?.[`${key}.${form}`]) ?? messages?.[key];
}

/**
 * A text in the current language, or in English where that language lacks it, with
 * its placeholders filled in. A `count` also picks the plural form.
 */
export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  const text = lookup(language(), key, params.count) ?? lookup('en', key, params.count) ?? key;
  // One pass, so a leg that is itself named "{to}" is left alone.
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) => String(params[name] ?? placeholder));
}

/**
 * `2 bookings and 1 stay`. `Intl` knows the word for "and" and where commas go, so
 * the language files need no text for it.
 */
export function listLabel(items: string[]): string {
  return new Intl.ListFormat(language(), { type: 'conjunction' }).format(items);
}

/**
 * Why a leg cannot be saved. The validation shared with the server only returns a
 * code; its text is `issue.<code>`. `max` is the limit two of these texts mention.
 */
export function issueText(code: IssueCode): string {
  return t(`issue.${code}`, { max: code === 'name_too_long' ? NAME_MAX : MAX_SEGMENTS_PER_TRIP });
}

/**
 * The word for a booking type. TREK passes plugins neither its list of types nor
 * their translated names, so the `bookingType.*` texts are our own copy and have to
 * be updated by hand whenever TREK adds or renames a type (RESERVATION_TYPES in its
 * shared/src/reservation/reservation-types.ts). TREK stores the type as free text,
 * so any value we do not know is shown as it is.
 */
export function bookingTypeLabel(type: string): string {
  const key = `bookingType.${type}`;
  return Object.hasOwn(en, key) ? t(key as MessageKey) : type;
}

/**
 * `Day 3` or `Day 3–7`, from the texts `day` and `dayRange`.
 *
 * This and `shortDate` below have English-only namesakes in src/shared/format.ts.
 * Those are for the texts built on the server; views use the ones here.
 */
export function dayRangeLabel(from: number, to: number): string {
  return from === to ? t('day', { day: from }) : t('dayRange', { from, to });
}

/*
 * Dates. Month and weekday names, their order and their punctuation come from the
 * browser, so there is nothing to translate: German gets "12. Apr." by itself.
 */

/** Creating a formatter is slow and the calendar needs many dates, so each is kept. */
const formatters = new Map<string, Intl.DateTimeFormat>();

/**
 * The one place that formats dates; the helpers below only choose which parts to show.
 * Always UTC in and UTC out, so no time zone can move a date to its neighbour.
 */
function formatDate(y: number, m: number, d: number, opts: Intl.DateTimeFormatOptions): string {
  const key = `${language()}:${JSON.stringify(opts)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language(), { ...opts, timeZone: 'UTC' });
    formatters.set(key, formatter);
  }
  return formatter.format(Date.UTC(y, m - 1, d));
}

/** `Apr 12`, for days, bookings and legs. Null when the date is absent or malformed. */
export function shortDate(iso: string | null | undefined): string | null {
  const parts = dateParts(iso);
  return parts ? formatDate(parts.y, parts.m, parts.d, { month: 'short', day: 'numeric' }) : null;
}

/** `April 2026`, the heading of a month in the calendar. `month1` is 1 for January. */
export function monthLabel(year: number, month1: number): string {
  return formatDate(year, month1, 1, { month: 'long', year: 'numeric' });
}

/**
 * `Mon` to `Sun`, the calendar's column headings. The grid always starts on Monday,
 * in every language. The names are read off a real week: 1 January 2024 was a Monday.
 */
export function weekdays(): string[] {
  return Array.from({ length: 7 }, (_, i) => formatDate(2024, 1, 1 + i, { weekday: 'short' }));
}

const EN_DASH = '–';
const MIDDLE_DOT = '·';

/**
 * `Day 3–7 · Apr 12 – Apr 16`, when a leg takes place. A one-day leg shows its date
 * once, and a trip without dates shows only the days.
 */
export function segmentRangeLabel(from: number, to: number, fromDate: string | null, toDate: string | null): string {
  const dates = [...new Set([shortDate(fromDate), shortDate(toDate)])].filter(Boolean).join(` ${EN_DASH} `);
  return dates ? `${dayRangeLabel(from, to)} ${MIDDLE_DOT} ${dates}` : dayRangeLabel(from, to);
}
