import { clear, el } from '../dom';
import { handovers } from '../../src/shared/drift';
import { colorFill } from '../../src/shared/palette';
import { dateParts, daysInMonth, mondayIndex } from '../../src/shared/format';
import { monthLabel, shortDate, t, weekdays } from '../i18n';
import type { OverviewDay, OverviewPayload, SegmentView } from '../../src/shared/types';

/**
 * The calendar is where a leg's colour finally lands on individual days.
 *
 * TREK's day plan cannot be tinted from a plugin — the only hook that reaches it
 * renders a fixed row and the tone just colours an icon — so this tab is the one
 * surface where "which leg is this day in?" can be answered at a glance.
 */

export interface CalendarCell {
  /** Day-of-month, or null for the blanks that align the first week. */
  date: number | null;
  /** 1-based trip day position, or null when the date is outside the trip. */
  pos: number | null;
  segment: SegmentView | null;
  /** On a travel day (#10), the leg reached; `segment` is then the leg being left. */
  next: SegmentView | null;
  day: OverviewDay | null;
}

export interface CalendarMonth {
  key: string;
  label: string;
  cells: CalendarCell[];
}

/**
 * Which leg owns each day position. On a travel day that is the leg being left:
 * the first leg to claim a day keeps it, as the host does with day tints.
 */
export function segmentByPosition(segments: readonly SegmentView[], dayCount: number): Array<SegmentView | null> {
  const owner: Array<SegmentView | null> = new Array(dayCount).fill(null);
  for (const view of segments) {
    if (view.effStart === null || view.effEnd === null) continue;
    for (let pos = view.effStart; pos <= view.effEnd; pos++) owner[pos - 1] ??= view;
  }
  return owner;
}

/** The leg reached on each travel day, null on every other day. */
export function nextByPosition(segments: readonly SegmentView[], dayCount: number): Array<SegmentView | null> {
  const next: Array<SegmentView | null> = new Array(dayCount).fill(null);
  const handover = handovers(segments);
  for (const view of segments) {
    const to = handover.get(view.id)?.to;
    if (to && view.effEnd !== null && view.effEnd <= dayCount) next[view.effEnd - 1] = to;
  }
  return next;
}

/**
 * Lay the trip out as whole calendar months.
 *
 * Every date of each touched month gets a cell — not just the trip's own days —
 * so the grid reads like a real calendar and it is obvious where the trip starts
 * and ends within the month. Returns [] when the trip has no dates at all, which
 * is legal in TREK (`days.date` is nullable) and handled by the ordinal
 * fallback.
 */
