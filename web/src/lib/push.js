import { getMessaging, getToken, deleteToken, isSupported } from 'firebase/messaging';
import { doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { app, db } from './firebase.js';

const VAPID = import.meta.env.VITE_FIREBASE_VAPID_KEY;
const TOKEN_KEY = 'olx-pracenje:fcm-token';

export async function pushSupported() {
  return Boolean(VAPID) && 'serviceWorker' in navigator && 'Notification' in window && (await isSupported());
}

async function registration() {
  return navigator.serviceWorker.register('/sw.js');
}

/** Traži dozvolu, dobije FCM token i spremi ga korisniku u Firestore. */
export async function enablePush(uid) {
  if (!(await pushSupported())) throw new Error('Ovaj preglednik ne podržava push obavijesti (ili VAPID ključ nije postavljen).');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Obavijesti su blokirane u pregledniku. Dozvolite ih u postavkama stranice.');
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg });
  if (!token) throw new Error('Nije moguće dobiti token za obavijesti.');
  await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) });
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ignore */
  }
  return token;
}

export async function disablePush(uid) {
  let token = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
  if (token) await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(token) });
  try {
    await deleteToken(getMessaging(app));
  } catch {
    /* ignore */
  }
}

/** Je li push uključen na OVOM uređaju. */
export function pushEnabledHere() {
  try {
    return Boolean(localStorage.getItem(TOKEN_KEY)) && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

/** Ako je korisnik već dozvolio, osvježi token (tokeni se povremeno mijenjaju). */
export async function refreshPushToken(uid) {
  if (!pushEnabledHere()) return;
  try {
    await enablePush(uid);
  } catch (err) {
    console.warn('Osvježavanje push tokena nije uspjelo:', err.message);
  }
}
