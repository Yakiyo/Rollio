import type {
  AttendanceRecord,
  AttendanceSource,
  AttendanceStatus,
} from '@/types/models';
import { getDatabase, runInTransaction, runWrite } from './database';

interface AttendanceRow {
  id: number;
  tuition_id: string;
  cycle_number: number;
  date: string;
  status: AttendanceStatus;
  completed_at: string | null;
  source: AttendanceSource;
}

function mapAttendanceRow(row: AttendanceRow): AttendanceRecord {
  return {
    id: row.id,
    tuitionId: row.tuition_id,
    cycleNumber: row.cycle_number,
    date: row.date,
    status: row.status,
    completedAt: row.completed_at,
    source: row.source,
  };
}

export async function listAttendanceByTuition(tuitionId: string): Promise<AttendanceRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<AttendanceRow>(
    `SELECT id, tuition_id, cycle_number, date, status, completed_at, source
     FROM attendance_records
     WHERE tuition_id = ?
     ORDER BY date DESC, id DESC`,
    [tuitionId]
  );
  return rows.map(mapAttendanceRow);
}

export async function listAllAttendance(): Promise<AttendanceRecord[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<AttendanceRow>(
    `SELECT id, tuition_id, cycle_number, date, status, completed_at, source
     FROM attendance_records
     ORDER BY date DESC, id DESC`
  );
  return rows.map(mapAttendanceRow);
}

export async function listAttendanceForMonth(
  tuitionId: string,
  year: number,
  monthIndex: number
): Promise<AttendanceRecord[]> {
  const db = await getDatabase();
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-%`;
  const rows = await db.getAllAsync<AttendanceRow>(
    `SELECT id, tuition_id, cycle_number, date, status, completed_at, source
     FROM attendance_records
     WHERE tuition_id = ? AND date LIKE ?
     ORDER BY date ASC, id ASC`,
    [tuitionId, monthPrefix]
  );
  return rows.map(mapAttendanceRow);
}

export async function getAttendanceForDate(
  tuitionId: string,
  dateKey: string
): Promise<AttendanceRecord | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<AttendanceRow>(
    `SELECT id, tuition_id, cycle_number, date, status, completed_at, source
     FROM attendance_records
     WHERE tuition_id = ? AND date = ?`,
    [tuitionId, dateKey]
  );
  return row ? mapAttendanceRow(row) : null;
}

export interface UpsertAttendanceParams {
  tuitionId: string;
  date: string;
  status: AttendanceStatus;
  completedAt: string | null;
  source: AttendanceSource;
}

/**
 * Inserts or updates an attendance record for (tuitionId, date).
 * Existing rows preserve their original `cycle_number`; new rows receive
 * the tuition's `current_cycle`.
 */
export async function upsertAttendance({
  tuitionId,
  date,
  status,
  completedAt,
  source,
}: UpsertAttendanceParams): Promise<AttendanceRecord> {
  const db = await getDatabase();

  await runInTransaction(db, async (txn) => {
    const existing = await txn.getFirstAsync<{ id: number }>(
      `SELECT id FROM attendance_records WHERE tuition_id = ? AND date = ?`,
      [tuitionId, date]
    );

    if (existing) {
      await txn.runAsync(
        `UPDATE attendance_records
         SET status = ?, completed_at = ?, source = ?
         WHERE id = ?`,
        [status, completedAt, source, existing.id]
      );
      return;
    }

    const tuition = await txn.getFirstAsync<{ current_cycle: number }>(
      `SELECT current_cycle FROM tuitions WHERE id = ?`,
      [tuitionId]
    );
    if (!tuition) {
      throw new Error(`Tuition "${tuitionId}" not found`);
    }

    await txn.runAsync(
      `INSERT INTO attendance_records (
        tuition_id, cycle_number, date, status, completed_at, source
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [tuitionId, tuition.current_cycle, date, status, completedAt, source]
    );
  });

  const saved = await getAttendanceForDate(tuitionId, date);
  if (!saved) {
    throw new Error(`Failed to load attendance record for "${tuitionId}" on "${date}"`);
  }
  return saved;
}

export async function clearAttendance(tuitionId: string, dateKey: string): Promise<void> {
  const db = await getDatabase();
  await runWrite(() =>
    db.runAsync(`DELETE FROM attendance_records WHERE tuition_id = ? AND date = ?`, [
      tuitionId,
      dateKey,
    ])
  );
}

/**
 * Puts a record back exactly as it was, including its original cycle.
 * Used by undo: re-marking would move a past-cycle class into the current one.
 */
export async function restoreAttendance(record: AttendanceRecord): Promise<void> {
  const db = await getDatabase();
  await runWrite(() =>
    db.runAsync(
      `INSERT INTO attendance_records (
        tuition_id, cycle_number, date, status, completed_at, source
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(tuition_id, date) DO UPDATE SET
        cycle_number = excluded.cycle_number,
        status = excluded.status,
        completed_at = excluded.completed_at,
        source = excluded.source`,
      [
        record.tuitionId,
        record.cycleNumber,
        record.date,
        record.status,
        record.completedAt,
        record.source,
      ]
    )
  );
}
