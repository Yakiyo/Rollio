import { selectOverflowRecordIds } from '@/domain/cycleLogic';
import type {
  AttendanceRecord,
  AttendanceSource,
  AttendanceStatus,
  ScheduleMode,
  Tuition,
  TuitionDraft,
  TuitionSchedule,
  Weekday,
} from '@/types/models';
import { getDatabase, runInTransaction, runWrite } from './database';

interface TuitionRow {
  id: string;
  name: string;
  color: string;
  target_classes: number;
  current_cycle: number;
  schedule_mode: ScheduleMode;
  uniform_end_time: string | null;
  reminder_enabled: number;
  created_at: string;
}

interface TuitionScheduleRow {
  id: number;
  tuition_id: string;
  day_of_week: number;
  end_time: string;
}

interface AttendanceRowForOverflow {
  id: number;
  tuition_id: string;
  cycle_number: number;
  date: string;
  status: AttendanceStatus;
  completed_at: string | null;
  source: AttendanceSource;
}

function generateTuitionId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `tuition_${Date.now()}_${randomPart}`;
}

function mapScheduleRow(row: TuitionScheduleRow): TuitionSchedule {
  return {
    id: row.id,
    tuitionId: row.tuition_id,
    dayOfWeek: row.day_of_week as Weekday,
    endTime: row.end_time,
  };
}

function mapTuitionRow(row: TuitionRow, schedules: TuitionSchedule[]): Tuition {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    targetClasses: row.target_classes,
    currentCycle: row.current_cycle,
    scheduleMode: row.schedule_mode,
    uniformEndTime: row.uniform_end_time,
    reminderEnabled: row.reminder_enabled === 1,
    createdAt: row.created_at,
    schedules,
  };
}

function normalizeSchedules(draft: TuitionDraft): { dayOfWeek: Weekday; endTime: string }[] {
  const byDay = new Map<Weekday, string>();
  for (const item of draft.schedules) {
    const endTime =
      draft.scheduleMode === 'uniform' && draft.uniformEndTime
        ? draft.uniformEndTime
        : item.endTime;
    byDay.set(item.dayOfWeek, endTime);
  }
  return Array.from(byDay.entries())
    .sort(([a], [b]) => a - b)
    .map(([dayOfWeek, endTime]) => ({ dayOfWeek, endTime }));
}

export async function listTuitions(): Promise<Tuition[]> {
  const db = await getDatabase();
  const tuitionRows = await db.getAllAsync<TuitionRow>(
    `SELECT id, name, color, target_classes, current_cycle, schedule_mode,
            uniform_end_time, reminder_enabled, created_at
     FROM tuitions
     ORDER BY created_at ASC, id ASC`
  );

  if (tuitionRows.length === 0) {
    return [];
  }

  const scheduleRows = await db.getAllAsync<TuitionScheduleRow>(
    `SELECT id, tuition_id, day_of_week, end_time
     FROM tuition_schedules
     ORDER BY day_of_week ASC`
  );

  const schedulesByTuition = new Map<string, TuitionSchedule[]>();
  for (const row of scheduleRows) {
    const list = schedulesByTuition.get(row.tuition_id) ?? [];
    list.push(mapScheduleRow(row));
    schedulesByTuition.set(row.tuition_id, list);
  }

  return tuitionRows.map((row) => mapTuitionRow(row, schedulesByTuition.get(row.id) ?? []));
}

export async function getTuitionById(id: string): Promise<Tuition | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<TuitionRow>(
    `SELECT id, name, color, target_classes, current_cycle, schedule_mode,
            uniform_end_time, reminder_enabled, created_at
     FROM tuitions
     WHERE id = ?`,
    [id]
  );

  if (!row) {
    return null;
  }

  const scheduleRows = await db.getAllAsync<TuitionScheduleRow>(
    `SELECT id, tuition_id, day_of_week, end_time
     FROM tuition_schedules
     WHERE tuition_id = ?
     ORDER BY day_of_week ASC`,
    [id]
  );

  return mapTuitionRow(row, scheduleRows.map(mapScheduleRow));
}

