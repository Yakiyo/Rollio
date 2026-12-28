import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { toLocalDateKey } from '@/utils/date';

/** Today's local date key, kept correct when the app stays open past midnight. */
export function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState(() => toLocalDateKey(new Date()));

  useEffect(() => {
    const sync = () => setTodayKey(toLocalDateKey(new Date()));
    const timer = setInterval(sync, 30_000);
    const subscription = AppState.addEventListener('change', sync);
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, []);

  return todayKey;
}
