import { hexForTone, isTone, normalizeHexColor, toneForColor } from '../shared/palette';
import { MAX_SEGMENTS_PER_TRIP } from '../shared/limits';
import { MAX_LEGS_PER_DAY } from '../shared/validate';
import type { PluginContext } from '../shared/host-types';
import type { SegmentInput, SegmentRow } from '../shared/types';

/**
 * The only file in the plugin that contains SQL.
 *
 * Every statement is an exported constant, for two reasons: `createMockHost`'s
 * db stub resolves `query()` by exact SQL string, so tests can only stub what
 * they can name; and a single test can run the host's forbidden-keyword regex
 * over all of them at once (ATTACH/DETACH/VACUUM/PRAGMA/RECURSIVE/
 * LOAD_EXTENSION are rejected outright by plugin-data.service.ts:28).
 *
 * Only anonymous `?` placeholders: `trek-plugin dev` runs node:sqlite while
 * production runs better-sqlite3, and the two disagree about `?N` and array
 * binding.
 */
const COLUMNS = 'id, trip_id, name, color, tone, start_day, end_day, created_at, updated_at';

export const SQL_LIST = `SELECT ${COLUMNS} FROM segments WHERE trip_id = ? ORDER BY start_day ASC, end_day ASC, id ASC`;

export const SQL_GET = `SELECT ${COLUMNS} FROM segments WHERE trip_id = ? AND id = ?`;

export const SQL_COUNT = 'SELECT COUNT(*) AS n FROM segments WHERE trip_id = ?';

export const SQL_DELETE = 'DELETE FROM segments WHERE trip_id = ? AND id = ?';

/**
 * validate.ts's findOverlap, restated in SQL: no other leg may overlap the new
 * range except by sharing a travel day with it (its last day is our first, or its
 * first day is our last), and neither end day may already hold two legs. Only the
 * two end days can be shared, so checking those two is enough.
 *
 * `self` adds `id <> ?` to every subquery, so an edited row never collides with
 * itself. Bind with guardParams, in this order.
 */
function freeGuard(self: boolean): string {
  const scope = self ? 'trip_id = ? AND id <> ?' : 'trip_id = ?';
  return `NOT EXISTS (SELECT 1 FROM segments WHERE ${scope} AND start_day <= ? AND end_day >= ?
      AND NOT ((end_day = ? AND start_day < ?) OR (start_day = ? AND ? < end_day)))
  AND (SELECT COUNT(*) FROM segments WHERE ${scope} AND start_day <= ? AND end_day >= ?) < ?
  AND (SELECT COUNT(*) FROM segments WHERE ${scope} AND start_day <= ? AND end_day >= ?) < ?`;
}

function guardParams(tripId: number, input: SegmentInput, selfId?: number): unknown[] {
  const scope = selfId === undefined ? [tripId] : [tripId, selfId];
  const s = input.start_day;
  const e = input.end_day;
  return [
    ...scope, e, s, s, e, e, s,
    ...scope, s, s, MAX_LEGS_PER_DAY,
    ...scope, e, e, MAX_LEGS_PER_DAY,
  ];
}

/**
 * Insert only if the trip is under its segment limit AND the range is free.
 *
 * Doing both checks inside the statement makes the write atomic — a read-then-
 * write would let two tabs both pass validation and then both insert. Zero rows
 * returned means one of the guards refused, which the caller turns into a
 * 409 (disambiguating with SQL_COUNT only to log the reason).
 */
export const SQL_INSERT_IF_FREE = `INSERT INTO segments (trip_id, name, color, tone, start_day, end_day)
SELECT ?, ?, ?, ?, ?, ?
WHERE (SELECT COUNT(*) FROM segments WHERE trip_id = ?) < ?
  AND ${freeGuard(false)}
RETURNING ${COLUMNS}`;

/** Same guard, minus the count, and excluding the row being edited. */
export const SQL_UPDATE_IF_FREE = `UPDATE segments
SET name = ?, color = ?, tone = ?, start_day = ?, end_day = ?, updated_at = datetime('now')
WHERE id = ? AND trip_id = ?
  AND ${freeGuard(true)}
RETURNING ${COLUMNS}`;

