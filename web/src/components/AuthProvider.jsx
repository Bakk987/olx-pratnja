import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase.js';
import { refreshPushToken } from '../lib/push.js';

const AuthContext = createContext({ user: null, profile: null, loading: true });

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubProfile = () => {};
    const unsub = onAuthStateChanged(auth, async (u) => {
      unsubProfile();
      setUser(u);
      if (!u) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const ref = doc(db, 'users', u.uid);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          email: u.email,
          displayName: u.displayName || null,
          createdAt: serverTimestamp(),
          fcmTokens: [],
          settings: { push: true, email: false },
        });
      } else if (snap.data().email !== u.email) {
        await setDoc(ref, { email: u.email }, { merge: true });
      }
      unsubProfile = onSnapshot(ref, (s) => setProfile(s.data() || null));
      setLoading(false);
      refreshPushToken(u.uid);
    });
    return () => {
      unsub();
      unsubProfile();
    };
  }, []);

  return <AuthContext.Provider value={{ user, profile, loading }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
