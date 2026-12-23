import { button, chip, clear, el, muted } from '../dom';
import { shouldBlurCodes } from '../bridge';
import { toneChipClass } from '../../src/shared/palette';
import { clip } from '../../src/shared/format';
import { bookingTypeLabel, dayRangeLabel, segmentRangeLabel, shortDate, t } from '../i18n';
import type { DetailBooking, DetailDay, DetailPayload, DetailStay, SegmentView } from '../../src/shared/types';

/**
 * A leg's contents, rendered as a panel expanded IN PLACE rather than as its own
 * screen. Replacing the tab meant losing the calendar, the strip and the other
 * legs, with a single quiet link as the way back.
 *
 * Days are collapsed to one row each and their contents built only on expand: a
 * leg of a six-month trip can be 60 days of places and notes.
 */
const expanded = new Set<number>();

function dayRow(day: DetailDay): HTMLElement {
  const isOpen = expanded.has(day.id);

  const summary: string[] = [];
  if (day.places.length > 0) summary.push(t('places', { count: day.places.length }));
  if (day.notes.length > 0) summary.push(t('notes', { count: day.notes.length }));

  const heading = el('button', {
    class: 'seg-day-head',
    attrs: { type: 'button', 'aria-expanded': String(isOpen) },
    on: {
      click: (ev) => {
        const row = (ev.currentTarget as HTMLElement).parentElement;
        if (!row) return;
        if (expanded.has(day.id)) expanded.delete(day.id);
        else expanded.add(day.id);
        row.replaceWith(dayRow(day));
      },
    },
  }, [
    el('span', { class: 'seg-day-caret', text: isOpen ? '−' : '+' }),
    el('span', { class: 'seg-day-label', text: t('day', { day: day.pos }) }),
    el('span', { class: 'trek-faint', text: [shortDate(day.date), day.title].filter(Boolean).join(' · ') }),
    // Explains why this day also shows up in the neighbouring leg (#10).
    day.travel ? chip(clip(t('travelDayChip', { from: day.travel.from, to: day.travel.to }), 60)) : null,
    el('span', { class: 'trek-faint seg-day-count', text: summary.join(', ') || t('nothingPlanned') }),
  ]);

  const row = el('div', { class: 'seg-day' }, [heading]);
  if (!isOpen) return row;

  const contents = el('div', { class: 'seg-day-body' });
  for (const place of day.places) {
    contents.append(
      el('div', { class: 'seg-place' }, [
        el('span', { class: 'trek-faint seg-place-time', text: place.time ?? '' }),
        el('span', { class: 'seg-place-name', text: place.name ?? t('unnamedPlace') }),
        place.categoryName ? chip(place.categoryName) : null,
      ]),
    );
  }
  for (const note of day.notes) {
    contents.append(
      el('div', { class: 'seg-note trek-muted' }, [
        el('span', { class: 'trek-faint seg-place-time', text: note.time ?? '' }),
        el('span', { text: note.text }),
      ]),
    );
  }
  if (day.places.length === 0 && day.notes.length === 0) contents.append(muted(t('nothingPlannedForDay')));

  row.append(contents);
  return row;
}

/**
 * A confirmation code, blurred when the user asked for that.
 *
 * Rendered as its own element rather than joined into the detail line, because
 * a blur has to cover the code and nothing else. Hover reveals AND click
 * toggles, matching what TREK does in its own booking lists — hover alone would
 * leave the code unreachable on the phone surface this tab now renders on. When
 * blurring is off it is inert text and stays out of the tab order.
 */
function codeEl(code: string | null | undefined): HTMLElement | null {
  if (!code) return null;
  if (!shouldBlurCodes()) return el('span', { class: 'trek-faint', text: code });

  const node = el('button', {
    class: 'trek-faint seg-code',
    text: code,
    title: t('revealCode'),
    attrs: { type: 'button', 'aria-label': t('revealCodeLabel', { code }) },
    on: {
      click: (ev) => {
        (ev.currentTarget as HTMLElement).classList.toggle('seg-code--on');
      },
    },
  });
  return node;
}

