import { useEffect, useState } from 'react';
import API from '../services/api';

export function useCampusStats() {
  const [stats, setStats] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    API.get('/stats', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) setStats(data);
    }).catch(() => {});
    return () => controller.abort();
  }, []);
  return stats;
}
