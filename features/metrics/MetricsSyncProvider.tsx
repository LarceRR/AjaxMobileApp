import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { ApiError } from '../auth/api';
import { useAuth } from '../auth/AuthProvider';
import {
  getMetricsSyncConflicts,
  getMetricsSyncSummary,
  resolveMetricsSyncConflict,
  runMetricsSync,
  type MetricsSyncState,
  type MetricsSyncSummary,
} from './metricsSync';

type MetricsSyncContextValue = {
  state: MetricsSyncState;
  summary: MetricsSyncSummary;
  syncNow: () => Promise<void>;
  refreshSummary: () => Promise<void>;
  resolveConflict: (id: number, choice: 'keep_local' | 'use_server') => Promise<void>;
};

const EMPTY_SUMMARY: MetricsSyncSummary = {
  pending: 0,
  conflicts: 0,
  rejected: 0,
  lastSyncedAt: null,
  lastError: null,
};

const MetricsSyncContext = createContext<MetricsSyncContextValue | null>(null);

export function MetricsSyncProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const {
    status: authStatus,
    user,
    getAccessToken,
    refreshSession,
  } = useAuth();
  const [state, setState] = useState<MetricsSyncState>('idle');
  const [summary, setSummary] = useState<MetricsSyncSummary>(EMPTY_SUMMARY);
  const inFlight = useRef<Promise<void> | null>(null);
  const inFlightUserId = useRef<string | null>(null);
  const activeUserId = user?.id ?? null;

  const refreshSummary = useCallback(async () => {
    if (!activeUserId) {
      setSummary(EMPTY_SUMMARY);
      return;
    }
    const next = await getMetricsSyncSummary(db, activeUserId);
    setSummary(next);
  }, [activeUserId, db]);

  const syncNow = useCallback(async () => {
    if (authStatus !== 'authenticated' || !activeUserId) return;
    if (inFlight.current) {
      const runningUserId = inFlightUserId.current;
      await inFlight.current;
      if (runningUserId && runningUserId !== activeUserId) {
        await syncNow();
      }
      return;
    }

    const task = (async () => {
      setState('syncing');
      try {
        await runMetricsSync(db, activeUserId, {
          getAccessToken,
          refreshSession,
        });
        const next = await getMetricsSyncSummary(db, activeUserId);
        setSummary(next);
        setState(next.conflicts > 0 || next.rejected > 0 ? 'error' : 'idle');
      } catch (error) {
        const [next, conflicts] = await Promise.all([
          getMetricsSyncSummary(db, activeUserId).catch(() => EMPTY_SUMMARY),
          getMetricsSyncConflicts(db, activeUserId).catch(() => []),
        ]);
        setSummary({
          ...next,
          lastError: error instanceof Error ? error.message : 'Не удалось синхронизировать показатели.',
        });
        setState(error instanceof ApiError && error.status === 0 ? 'offline' : 'error');
        if (conflicts.length > 0 && next.conflicts === 0) {
          setSummary((current) => ({ ...current, conflicts: conflicts.length }));
        }
      }
    })();

    inFlight.current = task;
    inFlightUserId.current = activeUserId;
    try {
      await task;
    } finally {
      if (inFlightUserId.current === activeUserId) {
        inFlight.current = null;
        inFlightUserId.current = null;
      }
    }
  }, [activeUserId, authStatus, db, getAccessToken, refreshSession]);

  const resolveConflict = useCallback(async (
    id: number,
    choice: 'keep_local' | 'use_server',
  ) => {
    if (!activeUserId) return;
    await resolveMetricsSyncConflict(db, activeUserId, id, choice);
    await refreshSummary();
    await syncNow();
  }, [activeUserId, db, refreshSummary, syncNow]);

  useEffect(() => {
    if (authStatus !== 'authenticated' || !activeUserId) {
      setState('idle');
      setSummary(EMPTY_SUMMARY);
      return;
    }

    void syncNow();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void syncNow();
    });
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void syncNow();
    }, 60_000);

    return () => {
      subscription.remove();
      clearInterval(interval);
    };
  }, [activeUserId, authStatus, syncNow]);

  return (
    <MetricsSyncContext.Provider
      value={{
        state,
        summary,
        syncNow,
        refreshSummary,
        resolveConflict,
      }}
    >
      {children}
    </MetricsSyncContext.Provider>
  );
}

export function useMetricsSync() {
  const context = useContext(MetricsSyncContext);
  if (!context) {
    throw new Error('useMetricsSync must be used within MetricsSyncProvider');
  }
  return context;
}