export function buildMonths(data: OverviewPayload): CalendarMonth[] {
  const owner = segmentByPosition(data.segments, data.dayCount);
  const reached = nextByPosition(data.segments, data.dayCount);

  const byDate = new Map<string, { day: OverviewDay; segment: SegmentView | null; next: SegmentView | null }>();
  for (const day of data.days) {
    if (!day.date) continue;
    byDate.set(day.date.slice(0, 10), {
      day,
      segment: owner[day.pos - 1] ?? null,
      next: reached[day.pos - 1] ?? null,
    });
  }
  if (byDate.size === 0) return [];

  const months = new Map<string, { y: number; m: number }>();
  for (const key of byDate.keys()) {
    const parts = dateParts(key);
    if (!parts) continue;
    months.set(`${parts.y}-${String(parts.m).padStart(2, '0')}`, { y: parts.y, m: parts.m });
  }

  return [...months.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, { y, m }]) => {
      const cells: CalendarCell[] = [];
      for (let i = 0; i < mondayIndex(y, m, 1); i++) {
        cells.push({ date: null, pos: null, segment: null, next: null, day: null });
      }

      for (let date = 1; date <= daysInMonth(y, m); date++) {
        const iso = `${y}-${String(m).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
        const hit = byDate.get(iso);
        cells.push({
          date,
          pos: hit ? hit.day.pos : null,
          segment: hit ? hit.segment : null,
          next: hit ? hit.next : null,
          day: hit ? hit.day : null,
        });
      }
      return { key, label: monthLabel(y, m), cells };
    });
}

function cellNode(cell: CalendarCell, selectedId: number | null, onOpen: (id: number) => void): HTMLElement {
  if (cell.date === null) return el('div', { class: 'seg-cal-cell seg-cal-cell--pad' });

  // A date inside a month the trip touches, but not itself part of the trip.
  if (cell.pos === null) {
    return el('div', { class: 'seg-cal-cell seg-cal-cell--outside' }, [
      el('span', { class: 'seg-cal-date', text: String(cell.date) }),
    ]);
  }

  const { segment, next } = cell;
  const title = [
    segment ? (next ? t('travelDayTitle', { from: segment.name, to: next.name }) : segment.name) : t('notInAnyLeg'),
    t('day', { day: cell.pos }),
    shortDate(cell.day?.date ?? null),
    cell.day?.title,
    cell.day?.assignmentCount ? t('places', { count: cell.day.assignmentCount }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // With a leg open, its days are ringed and the rest recede — so the panel
  // below is unambiguously about the highlighted days. A travel day belongs to
  // both of its legs.
  const selected = segment !== null && (segment.id === selectedId || next?.id === selectedId);
  const dimmed = selectedId !== null && !selected;
  // A travel day opens the leg being left, or, when that one is already open, the
  // leg being reached — so both are a click away from the same cell.
  const target = next && segment?.id === selectedId ? next : segment;

  const node = el(segment ? 'button' : 'div', {
    class: [
      'seg-cal-cell seg-cal-cell--in',
      segment ? '' : 'seg-cal-cell--bare',
      next ? 'seg-cal-cell--travel' : '',
      selected ? 'seg-cal-cell--sel' : '',
      dimmed ? 'seg-cal-cell--dim' : '',
    ]
      .filter(Boolean)
      .join(' '),
    title,
    ...(segment ? { attrs: { type: 'button', 'aria-label': title } } : {}),
    ...(segment ? { style: cellStyle(segment, next) } : {}),
    ...(target ? { on: { click: () => onOpen(target.id) } } : {}),
  }, [
    el('span', { class: 'seg-cal-date', text: String(cell.date) }),
    el('span', { class: 'seg-cal-pos', text: t('dayShort', { day: cell.pos }) }),
    cell.day?.assignmentCount
      ? el('span', {
          class: 'seg-cal-dots',
          text: '•'.repeat(Math.min(cell.day.assignmentCount, 4)),
        })
      : null,
  ]);

  return node;
}

/**
 * A leg's tint and rail. A travel day is split on the diagonal, the leg being
 * left in the top-left half and on the left rail, the leg being reached in the
 * bottom-right half, so it reads left to right in the direction of travel.
 */
function cellStyle(segment: SegmentView, next: SegmentView | null): Partial<CSSStyleDeclaration> {
  if (!next) return { backgroundColor: colorFill(segment.color, 0.18), borderColor: segment.color };
  return {
    backgroundColor: 'transparent',
    backgroundImage: `linear-gradient(135deg, ${colorFill(segment.color, 0.18)} 50%, ${colorFill(next.color, 0.18)} 50%)`,
    borderColor: `${segment.color} ${next.color} ${next.color} ${segment.color}`,
  };
}

/** Colour key, so a cell's tint is readable without hovering. */
export function renderLegend(
  node: HTMLElement,
  segments: readonly SegmentView[],
  selectedId: number | null,
  onOpen: (id: number) => void,
): void {
  clear(node);
  for (const view of segments) {
    if (view.effStart === null) continue;
    node.append(
      el('button', {
        class: `seg-legend-item${view.id === selectedId ? ' seg-legend-item--on' : ''}`,
        attrs: { type: 'button' },
        title: t('openLeg', { name: view.name }),
        on: { click: () => onOpen(view.id) },
      }, [
          el('span', { class: 'seg-legend-dot', style: { backgroundColor: view.color } }),
        el('span', { text: view.name }),
        el('span', { class: 'trek-faint', text: t('lengthShort', { count: view.effLength }) }),
      ]),
    );
  }
}

/**
 * Fallback for a trip whose days have no dates yet: a plain seven-across grid of
 * ordinals. Still answers "which leg is day 34 in", which is the point.
 */
function renderOrdinalGrid(
  node: HTMLElement,
  data: OverviewPayload,
  selectedId: number | null,
  onOpen: (id: number) => void,
): void {
  const owner = segmentByPosition(data.segments, data.dayCount);
  const reached = nextByPosition(data.segments, data.dayCount);
  const grid = el('div', { class: 'seg-cal-grid' });

  for (let pos = 1; pos <= data.dayCount; pos++) {
    grid.append(
      cellNode(
        { date: pos, pos, segment: owner[pos - 1] ?? null, next: reached[pos - 1] ?? null, day: data.days[pos - 1] ?? null },
        selectedId,
        onOpen,
      ),
    );
  }

  node.append(
    el('p', { class: 'trek-faint seg-hint', text: t('noDates') }),
    grid,
  );
}

export function renderCalendar(
  node: HTMLElement,
  data: OverviewPayload,
  selectedId: number | null,
  onOpen: (id: number) => void,
): void {
  clear(node);

  if (data.dayCount === 0) {
    node.append(el('p', { class: 'trek-muted', text: t('noDays') }));
    return;
  }

  const months = buildMonths(data);
  if (months.length === 0) {
    renderOrdinalGrid(node, data, selectedId, onOpen);
    return;
  }

  for (const month of months) {
    const head = el('div', { class: 'seg-cal-month-head' }, [
      el('span', { class: 'trek-title', text: month.label }),
    ]);

    const weekdayRow = el('div', { class: 'seg-cal-grid seg-cal-weekdays' });
    for (const name of weekdays()) weekdayRow.append(el('span', { class: 'trek-faint', text: name }));

    const grid = el('div', { class: 'seg-cal-grid' });
    for (const cell of month.cells) grid.append(cellNode(cell, selectedId, onOpen));

    node.append(el('div', { class: 'seg-cal-month' }, [head, weekdayRow, grid]));
  }
}
