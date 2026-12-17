import type { HostDay } from './host-types';
import type { DayIndex, DayRange, SegmentRow, SegmentView } from './types';

/**
 * Build the ordinal index for a trip's days.
 *
 * Positions are 1-based array positions, deliberately NOT `day_number`:
 * `DaysService.remove()` is a bare DELETE with no renumber, so day_number
 * develops permanent gaps, while the planner labels each day by its array index
 * + 1. Anchoring to positions is therefore both stable and the same "Day N" the
 * user reads on screen.
 *
 * `days` must be the array from `ctx.trips.getDays()`, which is ordered by
 * day_number ascending.
 */
export function buildDayIndex(days: HostDay[]): DayIndex {
  const posByDayId = new Map<number, number>();
  const dayIdByPos: number[] = [];
  const dateByPos: Array<string | null> = [];

  days.forEach((day, i) => {
    posByDayId.set(day.id, i + 1);
    dayIdByPos.push(day.id);
    dateByPos.push(day.date ?? null);
  });

  return { count: days.length, posByDayId, dayIdByPos, dateByPos };
}

/** Resolve one stored row against the trip's current length. */
export function resolveSegment(row: SegmentRow, dayCount: number, index: number, dateByPos?: Array<string | null>): SegmentView {
  const start = Math.max(1, row.start_day);

  if (dayCount === 0 || start > dayCount) {
    return {
      ...row,
      index,
      status: 'out_of_range',
      effStart: null,
      effEnd: null,
      effLength: 0,
      startDate: null,
      endDate: null,
    };
  }

  const effEnd = Math.min(row.end_day, dayCount);
  return {
    ...row,
    index,
    status: row.end_day > dayCount ? 'clipped' : 'ok',
    effStart: start,
    effEnd,
    effLength: effEnd - start + 1,
    startDate: dateByPos?.[start - 1] ?? null,
    endDate: dateByPos?.[effEnd - 1] ?? null,
  };
}

/**
 * Sort by start day and resolve each row. Sorting here rather than relying on SQL
 * keeps the "leg N of M" numbering consistent for every caller, including the
 * hooks that must emit their most important entries first because the host's caps
 * truncate in array order.
 *
 * The end day breaks a tie because legs can now share a travel day: a one-day leg
 * on day 5 that hands over to a leg starting on day 5 comes first. Id last, as a
 * stable tiebreak.
 */
export function resolveAll(rows: SegmentRow[], idx: DayIndex): SegmentView[] {
  return [...rows]
    .sort((a, b) => a.start_day - b.start_day || a.end_day - b.end_day || a.id - b.id)
    .map((row, i) => resolveSegment(row, idx.count, i, idx.dateByPos));
}

/** Where a leg meets its neighbours on a shared travel day (#10). */
export interface Handover {
  /** The leg left on this leg's first day, which is that leg's last. */
  from: SegmentView | null;
  /** The leg reached on this leg's last day, which is that leg's first. */
  to: SegmentView | null;
}

/**
 * The travel days of every leg, keyed by segment id. Takes resolveAll's order: a
 * pair sharing a travel day is always adjacent in it, since any leg sorted between
 * them would put a third leg on that day. Effective ranges, so a clipped leg hands
 * over only where its days still exist.
 */
export function handovers(views: readonly SegmentView[]): Map<number, Handover> {
  const out = new Map<number, Handover>();
  for (const view of views) out.set(view.id, { from: null, to: null });

  for (let i = 0; i + 1 < views.length; i++) {
    const a = views[i]!;
    const b = views[i + 1]!;
    if (a.effStart === null || a.effEnd === null || b.effStart === null || b.effEnd === null) continue;
    if (a.effEnd === b.effStart && a.effStart < b.effEnd) {
      out.get(a.id)!.to = b;
      out.get(b.id)!.from = a;
    }
  }
  return out;
}

/**
 * The days whose NIGHT a leg owns: all of them, except a last day it hands over
 * on, whose night is spent in the next leg. A one-day leg that hands over owns no
 * night at all. Decides which leg lists a stay and where a map line goes to sleep.
 */
export function legNights(view: SegmentView, handover: Handover | undefined): DayRange | null {
  if (view.effStart === null || view.effEnd === null) return null;
  const last = handover?.to ? view.effEnd - 1 : view.effEnd;
  return last >= view.effStart ? [view.effStart, last] : null;
}

/** Does an inclusive `[lo, hi]` day-position span touch this segment? */
export function spanTouches(lo: number, hi: number, view: SegmentView): boolean {
  return view.effStart !== null && view.effEnd !== null && lo <= view.effEnd && hi >= view.effStart;
}

/**
 * Day positions covered by no segment, as inclusive ranges. Gaps between legs
 * are legal, so this is a hint rather than an error — but leaving it invisible
 * is how days quietly go unplanned.
 */
export function uncoveredRanges(views: readonly SegmentView[], dayCount: number): DayRange[] {
  const covered: DayRange[] = [];
  for (const v of views) {
    if (v.effStart !== null && v.effEnd !== null) covered.push([v.effStart, v.effEnd]);
  }
  covered.sort((a, b) => a[0] - b[0]);

  const out: DayRange[] = [];
  let cursor = 1;
  for (const [lo, hi] of covered) {
    if (lo > cursor) out.push([cursor, lo - 1]);
    cursor = Math.max(cursor, hi + 1);
  }
  if (cursor <= dayCount) out.push([cursor, dayCount]);
  return out;
}

/** Total day positions covered by at least one segment. */
export function coveredDayCount(views: readonly SegmentView[], dayCount: number): number {
  return dayCount - uncoveredRanges(views, dayCount).reduce((sum, [lo, hi]) => sum + (hi - lo + 1), 0);
}
