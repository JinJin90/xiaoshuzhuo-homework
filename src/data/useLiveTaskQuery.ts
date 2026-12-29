import { liveQuery } from 'dexie';
import { useCallback, useEffect, useState } from 'react';

interface QueryState<T> {
  data: T;
  loading: boolean;
  error: Error | null;
}

export interface LiveTaskQueryResult<T> extends QueryState<T> {
  retry: () => void;
}

export function useLiveTaskQuery<T>(
  querier: () => Promise<T>,
  initialValue: T,
): LiveTaskQueryResult<T> {
  const [refreshKey, setRefreshKey] = useState(0);
  const [state, setState] = useState<QueryState<T>>({
    data: initialValue,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;

    setState((current) => ({
      ...current,
      loading: true,
      error: null,
    }));

    const subscription = liveQuery(querier).subscribe({
      next: (data) => {
        if (active) {
          setState({ data, loading: false, error: null });
        }
      },
      error: (error: unknown) => {
        if (active) {
          const normalizedError =
            error instanceof Error ? error : new Error('读取本地数据失败');
          setState((current) => ({
            ...current,
            loading: false,
            error: normalizedError,
          }));
        }
      },
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [querier, refreshKey]);

  const retry = useCallback(() => {
    setRefreshKey((current) => current + 1);
  }, []);

  return { ...state, retry };
}

