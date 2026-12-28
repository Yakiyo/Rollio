import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { DatabaseConnection } from '@/db/database';
import { migrateDatabase, setDatabaseForTesting } from '@/db/database';
import { getAttendanceForDate } from '@/db/attendanceRepo';
import { setAttendance, undoAttendance } from '@/services/attendanceService';
import { createTuition, deleteTuition, startNextCycle } from '@/db/tuitionRepo';
import {
  ACTION_MARK_ATTENDED,
  ACTION_MARK_MISSED,
  ANDROID_CHANNEL_ID,
  BACKGROUND_NOTIFICATION_TASK,
  NOTIFICATION_CATEGORY_ID,
} from '@/notifications/constants';
import {
  cancelOccurrenceNotification,
  handleNotificationActionResponse,
  parseNotificationData,
  reconcileScheduledNotifications,
  setupNotificationChannelAndCategory,
} from '@/notifications/notificationService';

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

const mockSetNotificationChannelAsync = jest.fn<(...args: unknown[]) => Promise<null>>(
  async () => null
);
const mockSetNotificationCategoryAsync = jest.fn<(...args: unknown[]) => Promise<null>>(
  async () => null
);
const mockGetAllScheduledNotificationsAsync = jest.fn<() => Promise<unknown[]>>(async () => []);
const mockScheduleNotificationAsync = jest.fn<(...args: unknown[]) => Promise<string>>(
  async () => 'id'
);
const mockCancelScheduledNotificationAsync = jest.fn<(...args: unknown[]) => Promise<void>>(
  async () => undefined
);
const mockGetPresentedNotificationsAsync = jest.fn<() => Promise<unknown[]>>(async () => []);
const mockDismissNotificationAsync = jest.fn<(...args: unknown[]) => Promise<void>>(
  async () => undefined
);
const mockRegisterTaskAsync = jest.fn<(...args: unknown[]) => Promise<null>>(async () => null);
const mockSetNotificationHandler = jest.fn<(...args: unknown[]) => void>();
const mockGetPermissionsAsync = jest.fn<() => Promise<{ granted: boolean }>>(async () => ({
  granted: true,
}));
const mockRequestPermissionsAsync = jest.fn<() => Promise<{ granted: boolean }>>(async () => ({
  granted: true,
}));

const mockGetExactAlarmPermissionsAsync = jest.fn<() => Promise<{ granted: boolean }>>();

const registeredTasks = new Map<string, (body: { data?: unknown; error?: unknown }) => Promise<void>>();

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(),
}));

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: (...args: unknown[]) => mockSetNotificationHandler(...args),
  setNotificationChannelAsync: (...args: unknown[]) => mockSetNotificationChannelAsync(...args),
  setNotificationCategoryAsync: (...args: unknown[]) => mockSetNotificationCategoryAsync(...args),
  getAllScheduledNotificationsAsync: () => mockGetAllScheduledNotificationsAsync(),
  scheduleNotificationAsync: (...args: unknown[]) => mockScheduleNotificationAsync(...args),
  cancelScheduledNotificationAsync: (...args: unknown[]) =>
    mockCancelScheduledNotificationAsync(...args),
  getPresentedNotificationsAsync: () => mockGetPresentedNotificationsAsync(),
  dismissNotificationAsync: (...args: unknown[]) => mockDismissNotificationAsync(...args),
  registerTaskAsync: (...args: unknown[]) => mockRegisterTaskAsync(...args),
  getPermissionsAsync: () => mockGetPermissionsAsync(),
  requestPermissionsAsync: () => mockRequestPermissionsAsync(),
  getExactAlarmPermissionsAsync: () => mockGetExactAlarmPermissionsAsync(),
}));

jest.mock('expo-task-manager', () => ({
  defineTask: (name: string, executor: (body: { data?: unknown; error?: unknown }) => Promise<void>) => {
    registeredTasks.set(name, executor);
  },
}));

