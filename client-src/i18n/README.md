# Translations

One file per language, plain texts only. `en.ts` is the template. A text that is missing in another
language is shown in English, so a translation does not have to be complete.

## Add a language

1. Copy `en.ts` to a file named after the language, for example `fr.ts`. Remove the types at the end
   and start the file like `de.ts` does:

   ```ts
   import type { Messages } from './en';

   export const fr: Messages = {
   ```

2. Translate the texts on the right. Leave the keys on the left as they are.
3. Add the language to `LANGUAGES` in `index.ts`: `{ en, de, fr }`.
4. Run `npm run check` and commit the rebuilt `client/index.html` with your change.

The tests fail when a placeholder got lost and list the texts that are still missing.

### Which language tag

`LANGUAGES` is keyed by the tag TREK sends to plugins, which for two languages differs from the short
code TREK uses itself: Brazilian Portuguese is `'pt-BR'` (not `br`) and Greek is `el` (not `gr`). The
full tag is tried first, then its first part, so `de` also serves `de-AT`, while `'zh-TW'` can have
texts of its own next to `zh`.

## Placeholders

`{name}` is filled in by the plugin. Keep it, but move it wherever the sentence needs it:

```ts
'openLeg': 'Open {name}',      // en
'openLeg': '{name} öffnen',    // de
```

## Plurals

A text with a `{count}` can have several forms. The plain key is the general one, and a suffix marks
the others. English and German only need `.one`:

```ts
'legs.one': '{count} leg',
'legs': '{count} legs',
```

Other languages need other forms; the tests list the ones that are missing. Polish, for example, has
three for whole numbers. Its fourth, `other`, is only for fractions, so the plain key is not needed:

```ts
'legs.one': '{count} etap',
'legs.few': '{count} etapy',
'legs.many': '{count} etapów',
```

To find out which forms a language needs:

- [Plural Rules](https://cldr.unicode.org/index/cldr-spec/plural-rules) by Unicode explains what `one`,
  `few`, `many` and the others mean, and links to a table of all languages.
- [Intl.PluralRules](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/PluralRules)
  on MDN describes the browser function that picks the form.

## What needs no translation

Dates, month and weekday names, and lists like "2 bookings and 1 stay" come from the browser's `Intl`.
Place categories are shown as they are named in TREK.

## Booking types

TREK does not pass its booking types or their names to plugins, so the `bookingType.*` texts are a
copy that has to be updated by hand when TREK adds or renames a type. Until then a new type shows up
under its internal name, such as `cable_car`. In the TREK repository, the list is in
`shared/src/reservation/reservation-types.ts` and TREK's own words for each language are in
`shared/src/i18n/<language>/reservations.ts`. That folder uses TREK's short codes, such as `br` and
`gr`.

## When the plugin changes

Views never contain text of their own. They call `t('key')`, or `t('key', { name })` when the text has
placeholders. The helpers in `index.ts` are for values that need more than a lookup, such as dates and
day ranges, and are built on `t()` and the browser's `Intl`.

| Change | What to do |
| --- | --- |
| New text | Add it to `en.ts`. Other languages can follow later. |
| New meaning of a text | Change `en.ts` and check the other languages: nothing reports an outdated translation. |
| Text renamed or removed | Do the same in every language file. The typecheck names the places. |
| New validation code or leg colour | Add `issue.<code>` or `color.<label>` to `en.ts`. The typecheck asks for it. |
| New booking type in TREK | See above. Nothing reports it. |
| New date format | Add a small helper next to `shortDate` in `index.ts`. No texts needed. |

## Not translated yet

Texts built on the server: the day plan banners, the trip card badge, the PDF section and the MCP
tools. The tab's name comes from `trek-plugin.json`.