function bookingRow(booking: DetailBooking): HTMLElement {
  const when = booking.time ? shortDate(booking.time.slice(0, 10)) : null;
  const days = dayRangeLabel(booking.fromPos, booking.toPos);

  return el('div', { class: 'trek-row seg-row' }, [
    el('div', { class: 'seg-row-main' }, [
      el('span', { class: 'seg-row-title', text: booking.title }),
      el('div', { class: 'seg-row-meta' }, [
        el('span', { class: 'trek-faint', text: [days, when].filter(Boolean).join(' · ') }),
        booking.confirmation ? el('span', { class: 'trek-faint', text: '·' }) : null,
        codeEl(booking.confirmation),
      ]),
    ]),
    el('div', { class: 'trek-cluster' }, [
      booking.type ? chip(bookingTypeLabel(booking.type)) : null,
      booking.status === 'confirmed' ? chip(t('confirmed'), toneChipClass('success')) : null,
      booking.status === 'pending' ? chip(t('pending'), toneChipClass('warn')) : null,
      // Explains why the same booking shows up under two legs.
      booking.spansLegs ? chip(t('inAnotherLeg')) : null,
    ]),
  ]);
}

function stayRow(stay: DetailStay): HTMLElement {
  const detail = [
    dayRangeLabel(stay.fromPos, stay.toPos),
    t('nights', { count: stay.nights }),
    stay.checkIn ? t('checkIn', { time: stay.checkIn }) : null,
    stay.checkOut ? t('checkOut', { time: stay.checkOut }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return el('div', { class: 'trek-row seg-row' }, [
    el('div', { class: 'seg-row-main' }, [
      el('span', { class: 'seg-row-title', text: stay.placeName ?? t('unnamedStay') }),
      el('div', { class: 'seg-row-meta' }, [
        el('span', { class: 'trek-faint', text: detail }),
        stay.confirmation ? el('span', { class: 'trek-faint', text: '·' }) : null,
        codeEl(stay.confirmation),
      ]),
      stay.bookingTitles.length > 0 ? el('span', { class: 'trek-faint', text: stay.bookingTitles.join(', ') }) : null,
    ]),
  ]);
}

function section(heading: string, count: number, rows: HTMLElement[], emptyText: string): HTMLElement {
  return el('div', { class: 'trek-stack seg-section' }, [
    el('div', { class: 'seg-section-head' }, [
      el('span', { class: 'trek-title', text: heading }),
      el('span', { class: 'trek-faint', text: String(count) }),
    ]),
    ...(rows.length > 0 ? rows : [muted(emptyText)]),
  ]);
}

/**
 * @param segment the leg from the overview, so the panel header can render
 *                immediately instead of waiting on the detail request
 * @param data    the loaded contents, or null while in flight
 */
export function renderDetailPanel(
  node: HTMLElement,
  segment: SegmentView,
  data: DetailPayload | null,
  onClose: () => void,
): void {
  clear(node);

  const range =
    segment.effStart === null || segment.effEnd === null
      ? t('legOutsideTrip')
      : segmentRangeLabel(segment.effStart, segment.effEnd, segment.startDate, segment.endDate);

  node.append(
    el('div', { class: 'seg-panel-head' }, [
      el('span', { class: 'seg-panel-rail', style: { backgroundColor: segment.color } }),
      el('div', { class: 'seg-panel-titles' }, [
        el('span', { class: 'trek-title', text: segment.name }),
        el('span', { class: 'trek-faint', text: range }),
      ]),
      // A real button, not a ghost link: this is the only way to collapse.
      button(t('close'), { variant: 'secondary', onClick: onClose, title: t('collapseLeg') }),
    ]),
  );

  if (!data) {
    node.append(muted(t('loadingLeg')));
    return;
  }

  node.append(
    section(t('scheduleHeading'), data.days.length, data.days.map(dayRow), t('scheduleEmpty')),
    section(t('bookingsHeading'), data.bookings.length, data.bookings.map(bookingRow), t('bookingsEmpty')),
    section(t('staysHeading'), data.stays.length, data.stays.map(stayRow), t('staysEmpty')),
  );
}

/** Forget which days were expanded when a different leg is opened. */
export function resetDetailExpansion(): void {
  expanded.clear();
}
