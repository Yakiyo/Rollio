export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ScheduleMode = 'uniform' | 'custom';

export type AttendanceStatus = 'attended' | 'missed';

export type AttendanceSource = 'quick_button' | 'notification' | 'calendar';

export interface TuitionSchedule {
  id?: number;
  tuitionId: string;
  dayOfWeek: Weekday;
  /** 24-hour time formatted as HH:MM */
  endTime: string;
}

export interface Tuition {
  id: string;
  name: string;
  color: string;
  targetClasses: number;
  currentCycle: number;
  scheduleMode: ScheduleMode;
  uniformEndTime: string | null;
  reminderEnabled: boolean;
  createdAt: string;
  schedules: TuitionSchedule[];
}

export interface TuitionScheduleDraft {
  dayOfWeek: Weekday;
  endTime: string;
}

export interface TuitionDraft {
  name: string;
  color: string;
  targetClasses: number;
  scheduleMode: ScheduleMode;
  uniformEndTime: string | null;
  reminderEnabled: boolean;
  schedules: TuitionScheduleDraft[];
}

export interface AttendanceRecord {
  id: number;
  tuitionId: string;
  cycleNumber: number;
  /** Local calendar date formatted as YYYY-MM-DD */
  date: string;
  status: AttendanceStatus;
  /** ISO timestamp when marked attended, or null */
  completedAt: string | null;
  source: AttendanceSource;
}

export interface CycleStats {
  attendedCount: number;
  missedCount: number;
  targetClasses: number;
  isComplete: boolean;
  overflowCount: number;
  progressRatio: number;
}

export interface PlannedNotification {
  identifier: string;
  tuitionId: string;
  tuitionName: string;
  date: string;
  scheduledEndTime: string;
  triggerDate: Date;
}
