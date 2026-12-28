import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { DatabaseConnection } from '@/db/database';
import { migrateDatabase, setDatabaseForTesting } from '@/db/database';
import {
  clearAttendance,
  getAttendanceForDate,
  listAllAttendance,
  listAttendanceByTuition,
  listAttendanceForMonth,
  upsertAttendance,
} from '@/db/attendanceRepo';
import {
  createTuition,
  deleteTuition,
  getTuitionById,
  listTuitions,
  startNextCycle,
  updateTuition,
} from '@/db/tuitionRepo';
import type { TuitionDraft } from '@/types/models';

interface NodeSqliteStatement {
  run: (...params: unknown[]) => { changes: number | bigint; lastInsertRowid: number | bigint };
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
}

interface NodeSqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => NodeSqliteStatement;
  close: () => void;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => NodeSqliteDatabase;
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
}));

function createInMemoryConnection(): { db: NodeSqliteDatabase; conn: DatabaseConnection } {
  const db = new DatabaseSync(':memory:');

  const toParams = (args: unknown[]): unknown[] => {
    if (args.length === 1 && Array.isArray(args[0])) {
      return args[0];
    }
    return args;
  };

  const conn: DatabaseConnection = {
    async execAsync(source: string) {
      db.exec(source);
    },
    async runAsync(source: string, ...args: unknown[]) {
      const stmt = db.prepare(source);
      const result = stmt.run(...(toParams(args) as never[]));
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    async getFirstAsync<T>(source: string, ...args: unknown[]): Promise<T | null> {
      const stmt = db.prepare(source);
      const row = stmt.get(...(toParams(args) as never[])) as T | undefined;
      return row ?? null;
    },
    async getAllAsync<T>(source: string, ...args: unknown[]): Promise<T[]> {
      const stmt = db.prepare(source);
      return stmt.all(...(toParams(args) as never[])) as T[];
    },
    async withTransactionAsync(task) {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    async withExclusiveTransactionAsync(task) {
      db.exec('BEGIN IMMEDIATE');
      try {
        await task(conn as never);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };

  return { db, conn };
}

function makeDraft(overrides: Partial<TuitionDraft> = {}): TuitionDraft {
  return {
    name: 'Physics',
    color: '#2563EB',
    targetClasses: 2,
    scheduleMode: 'uniform',
    uniformEndTime: '17:30',
    reminderEnabled: true,
    schedules: [
      { dayOfWeek: 0, endTime: '17:30' },
      { dayOfWeek: 2, endTime: '17:30' },
    ],
    ...overrides,
  };
}

describe('SQLite repositories (in-memory SQLite)', () => {
  let rawDb: NodeSqliteDatabase;

  beforeEach(async () => {
    const setup = createInMemoryConnection();
    rawDb = setup.db;
    await migrateDatabase(setup.conn);
    setDatabaseForTesting(setup.conn);
  });

  afterEach(() => {
    setDatabaseForTesting(null);
    rawDb.close();
  });

  test('creates, lists, updates, and deletes tuitions with schedules transactionally', async () => {
    const created = await createTuition(
      makeDraft({
        name: '  Math  ',
        schedules: [
          { dayOfWeek: 4, endTime: '16:00' },
          { dayOfWeek: 1, endTime: '16:00' },
        ],
      })
    );

    expect(created.name).toBe('Math');
    expect(created.currentCycle).toBe(1);
    expect(created.schedules.map((s) => s.dayOfWeek)).toEqual([1, 4]);
    expect(created.schedules.every((s) => s.endTime === '17:30')).toBe(true);

    const all = await listTuitions();
    expect(all).toHaveLength(1);
    expect(all[0].id).toBe(created.id);

    const updated = await updateTuition(
      created.id,
      makeDraft({
        name: 'Math Custom',
        scheduleMode: 'custom',
        uniformEndTime: null,
        reminderEnabled: false,
        targetClasses: 8,
        schedules: [
          { dayOfWeek: 2, endTime: '18:00' },
          { dayOfWeek: 5, endTime: '19:15' },
        ],
      })
    );

    expect(updated?.name).toBe('Math Custom');
    expect(updated?.scheduleMode).toBe('custom');
    expect(updated?.uniformEndTime).toBeNull();
    expect(updated?.reminderEnabled).toBe(false);
    expect(updated?.schedules.map((s) => ({ d: s.dayOfWeek, t: s.endTime }))).toEqual([
      { d: 2, t: '18:00' },
      { d: 5, t: '19:15' },
    ]);

    expect(await updateTuition('missing-id', makeDraft())).toBeNull();

    await upsertAttendance({
      tuitionId: created.id,
      date: '2026-12-10',
      status: 'attended',
      completedAt: '2026-12-10T12:00:00.000Z',
      source: 'quick_button',
    });

    await deleteTuition(created.id);
    expect(await getTuitionById(created.id)).toBeNull();
    expect(await listAttendanceByTuition(created.id)).toEqual([]);
  });

  test('upsertAttendance preserves existing cycle_number on edit and supports clear/month queries', async () => {
    const tuition = await createTuition(makeDraft({ targetClasses: 2 }));

    const r1 = await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-11-28',
      status: 'missed',
      completedAt: null,
      source: 'calendar',
    });
    expect(r1.cycleNumber).toBe(1);

    await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-12-01',
      status: 'attended',
      completedAt: '2026-12-01T11:30:00.000Z',
      source: 'notification',
    });

    // Advance to cycle 2 without carryover
    const cycle2Tuition = await startNextCycle(tuition.id, false);
    expect(cycle2Tuition.currentCycle).toBe(2);

    // Editing the cycle 1 record must preserve cycleNumber === 1
    const edited = await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-11-28',
      status: 'attended',
      completedAt: '2026-12-14T10:00:00.000Z',
      source: 'calendar',
    });
    expect(edited.cycleNumber).toBe(1);
    expect(edited.status).toBe('attended');

    // New record in cycle 2 gets cycleNumber === 2
    const r3 = await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-12-14',
      status: 'attended',
      completedAt: '2026-12-14T11:00:00.000Z',
      source: 'quick_button',
    });
    expect(r3.cycleNumber).toBe(2);

    const decRecords = await listAttendanceForMonth(tuition.id, 2026, 11);
    expect(decRecords.map((r) => r.date)).toEqual(['2026-12-01', '2026-12-14']);

    expect((await listAllAttendance()).length).toBe(3);

    await clearAttendance(tuition.id, '2026-12-01');
    expect(await getAttendanceForDate(tuition.id, '2026-12-01')).toBeNull();
  });

  test('startNextCycle carries over newest overflow attended records when requested', async () => {
    const tuition = await createTuition(makeDraft({ targetClasses: 2 }));

    await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-12-01',
      status: 'attended',
      completedAt: '2026-12-01T12:00:00.000Z',
      source: 'quick_button',
    });
    await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-12-03',
      status: 'attended',
      completedAt: '2026-12-03T12:00:00.000Z',
      source: 'quick_button',
    });
    await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-12-05',
      status: 'missed',
      completedAt: null,
      source: 'calendar',
    });
    await upsertAttendance({
      tuitionId: tuition.id,
      date: '2026-12-07',
      status: 'attended',
      completedAt: '2026-12-07T12:00:00.000Z',
      source: 'quick_button',
    });

    const updated = await startNextCycle(tuition.id, true);
    expect(updated.currentCycle).toBe(2);

    const records = await listAttendanceByTuition(tuition.id);
    const byDate = new Map(records.map((r) => [r.date, r.cycleNumber]));
    expect(byDate.get('2026-12-01')).toBe(1);
    expect(byDate.get('2026-12-03')).toBe(1);
    expect(byDate.get('2026-12-05')).toBe(1);
    expect(byDate.get('2026-12-07')).toBe(2);
  });

  test('throws on missing tuition for startNextCycle and upsertAttendance', async () => {
    await expect(startNextCycle('non-existent', false)).rejects.toThrow('not found');
    await expect(
      upsertAttendance({
        tuitionId: 'non-existent',
        date: '2026-12-14',
        status: 'attended',
        completedAt: '2026-12-14T12:00:00.000Z',
        source: 'quick_button',
      })
    ).rejects.toThrow('not found');
  });
  test('concurrent marks on different tuitions are all saved', async () => {
    const a = await createTuition(makeDraft({ name: 'A' }));
    const b = await createTuition(makeDraft({ name: 'B' }));
    await Promise.all(
      [a, b].map((tuition) =>
        upsertAttendance({
          tuitionId: tuition.id,
          date: '2026-12-14',
          status: 'attended',
          completedAt: null,
          source: 'quick_button',
        })
      )
    );
    expect(await listAllAttendance()).toHaveLength(2);
  });

  test('startNextCycle ignores a repeated request for the same cycle', async () => {
    const tuition = await createTuition(makeDraft());
    await startNextCycle(tuition.id, false, tuition.currentCycle);
    const again = await startNextCycle(tuition.id, false, tuition.currentCycle);
    expect(again.currentCycle).toBe(2);
  });
});
