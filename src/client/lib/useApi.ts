import { useEffect, useEffectEvent, useState } from 'react';

interface Result<T> {
  key: string;
  data?: T;
  error?: string;
}

/**
 * Loads data for `key` and loads again when the key changes or `reload()` is called.
 * The previous data stays on screen while the next load runs.
 */
export function useApi<T>(key: string, load: () => Promise<T>) {
  const [result, setResult] = useState<Result<T> | null>(null);
  const [version, setVersion] = useState(0);
  const runLoad = useEffectEvent(load);
  const requestKey = `${key}#${version}`;

  useEffect(() => {
    let isCurrent = true;
    runLoad().then(
      (data) => isCurrent && setResult({ key: requestKey, data }),
      (error: unknown) =>
        isCurrent &&
        setResult({
          key: requestKey,
          error: error instanceof Error ? error.message : String(error),
        }),
    );
    return () => {
      isCurrent = false;
    };
  }, [requestKey]);

  return {
    data: result?.data,
    error: result?.key === requestKey ? result.error : undefined,
    isLoading: result?.key !== requestKey,
    reload: () => setVersion((current) => current + 1),
  };
}
