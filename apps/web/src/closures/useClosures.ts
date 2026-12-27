import { useEffect, useState } from 'react';
import { type Closure, loadClosures } from './closures';

/** The days off of the company and its branches, for pages that only need them to say "closed" instead of "missing". */
export function useClosures() {
  const [closures, setClosures] = useState<Closure[]>([]);
  useEffect(() => {
    let alive = true;
    loadClosures().then((c) => alive && setClosures(c), () => undefined); // without them a closed day only looks missing
    return () => {
      alive = false;
    };
  }, []);
  return closures;
}