function createInMemoryConnection(): { db: NodeSqliteDatabase; conn: DatabaseConnection } {
  const db = new DatabaseSync(':memory:');
  const toParams = (args: unknown[]): unknown[] =>
    args.length === 1 && Array.isArray(args[0]) ? args[0] : args;

  const conn: DatabaseConnection = {
    async execAsync(source: string) {
      db.exec(source);
    },
    async runAsync(source: string, ...args: unknown[]) {
      const result = db.prepare(source).run(...(toParams(args) as never[]));
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    async getFirstAsync<T>(source: string, ...args: unknown[]): Promise<T | null> {
      return (db.prepare(source).get(...(toParams(args) as never[])) as T | undefined) ?? null;
    },
    async getAllAsync<T>(source: string, ...args: unknown[]): Promise<T[]> {
      return db.prepare(source).all(...(toParams(args) as never[])) as T[];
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

describe('notificationService & backgroundTask', () => {
  let rawDb: NodeSqliteDatabase;

  beforeEach(async () => {
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([]);
    mockGetPresentedNotificationsAsync.mockResolvedValue([]);
    mockGetExactAlarmPermissionsAsync.mockResolvedValue({ granted: false });

    const setup = createInMemoryConnection();
    rawDb = setup.db;
    await migrateDatabase(setup.conn);
    setDatabaseForTesting(setup.conn);

    // The first sync of a process sets every alarm again; tests start after it.
    await reconcileScheduledNotifications();
    jest.clearAllMocks();
  });

  afterEach(() => {
    setDatabaseForTesting(null);
    rawDb.close();
  });

  test('setupNotificationChannelAndCategory configures Android channel and Attended/Missed actions', async () => {
    await setupNotificationChannelAndCategory();

    expect(mockSetNotificationChannelAsync).toHaveBeenCalledWith(
      ANDROID_CHANNEL_ID,
      expect.objectContaining({
        importance: 4,
        enableVibrate: true,
      })
    );
    // Android treats any channel sound name, even 'default', as a bundled file.
    expect(mockSetNotificationChannelAsync.mock.calls[0][1]).not.toHaveProperty('sound');

    expect(mockSetNotificationCategoryAsync).toHaveBeenCalledWith(NOTIFICATION_CATEGORY_ID, [
      {
        identifier: ACTION_MARK_ATTENDED,
        buttonTitle: 'Attended',
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_MARK_MISSED,
        buttonTitle: 'Missed',
        options: { opensAppToForeground: false },
      },
    ]);
  });

  test('reconcileScheduledNotifications schedules upcoming reminders and prunes stale ones', async () => {
    const tuition = await createTuition({
      name: 'Physics',
      color: '#2563EB',
      targetClasses: 8,
      scheduleMode: 'uniform',
      uniformEndTime: '18:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '18:00' }], // Monday
    });

    // Monday Dec 14, 2026 10:00 AM -> Dec 14 18:00 & Dec 21 18:00
    const now = new Date(2026, 11, 14, 10, 0, 0, 0);
    const dec14Ts = new Date(2026, 11, 14, 18, 0, 0, 0).getTime();

    mockGetAllScheduledNotificationsAsync.mockResolvedValue([
      {
        identifier: `tuition:${tuition.id}:2026-12-14`,
        trigger: { type: 'date', value: dec14Ts },
      },
      {
        identifier: 'tuition:deleted-id:2026-12-15',
        trigger: { type: 'date', value: dec14Ts + 86400000 },
      },
      {
        identifier: 'other-non-rollio-notification',
        trigger: { type: 'date', value: dec14Ts },
      },
    ]);

    await reconcileScheduledNotifications(now);

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'tuition:deleted-id:2026-12-15'
    );

    // Dec 14 already matches, so only Dec 21 should be scheduled
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: `tuition:${tuition.id}:2026-12-21`,
        content: expect.objectContaining({
          categoryIdentifier: NOTIFICATION_CATEGORY_ID,
          data: {
            tuitionId: tuition.id,
            tuitionName: 'Physics',
            date: '2026-12-21',
            scheduledEndTime: '18:00',
          },
        }),
        trigger: expect.objectContaining({
          type: 'date',
          channelId: ANDROID_CHANNEL_ID,
        }),
      })
    );

    // Deleting tuition cancels remaining scheduled notifications on next reconcile
    await deleteTuition(tuition.id);
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([
      {
        identifier: `tuition:${tuition.id}:2026-12-21`,
        trigger: { type: 'date', value: dec14Ts + 7 * 86400000 },
      },
    ]);
    await reconcileScheduledNotifications(now);
    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(
      `tuition:${tuition.id}:2026-12-21`
    );
  });

  test('reminders are set again when the on-time permission changes, and only then', async () => {
    const tuition = await createTuition({
      name: 'Physics',
      color: '#2563EB',
      targetClasses: 8,
      scheduleMode: 'uniform',
      uniformEndTime: '18:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '18:00' }],
    });
    const now = new Date(2026, 11, 14, 10);
    mockGetAllScheduledNotificationsAsync.mockResolvedValue(
      [14, 21].map((day) => ({
        identifier: `tuition:${tuition.id}:2026-12-${day}`,
        trigger: { type: 'date', value: new Date(2026, 11, day, 18).getTime() },
      }))
    );

    await reconcileScheduledNotifications(now);
    expect(mockScheduleNotificationAsync).not.toHaveBeenCalled();

    // Granted: alarms set earlier keep their loose timing unless set again.
    mockGetExactAlarmPermissionsAsync.mockResolvedValue({ granted: true });
    await reconcileScheduledNotifications(now);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);
    await reconcileScheduledNotifications(now);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);

    // Revoked: Android drops the alarms while expo still lists them.
    mockGetExactAlarmPermissionsAsync.mockResolvedValue({ granted: false });
    await reconcileScheduledNotifications(now);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(4);
  });

  test('a failed sync sets every reminder again on the next one', async () => {
    const tuition = await createTuition({
      name: 'Physics',
      color: '#2563EB',
      targetClasses: 8,
      scheduleMode: 'uniform',
      uniformEndTime: '18:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '18:00' }],
    });
    const now = new Date(2026, 11, 14, 10);
    mockGetAllScheduledNotificationsAsync.mockResolvedValue(
      [14, 21].map((day) => ({
        identifier: `tuition:${tuition.id}:2026-12-${day}`,
        trigger: { type: 'date', value: new Date(2026, 11, day, 18).getTime() },
      }))
    );
    mockGetExactAlarmPermissionsAsync.mockResolvedValue({ granted: true });
    mockScheduleNotificationAsync.mockRejectedValueOnce(new Error('unavailable'));

    await expect(reconcileScheduledNotifications(now)).rejects.toThrow('unavailable');
    mockScheduleNotificationAsync.mockClear();
    await reconcileScheduledNotifications(now);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledTimes(2);
  });

  test('cancelOccurrenceNotification cancels scheduled and dismisses presented notification', async () => {
    mockGetPresentedNotificationsAsync.mockResolvedValue([
      {
        request: {
          identifier: 'tuition:t-1:2026-12-14',
          content: {
            data: {
              tuitionId: 't-1',
              tuitionName: 'Math',
              date: '2026-12-14',
              scheduledEndTime: '17:00',
            },
          },
        },
      },
    ]);

    await cancelOccurrenceNotification('t-1', '2026-12-14');

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith('tuition:t-1:2026-12-14');
    expect(mockDismissNotificationAsync).toHaveBeenCalledWith('tuition:t-1:2026-12-14');
  });

  function makeResponse(
    actionIdentifier: string,
    tuitionId: string,
    tuitionName: string,
    date: string,
    scheduledEndTime: string
  ) {
    return {
      actionIdentifier,
      notification: {
        date: Date.now(),
        request: {
          identifier: `tuition:${tuitionId}:${date}`,
          content: {
            title: null,
            subtitle: null,
            body: null,
            sound: null,
            badge: null,
            categoryIdentifier: NOTIFICATION_CATEGORY_ID,
            data: {
              tuitionId,
              tuitionName,
              date,
              scheduledEndTime,
            },
          },
          trigger: null,
        },
      },
    } as unknown as import('expo-notifications').NotificationResponse;
  }

  test('handleNotificationActionResponse logs Attended and Missed and ignores default taps', async () => {
    const tuition = await createTuition({
      name: 'Chemistry',
      color: '#10B981',
      targetClasses: 8,
      scheduleMode: 'uniform',
      uniformEndTime: '16:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '16:00' }],
    });

    const defaultTap = await handleNotificationActionResponse(
      makeResponse(
        'expo.modules.notifications.actions.DEFAULT',
        tuition.id,
        'Chemistry',
        '2026-12-14',
        '16:00'
      )
    );
    expect(defaultTap.handled).toBe(false);
    expect(await getAttendanceForDate(tuition.id, '2026-12-14')).toBeNull();

    const attendedResult = await handleNotificationActionResponse(
      makeResponse(ACTION_MARK_ATTENDED, tuition.id, 'Chemistry', '2026-12-14', '16:00')
    );
    expect(attendedResult).toEqual({
      handled: true,
      tuitionId: tuition.id,
      date: '2026-12-14',
      status: 'attended',
    });

    const saved = await getAttendanceForDate(tuition.id, '2026-12-14');
    expect(saved?.status).toBe('attended');
    expect(saved?.source).toBe('notification');
    expect(saved?.completedAt).toBeNull(); // Answered on a later day, so the class time is unknown.

    const missedResult = await handleNotificationActionResponse(
      makeResponse(ACTION_MARK_MISSED, tuition.id, 'Chemistry', '2026-12-15', '16:00')
    );
    expect(missedResult.status).toBe('missed');
    const savedMissed = await getAttendanceForDate(tuition.id, '2026-12-15');
    expect(savedMissed?.status).toBe('missed');
    expect(savedMissed?.completedAt).toBeNull();
  });

  test('parseNotificationData validates required fields', () => {
    expect(parseNotificationData(null)).toBeNull();
    expect(parseNotificationData({ tuitionId: 't1', date: 'bad-date' })).toBeNull();
    expect(
      parseNotificationData({
        tuitionId: 't1',
        tuitionName: 'Bio',
        date: '2026-12-14',
        scheduledEndTime: '17:00',
      })
    ).toEqual({
      tuitionId: 't1',
      tuitionName: 'Bio',
      date: '2026-12-14',
      scheduledEndTime: '17:00',
    });
  });

  test('backgroundTask registers task at module top level and handles background action', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@/notifications/backgroundTask');

    expect(mockRegisterTaskAsync).toHaveBeenCalledWith(BACKGROUND_NOTIFICATION_TASK);
    const taskFn = registeredTasks.get(BACKGROUND_NOTIFICATION_TASK);
    expect(taskFn).toBeDefined();

    const tuition = await createTuition({
      name: 'Biology',
      color: '#10B981',
      targetClasses: 8,
      scheduleMode: 'uniform',
      uniformEndTime: '16:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '16:00' }],
    });

    await taskFn!({
      data: {
        actionIdentifier: ACTION_MARK_ATTENDED,
        notification: {
          request: {
            identifier: `tuition:${tuition.id}:2026-12-14`,
            content: {
              data: {
                tuitionId: tuition.id,
                tuitionName: 'Biology',
                date: '2026-12-14',
                scheduledEndTime: '16:00',
              },
            },
          },
        },
      },
    });

    const record = await getAttendanceForDate(tuition.id, '2026-12-14');
    expect(record?.status).toBe('attended');
    expect(record?.source).toBe('notification');
  });
  test('reconcile reschedules a reminder whose tuition was renamed', async () => {
    const tuition = await createTuition({
      name: 'New name',
      color: '#2563EB',
      targetClasses: 4,
      scheduleMode: 'uniform',
      uniformEndTime: '18:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '18:00' }],
    });
    const identifier = `tuition:${tuition.id}:2026-12-14`;
    mockGetAllScheduledNotificationsAsync.mockResolvedValue([
      {
        identifier,
        content: {
          data: {
            tuitionId: tuition.id,
            tuitionName: 'Old name',
            date: '2026-12-14',
            scheduledEndTime: '18:00',
          },
        },
        trigger: { type: 'date', value: new Date(2026, 11, 14, 18).getTime() },
      },
    ]);

    await reconcileScheduledNotifications(new Date(2026, 11, 14, 10));

    expect(mockCancelScheduledNotificationAsync).toHaveBeenCalledWith(identifier);
    expect(mockScheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier,
        content: expect.objectContaining({ title: 'New name — Class ended' }),
      })
    );
  });

  test('an action on a deleted tuition is dismissed instead of throwing', async () => {
    const result = await handleNotificationActionResponse(
      makeResponse(ACTION_MARK_ATTENDED, 'deleted', 'Gone', '2026-12-14', '16:00')
    );
    expect(result.handled).toBe(false);
    expect(mockDismissNotificationAsync).toHaveBeenCalledWith('tuition:deleted:2026-12-14');
  });

  test('an action still counts as handled when the reminder queue fails', async () => {
    const tuition = await createTuition({
      name: 'Math',
      color: '#2563EB',
      targetClasses: 4,
      scheduleMode: 'uniform',
      uniformEndTime: '18:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '18:00' }],
    });
    mockGetAllScheduledNotificationsAsync.mockRejectedValue(new Error('unavailable'));
    const result = await handleNotificationActionResponse(
      makeResponse(ACTION_MARK_ATTENDED, tuition.id, 'Math', '2026-12-14', '18:00')
    );
    expect(result.handled).toBe(true);
  });

  test('undoing a cleared past-cycle class puts it back in its original cycle', async () => {
    const tuition = await createTuition({
      name: 'Math',
      color: '#2563EB',
      targetClasses: 1,
      scheduleMode: 'uniform',
      uniformEndTime: '18:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '18:00' }],
    });
    await setAttendance(tuition.id, '2026-12-07', 'attended', 'calendar');
    const before = await getAttendanceForDate(tuition.id, '2026-12-07');
    expect(before?.completedAt).toBeNull(); // Backfilled, so the real time is unknown.
    await startNextCycle(tuition.id, false);

    const cleared = await setAttendance(tuition.id, '2026-12-07', null, 'calendar');
    expect(await getAttendanceForDate(tuition.id, '2026-12-07')).toBeNull();
    await undoAttendance(cleared);
    expect(await getAttendanceForDate(tuition.id, '2026-12-07')).toMatchObject({
      cycleNumber: 1,
      status: 'attended',
    });

    const marked = await setAttendance(tuition.id, '2026-12-14', 'missed', 'calendar');
    await undoAttendance(marked);
    expect(await getAttendanceForDate(tuition.id, '2026-12-14')).toBeNull();
  });

  test('background task reads the raw native payload sent while the app is closed', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@/notifications/backgroundTask');
    const tuition = await createTuition({
      name: 'Biology',
      color: '#2563EB',
      targetClasses: 8,
      scheduleMode: 'uniform',
      uniformEndTime: '16:00',
      reminderEnabled: true,
      schedules: [{ dayOfWeek: 1, endTime: '16:00' }],
    });
    const rawResponse = (dataString: string) => ({
      data: {
        actionIdentifier: ACTION_MARK_ATTENDED,
        notification: {
          request: {
            identifier: `tuition:${tuition.id}:2026-12-14`,
            // Android's serializer sends dataString and no data on this path.
            content: { title: 'Biology', dataString },
          },
        },
      },
    });
    const run = registeredTasks.get(BACKGROUND_NOTIFICATION_TASK)!;

    await run(rawResponse('not json'));
    expect(await getAttendanceForDate(tuition.id, '2026-12-14')).toBeNull();

    await run(
      rawResponse(
        JSON.stringify({
          tuitionId: tuition.id,
          tuitionName: 'Biology',
          date: '2026-12-14',
          scheduledEndTime: '16:00',
        })
      )
    );
    expect((await getAttendanceForDate(tuition.id, '2026-12-14'))?.status).toBe('attended');
  });
});
