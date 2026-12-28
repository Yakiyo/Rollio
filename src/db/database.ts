import * as SQLite from 'expo-sqlite';

export const DB_NAME = 'rollio.db';

export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS tuitions (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  target_classes INTEGER NOT NULL,
  current_cycle INTEGER NOT NULL DEFAULT 1,
  schedule_mode TEXT NOT NULL CHECK (schedule_mode IN ('uniform', 'custom')),
  uniform_end_time TEXT,
  reminder_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tuition_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tuition_id TEXT NOT NULL REFERENCES tuitions(id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  end_time TEXT NOT NULL,
  UNIQUE(tuition_id, day_of_week)
);

CREATE TABLE IF NOT EXISTS attendance_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tuition_id TEXT NOT NULL REFERENCES tuitions(id) ON DELETE CASCADE,
  cycle_number INTEGER NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('attended', 'missed')),
  completed_at TEXT,
  source TEXT NOT NULL CHECK (source IN ('quick_button', 'notification', 'calendar')),
  UNIQUE(tuition_id, date)
);

CREATE INDEX IF NOT EXISTS idx_tuition_schedules_tuition
  ON tuition_schedules(tuition_id);

CREATE INDEX IF NOT EXISTS idx_attendance_tuition_cycle
  ON attendance_records(tuition_id, cycle_number);

CREATE INDEX IF NOT EXISTS idx_attendance_tuition_date
  ON attendance_records(tuition_id, date);
`;

export type DatabaseConnection = Pick<
  SQLite.SQLiteDatabase,
  | 'execAsync'
  | 'runAsync'
  | 'getFirstAsync'
  | 'getAllAsync'
  | 'withTransactionAsync'
  | 'withExclusiveTransactionAsync'
>;

const isWeb = typeof document !== 'undefined';
const MAX_BUSY_RETRIES = 5;
const BUSY_RETRY_DELAY_MS = 60;

let writeQueue: Promise<unknown> = Promise.resolve();

function isBusyError(error: unknown): boolean {
  return error instanceof Error && /database is locked|SQLITE_BUSY|error code 5\b/i.test(error.message);
}

/**
 * Runs a write after every earlier write has settled. expo-sqlite opens a new
 * connection per exclusive transaction, so overlapping writes would otherwise
 * fail with SQLITE_BUSY and lose a mark. Busy errors are still retried because
 * the headless notification task may write from a separate JS runtime.
 * Do not call this from inside another queued write.
 */
export function runWrite<T>(write: () => Promise<T>): Promise<T> {
  const attempt = async (): Promise<T> => {
    for (let tries = 0; ; tries += 1) {
      try {
        return await write();
      } catch (error) {
        if (tries >= MAX_BUSY_RETRIES || !isBusyError(error)) {
          throw error;
        }
        await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_DELAY_MS * (tries + 1)));
      }
    }
  };
  const next = writeQueue.then(attempt);
  writeQueue = next.catch(() => undefined);
  return next;
}

/**
 * Runs a database task inside a queued exclusive transaction on native
 * platforms, falling back to `withTransactionAsync` on web where exclusive
 * transactions are not supported by expo-sqlite. The task may be retried after
 * a rollback, so it must only touch the database.
 */
export async function runInTransaction(
  db: DatabaseConnection,
  task: (txn: DatabaseConnection) => Promise<void>
): Promise<void> {
  await runWrite(() =>
    isWeb ? db.withTransactionAsync(() => task(db)) : db.withExclusiveTransactionAsync(task)
  );
}

let dbPromise: Promise<DatabaseConnection> | null = null;
let testDbOverride: DatabaseConnection | null = null;

/**
 * Runs idempotent schema setup and enables foreign key enforcement.
 */
export async function migrateDatabase(db: DatabaseConnection): Promise<void> {
  await db.execAsync(SCHEMA_SQL);
}

/**
 * Returns the singleton SQLite database connection, initializing and migrating
 * on first access. Safe for concurrent calls from UI and headless background tasks.
 */
export async function getDatabase(): Promise<DatabaseConnection> {
  if (testDbOverride) {
    return testDbOverride;
  }

  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      if (!isWeb) {
        // WAL lets the UI keep reading while a mark is being written.
        await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
      }
      await migrateDatabase(db);
      return db;
    })().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }

  return dbPromise;
}

/**
 * Explicitly initializes the database on app startup.
 */
export async function initDatabase(): Promise<DatabaseConnection> {
  return getDatabase();
}

/**
 * Injects an in-memory or mock database connection for Jest tests.
 */
export function setDatabaseForTesting(db: DatabaseConnection | null): void {
  testDbOverride = db;
  dbPromise = null;
}