/**
 * One statement for every trip on the dashboard. The trip-card hook gets up to
 * 60 ids and has a 5s budget against an RPC limit that rejects rather than
 * queues, so per-trip queries are not an option.
 */
export function sqlListForTrips(count: number): string {
  const placeholders = new Array(count).fill('?').join(', ');
  return `SELECT trip_id, name, color, tone, start_day, end_day FROM segments WHERE trip_id IN (${placeholders}) ORDER BY trip_id ASC, start_day ASC, id ASC`;
}

/** Narrow a raw sqlite row, dropping anything malformed rather than trusting it. */
export function toSegmentRow(raw: unknown): SegmentRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const id = Number(r['id']);
  const tripId = Number(r['trip_id']);
  const startDay = Number(r['start_day']);
  const endDay = Number(r['end_day']);
  if (!Number.isInteger(id) || !Number.isInteger(tripId)) return null;
  if (!Number.isInteger(startDay) || !Number.isInteger(endDay)) return null;

  const tone = isTone(r['tone']) ? r['tone'] : 'default';
  return {
    id,
    trip_id: tripId,
    name: String(r['name'] ?? ''),
    color: normalizeHexColor(r['color']) ?? hexForTone(tone),
    tone,
    start_day: startDay,
    end_day: endDay,
    created_at: String(r['created_at'] ?? ''),
    updated_at: String(r['updated_at'] ?? ''),
  };
}

function rows(raw: unknown[]): SegmentRow[] {
  const out: SegmentRow[] = [];
  for (const r of raw) {
    const row = toSegmentRow(r);
    if (row) out.push(row);
  }
  return out;
}

export async function listSegments(ctx: PluginContext, tripId: number): Promise<SegmentRow[]> {
  return rows(await ctx.db.query(SQL_LIST, tripId));
}

export async function getSegment(ctx: PluginContext, tripId: number, id: number): Promise<SegmentRow | null> {
  const found = rows(await ctx.db.query(SQL_GET, tripId, id));
  return found[0] ?? null;
}

export async function countSegments(ctx: PluginContext, tripId: number): Promise<number> {
  const result = await ctx.db.query<{ n: number }>(SQL_COUNT, tripId);
  return Number(result[0]?.n ?? 0);
}

/** Returns the created row, or null when the atomic guard refused. */
export async function insertSegmentIfFree(
  ctx: PluginContext,
  tripId: number,
  input: SegmentInput,
): Promise<SegmentRow | null> {
  const created = await ctx.db.query(
    SQL_INSERT_IF_FREE,
    tripId,
    input.name,
    input.color,
    toneForColor(input.color),
    input.start_day,
    input.end_day,
    tripId,
    MAX_SEGMENTS_PER_TRIP,
    ...guardParams(tripId, input),
  );
  return rows(created)[0] ?? null;
}

/** Returns the updated row, or null when the row is missing or the range collides. */
export async function updateSegmentIfFree(
  ctx: PluginContext,
  tripId: number,
  id: number,
  input: SegmentInput,
): Promise<SegmentRow | null> {
  const updated = await ctx.db.query(
    SQL_UPDATE_IF_FREE,
    input.name,
    input.color,
    toneForColor(input.color),
    input.start_day,
    input.end_day,
    id,
    tripId,
    ...guardParams(tripId, input, id),
  );
  return rows(updated)[0] ?? null;
}

export async function deleteSegment(ctx: PluginContext, tripId: number, id: number): Promise<boolean> {
  const { changes } = await ctx.db.exec(SQL_DELETE, tripId, id);
  return changes > 0;
}

export interface TripSegmentSummary {
  trip_id: number;
  name: string;
}

/** One query for every visible trip card. Returns [] for an empty id list. */
export async function listSegmentsForTrips(ctx: PluginContext, tripIds: number[]): Promise<TripSegmentSummary[]> {
  if (tripIds.length === 0) return [];

  const raw = await ctx.db.query(sqlListForTrips(tripIds.length), ...tripIds);
  const out: TripSegmentSummary[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const tripId = Number(r['trip_id']);
    if (!Number.isInteger(tripId)) continue;
    out.push({ trip_id: tripId, name: String(r['name'] ?? '') });
  }
  return out;
}
