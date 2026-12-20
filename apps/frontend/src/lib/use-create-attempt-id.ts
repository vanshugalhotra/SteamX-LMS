import { useCallback, useState } from 'react';

export function useCreateAttemptId() {
  const [id, setId] = useState(() => crypto.randomUUID());
  const renew = useCallback(() => {
    setId(crypto.randomUUID());
  }, []);

  return { id, renew };
}