export async function createTuition(draft: TuitionDraft): Promise<Tuition> {
  const db = await getDatabase();
  const id = generateTuitionId();
  const createdAt = new Date().toISOString();
  const normalizedSchedules = normalizeSchedules(draft);
  const uniformEndTime = draft.scheduleMode === 'uniform' ? draft.uniformEndTime : null;

  await runInTransaction(db, async (txn) => {
    await txn.runAsync(
      `INSERT INTO tuitions (
        id, name, color, target_classes, current_cycle,
        schedule_mode, uniform_end_time, reminder_enabled, created_at
      ) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)`,
      [
        id,
        draft.name.trim(),
        draft.color,
        draft.targetClasses,
        draft.scheduleMode,
        uniformEndTime,
        draft.reminderEnabled ? 1 : 0,
        createdAt,
      ]
    );

    for (const schedule of normalizedSchedules) {
      await txn.runAsync(
        `INSERT INTO tuition_schedules (tuition_id, day_of_week, end_time)
         VALUES (?, ?, ?)`,
        [id, schedule.dayOfWeek, schedule.endTime]
      );
    }
  });

  const created = await getTuitionById(id);
  if (!created) {
    throw new Error(`Failed to load newly created tuition "${id}"`);
  }
  return created;
}

export async function updateTuition(id: string, draft: TuitionDraft): Promise<Tuition | null> {
  const db = await getDatabase();
  const existing = await getTuitionById(id);
  if (!existing) {
    return null;
  }

  const normalizedSchedules = normalizeSchedules(draft);
  const uniformEndTime = draft.scheduleMode === 'uniform' ? draft.uniformEndTime : null;

  await runInTransaction(db, async (txn) => {
    await txn.runAsync(
      `UPDATE tuitions
       SET name = ?, color = ?, target_classes = ?, schedule_mode = ?,
           uniform_end_time = ?, reminder_enabled = ?
       WHERE id = ?`,
      [
        draft.name.trim(),
        draft.color,
        draft.targetClasses,
        draft.scheduleMode,
        uniformEndTime,
        draft.reminderEnabled ? 1 : 0,
        id,
      ]
    );

    await txn.runAsync(`DELETE FROM tuition_schedules WHERE tuition_id = ?`, [id]);

    for (const schedule of normalizedSchedules) {
      await txn.runAsync(
        `INSERT INTO tuition_schedules (tuition_id, day_of_week, end_time)
         VALUES (?, ?, ?)`,
        [id, schedule.dayOfWeek, schedule.endTime]
      );
    }
  });

  return getTuitionById(id);
}

export async function deleteTuition(id: string): Promise<void> {
  const db = await getDatabase();
  await runWrite(() => db.runAsync(`DELETE FROM tuitions WHERE id = ?`, [id]));
}

/**
 * Advances a tuition's active cycle by 1 inside a single transaction.
 * When `carryOverOverflow` is true, the newest overflow attended records
 * (beyond `targetClasses`) are reassigned from the old cycle to the new cycle.
 * Pass `expectedCycle` (the cycle the user is closing) so that a repeated tap
 * cannot skip a cycle.
 */
export async function startNextCycle(
  tuitionId: string,
  carryOverOverflow: boolean,
  expectedCycle?: number
): Promise<Tuition> {
  const db = await getDatabase();

  await runInTransaction(db, async (txn) => {
    const tuitionRow = await txn.getFirstAsync<TuitionRow>(
      `SELECT id, name, color, target_classes, current_cycle, schedule_mode,
              uniform_end_time, reminder_enabled, created_at
       FROM tuitions
       WHERE id = ?`,
      [tuitionId]
    );

    if (!tuitionRow) {
      throw new Error(`Tuition "${tuitionId}" not found`);
    }

    const oldCycle = tuitionRow.current_cycle;
    if (expectedCycle !== undefined && oldCycle !== expectedCycle) {
      return;
    }
    const nextCycle = oldCycle + 1;

    if (carryOverOverflow) {
      const cycleRows = await txn.getAllAsync<AttendanceRowForOverflow>(
        `SELECT id, tuition_id, cycle_number, date, status, completed_at, source
         FROM attendance_records
         WHERE tuition_id = ? AND cycle_number = ? AND status = 'attended'`,
        [tuitionId, oldCycle]
      );

      const records: AttendanceRecord[] = cycleRows.map((row) => ({
        id: row.id,
        tuitionId: row.tuition_id,
        cycleNumber: row.cycle_number,
        date: row.date,
        status: row.status,
        completedAt: row.completed_at,
        source: row.source,
      }));

      const overflowIds = selectOverflowRecordIds(records, oldCycle, tuitionRow.target_classes);
      for (const recordId of overflowIds) {
        await txn.runAsync(
          `UPDATE attendance_records SET cycle_number = ? WHERE id = ?`,
          [nextCycle, recordId]
        );
      }
    }

    await txn.runAsync(`UPDATE tuitions SET current_cycle = ? WHERE id = ?`, [
      nextCycle,
      tuitionId,
    ]);
  });

  const updated = await getTuitionById(tuitionId);
  if (!updated) {
    throw new Error(`Tuition "${tuitionId}" not found after cycle update`);
  }
  return updated;
}
