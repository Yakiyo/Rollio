import { useCallback, useEffect, useRef, useState } from 'react';
import {
  setAttendance,
  undoAttendance,
  type AttendanceChange,
} from '@/services/attendanceService';
import type { AttendanceSource, AttendanceStatus } from '@/types/models';
import { markHaptic } from '@/utils/haptics';

const NOTICE_MS = 6000;

export interface AttendanceNotice {
  message: string;
  change: AttendanceChange | null;
}

/** Marks days and keeps the last change around briefly so it can be undone. */
export function useUndoableAttendance(reload: () => Promise<void>) {
  const [notice, setNotice] = useState<AttendanceNotice | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const run = useCallback(
    async (action: () => Promise<AttendanceNotice | null>, failure: string) => {
      if (busy.current) {
        return;
      }
      busy.current = true;
      try {
        setNotice(await action());
        await reload();
      } catch {
        setNotice({ message: failure, change: null });
      } finally {
        busy.current = false;
      }
    },
    [reload]
  );

  const mark = useCallback(
    (
      tuitionId: string,
      date: string,
      status: AttendanceStatus | null,
      source: AttendanceSource,
      message: string
    ) => {
      markHaptic(status);
      return run(
        async () => ({ message, change: await setAttendance(tuitionId, date, status, source) }),
        "Couldn't save that. Try again."
      );
    },
    [run]
  );

  const undo = useCallback(() => {
    const change = notice?.change;
    if (!change) {
      return;
    }
    void run(async () => {
      await undoAttendance(change);
      return null;
    }, "Couldn't undo that. Try again.");
  }, [notice, run]);

  return { notice, mark, undo };
}
