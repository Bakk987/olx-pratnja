import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';

/** Živa lista dokumenata iz Firestore upita. */
export function useCollection(query, deps = []) {
  const [state, setState] = useState({ docs: [], loading: true, error: null });
  useEffect(() => {
    if (!query) return;
    return onSnapshot(
      query,
      (snap) => setState({ docs: snap.docs.map((d) => ({ id: d.id, ...d.data() })), loading: false, error: null }),
      (error) => setState({ docs: [], loading: false, error })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

/** Živi pojedinačni dokument. */
export function useDocument(ref, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  useEffect(() => {
    if (!ref) return;
    return onSnapshot(
      ref,
      (snap) => setState({ data: snap.exists() ? { id: snap.id, ...snap.data() } : null, loading: false, error: null }),
      (error) => setState({ data: null, loading: false, error })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
